import type { Logement, PresetTache, QuitusModele, Tache } from './types';

export type RehabList = 'logements' | 'presets' | 'quitusModels';

export interface RehabLists {
  logements: Logement[];
  presets: PresetTache[];
  quitusModels: QuitusModele[];
}

export interface LocalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function normalizeRehabProjectCode(projectCode: string): string {
  const code = projectCode.trim().toUpperCase();
  if (!code || code.includes('/') || code === '.' || code === '..') throw new Error('Code chantier invalide.');
  return code;
}

export function localRehabStorage(storage: LocalStorageLike, projectKey: string) {
  if (!projectKey.trim()) throw new Error('Code chantier requis.');
  const base = `rehab:${projectKey}`;
  const keys: Record<RehabList, string> = {
    logements: base,
    presets: `${base}:presets`,
    quitusModels: `${base}:quitus-models`,
  };
  return {
    read<K extends RehabList>(kind: K): RehabLists[K] {
      const raw = storage.getItem(keys[kind]);
      const value: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(value)) throw new Error(`Données locales invalides : ${kind}.`);
      return value as RehabLists[K];
    },
    write<K extends RehabList>(kind: K, value: RehabLists[K]): void {
      storage.setItem(keys[kind], JSON.stringify(value));
    },
  };
}

export type SharedHousing = Omit<Logement, 'taches'>;
export interface SharedTask { logementId: string; tache: Tache }
export interface SharedRehabSnapshot {
  logements: SharedHousing[];
  tasks: SharedTask[];
  presets: PresetTache[];
  quitusModels: QuitusModele[];
}

// Each create must be atomic, reject an existing identifier and never overwrite data.
export interface SharedRehabStore {
  read(projectCode: string): Promise<SharedRehabSnapshot>;
  createHousing(projectCode: string, logement: SharedHousing): Promise<boolean>;
  createTask(projectCode: string, task: SharedTask, expectedHousing: SharedHousing): Promise<boolean>;
  createPreset(projectCode: string, preset: PresetTache): Promise<boolean>;
  createQuitusModel(projectCode: string, model: QuitusModele): Promise<boolean>;
}

export type MigrationKind = 'logement' | 'tache' | 'preset' | 'modele';
export interface MigrationItem {
  kind: MigrationKind;
  id: string;
  label: string;
  status: 'new' | 'identical' | 'conflict';
  reason?: string;
  logementId?: string;
}

export const sameRehabData = (left: unknown, right: unknown): boolean => {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]));
    }
    return value;
  };
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
};

export const housingIdentity = (housing: SharedHousing) =>
  [housing.batiment, housing.cage, housing.etage, housing.numero]
    .map((part) => part.trim().toLocaleLowerCase('fr')).join('\u0000');

export function previewMigration(local: RehabLists, shared: SharedRehabSnapshot): MigrationItem[] {
  const items: MigrationItem[] = [];
  const addModels = <T extends { id: string }>(
    kind: 'preset' | 'modele', source: T[], target: T[], label: (item: T) => string,
  ) => {
    for (const item of source) {
      const existing = target.find((candidate) => candidate.id === item.id);
      const name = label(item).trim().toLocaleLowerCase('fr');
      const duplicate = source.filter((candidate) => candidate.id === item.id || (name && label(candidate).trim().toLocaleLowerCase('fr') === name)).length > 1;
      const sameName = target.some((candidate) => candidate.id !== item.id && name && label(candidate).trim().toLocaleLowerCase('fr') === name);
      items.push({ kind, id: item.id, label: label(item), status: duplicate || sameName ? 'conflict' : !existing ? 'new' : sameRehabData(item, existing) ? 'identical' : 'conflict', ...(duplicate || sameName ? { reason: 'Identifiant ou nom de modèle déjà utilisé.' } : existing && !sameRehabData(item, existing) ? { reason: 'Identifiant déjà utilisé par un autre modèle.' } : {}) });
    }
  };
  addModels('preset', local.presets, shared.presets, (item) => item.titre);
  addModels('modele', local.quitusModels, shared.quitusModels, (item) => item.nom);
  for (const logement of local.logements) {
    const { taches, ...housing } = logement;
    const existing = shared.logements.find((item) => item.id === housing.id);
    const duplicate = local.logements.filter((item) => item.id === housing.id || housingIdentity(item) === housingIdentity(housing)).length > 1;
    const collision = shared.logements.some((item) => item.id !== housing.id && housingIdentity(item) === housingIdentity(housing));
    const status = duplicate || collision ? 'conflict' : !existing ? 'new' : sameRehabData(housing, existing) ? 'identical' : 'conflict';
    items.push({ kind: 'logement', id: housing.id, label: `Bât. ${housing.batiment} · Log. ${housing.numero}`, status, ...(status === 'conflict' ? { reason: 'Logement déjà présent ou identité locale ambiguë.' } : {}) });
    for (const tache of taches) {
      const old = shared.tasks.find((item) => item.logementId === housing.id && item.tache.id === tache.id);
      const duplicateTask = taches.filter((item) => item.id === tache.id).length > 1;
      const similar = shared.tasks.some((item) => item.logementId === housing.id && item.tache.id !== tache.id && item.tache.type === tache.type && item.tache.titre.trim().toLocaleLowerCase('fr') === tache.titre.trim().toLocaleLowerCase('fr'));
      const taskStatus = status === 'conflict' || duplicateTask || similar ? 'conflict' : !old ? 'new' : sameRehabData(tache, old.tache) ? 'identical' : 'conflict';
      items.push({ kind: 'tache', id: tache.id, logementId: housing.id, label: `${housing.batiment} / ${housing.numero} · ${tache.titre}${tache.quitus ? ' · Quitus signé' : tache.quitusBrouillon ? ' · Brouillon' : ''}`, status: taskStatus, ...(taskStatus === 'conflict' ? { reason: old?.tache.quitus ? 'Quitus signé existant protégé.' : 'Tâche existante différente ou logement en conflit.' } : {}) });
    }
  }
  return items;
}

export async function importMigration(
  projectCode: string, local: RehabLists, shared: SharedRehabStore,
): Promise<{ imported: number; conflicts: number }> {
  const code = normalizeRehabProjectCode(projectCode);
  const plan = previewMigration(local, await shared.read(code));
  let imported = 0;
  let conflicts = plan.filter((item) => item.status === 'conflict').length;
  for (const item of plan.filter((candidate) => candidate.status === 'new')) {
    let created: boolean;
    if (item.kind === 'logement') {
      const logement = local.logements.find((value) => value.id === item.id)!;
      const { taches: _taches, ...housing } = logement;
      created = await shared.createHousing(code, housing);
    } else if (item.kind === 'tache') {
      const logement = local.logements.find((value) => value.id === item.logementId)!;
      const { taches, ...housing } = logement;
      created = await shared.createTask(code, { logementId: logement.id, tache: taches.find((value) => value.id === item.id)! }, housing);
    } else if (item.kind === 'preset') {
      created = await shared.createPreset(code, local.presets.find((value) => value.id === item.id)!);
    } else {
      created = await shared.createQuitusModel(code, local.quitusModels.find((value) => value.id === item.id)!);
    }
    if (created) imported += 1;
    else conflicts += 1;
  }
  return { imported, conflicts };
}
