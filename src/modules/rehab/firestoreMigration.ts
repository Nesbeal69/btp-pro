import { collection, doc, getDocsFromServer, runTransaction, type Firestore } from 'firebase/firestore';
import { getBytes, getStorage, ref, uploadString, type FirebaseStorage } from 'firebase/storage';
import { app, auth, db } from '../../firebase';
import { housingIdentity, normalizeRehabProjectCode, sameRehabData, type SharedHousing, type SharedRehabSnapshot, type SharedRehabStore, type SharedTask } from './persistence';
import { newId, type PresetTache, type QuitusModele, type Tache } from './types';

type Encoded = null | boolean | number | string | Encoded[] | { [key: string]: Encoded };
type MediaReference = { __rehabMedia: string; mime: string };
const mediaPattern = /^data:(image\/(?:jpeg|png|webp));base64,/i;

const checkId = (id: string) => {
  if (!id || id.includes('/') || id === '.' || id === '..') throw new Error('Identifiant Réhab invalide.');
  return id;
};

async function identityId(housing: SharedHousing): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(housingIdentity(housing)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function encode(value: unknown, code: string, storage: FirebaseStorage, uid: string): Promise<Encoded> {
  if (typeof value === 'string') {
    const match = mediaPattern.exec(value);
    if (!match) {
      if (value.startsWith('data:')) throw new Error('Format de média non pris en charge.');
      return value;
    }
    const path = `rehab/${normalizeRehabProjectCode(code)}/${checkId(uid)}/${newId()}`;
    await uploadString(ref(storage, path), value, 'data_url');
    return { __rehabMedia: path, mime: match[1].toLowerCase() };
  }
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (Array.isArray(value)) return Promise.all(value.map((item) => encode(item, code, storage, uid)));
  if (value && typeof value === 'object') {
    const entries = await Promise.all(Object.entries(value).filter(([, item]) => item !== undefined)
      .map(async ([key, item]) => [key, await encode(item, code, storage, uid)] as const));
    return Object.fromEntries(entries);
  }
  throw new Error('Donnée Réhab non prise en charge.');
}

async function decode(value: unknown, code: string, storage: FirebaseStorage): Promise<unknown> {
  if (Array.isArray(value)) return Promise.all(value.map((item) => decode(item, code, storage)));
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    if (typeof object.__rehabMedia === 'string' && typeof object.mime === 'string') {
      const marker = object as MediaReference;
      if (!marker.__rehabMedia.startsWith(`rehab/${normalizeRehabProjectCode(code)}/`) || !/^image\/(?:jpeg|png|webp)$/.test(marker.mime)) throw new Error('Référence de média invalide.');
      const bytes = await getBytes(ref(storage, marker.__rehabMedia));
      const data = new Uint8Array(bytes);
      let binary = '';
      for (let offset = 0; offset < data.length; offset += 32768) {
        binary += String.fromCharCode(...data.subarray(offset, offset + 32768));
      }
      return `data:${marker.mime};base64,${btoa(binary)}`;
    }
    const entries = await Promise.all(Object.entries(object).map(async ([key, item]) => [key, await decode(item, code, storage)] as const));
    return Object.fromEntries(entries);
  }
  return value;
}

export function createFirestoreMigrationStore(db: Firestore, storage: FirebaseStorage, getUid: () => string | undefined): SharedRehabStore {
  const base = (code: string) => doc(db, 'chantiers', normalizeRehabProjectCode(code));
  const housingRef = (code: string, id: string) => doc(base(code), 'rehabHousing', checkId(id));
  const taskRef = (code: string, housingId: string, taskId: string) => doc(housingRef(code, housingId), 'tasks', checkId(taskId));
  const modelRef = (code: string, kind: 'rehabPresets' | 'rehabQuitusModels', id: string) => doc(base(code), kind, checkId(id));
  return {
  async read(code) {
    const project = base(code);
    const [housingDocs, presetDocs, modelDocs] = await Promise.all([
      getDocsFromServer(collection(project, 'rehabHousing')),
      getDocsFromServer(collection(project, 'rehabPresets')),
      getDocsFromServer(collection(project, 'rehabQuitusModels')),
    ]);
    const logements = housingDocs.docs.map((item) => item.data().payload as SharedHousing);
    const nested = await Promise.all(housingDocs.docs.map(async (housing) => {
      const tasks = await getDocsFromServer(collection(housing.ref, 'tasks'));
      return Promise.all(tasks.docs.map(async (task): Promise<SharedTask> => ({
        logementId: housing.id,
        tache: await decode(task.data().payload, code, storage) as Tache,
      })));
    }));
    return {
      logements,
      tasks: nested.flat(),
      presets: presetDocs.docs.map((item) => item.data().payload as PresetTache),
      quitusModels: modelDocs.docs.map((item) => item.data().payload as QuitusModele),
    } satisfies SharedRehabSnapshot;
  },
  async createHousing(code, housing) {
    const housingDocument = housingRef(code, housing.id);
    const identity = doc(base(code), 'rehabHousingKeys', await identityId(housing));
    return runTransaction(db, async (transaction) => {
      const [existing, key] = await Promise.all([transaction.get(housingDocument), transaction.get(identity)]);
      if (existing.exists() || key.exists()) return false;
      transaction.set(identity, { housingId: housing.id });
      transaction.set(housingDocument, { payload: housing });
      return true;
    });
  },
  async createTask(code, task, expectedHousing) {
    const uid = getUid();
    if (!uid) throw new Error('Connexion requise pour importer les tâches.');
    const payload = await encode(task.tache, code, storage, uid);
    const housing = housingRef(code, task.logementId);
    const target = taskRef(code, task.logementId, task.tache.id);
    return runTransaction(db, async (transaction) => {
      const [parent, existing] = await Promise.all([transaction.get(housing), transaction.get(target)]);
      if (!parent.exists() || !sameRehabData(parent.data().payload, expectedHousing) || existing.exists()) return false;
      transaction.set(target, { payload });
      return true;
    });
  },
  async createPreset(code, preset) {
    const target = modelRef(code, 'rehabPresets', preset.id);
    return runTransaction(db, async (transaction) => {
      if ((await transaction.get(target)).exists()) return false;
      transaction.set(target, { payload: preset });
      return true;
    });
  },
  async createQuitusModel(code, model) {
    const target = modelRef(code, 'rehabQuitusModels', model.id);
    return runTransaction(db, async (transaction) => {
      if ((await transaction.get(target)).exists()) return false;
      transaction.set(target, { payload: model });
      return true;
    });
  },
  };
}

export const firestoreMigrationStore = createFirestoreMigrationStore(db, getStorage(app), () => auth.currentUser?.uid);
