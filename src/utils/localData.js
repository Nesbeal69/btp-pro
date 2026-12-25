// Données Firestore gardées sur l'appareil : à qui elles sont, et quand les effacer.
// Logique pure (stockage et Firestore injectés par src/firebase.js), testée dans localData.test.js.
//
// - Session durable : cache sur disque, propre à un seul compte (`uid`), effacé dès que la session se termine.
// - « Rester connecté » décoché : cache en mémoire seulement, rien n'est écrit sur l'appareil.
// `synced` : lectures déjà reçues en entier du serveur ; voir utils/snapshotGate.js.
export const LOCAL_DATA_KEY = 'btp:local-data';
export const SESSION_ONLY_KEY = 'btp:session-only';
const MAX_SYNCED_READS = 400;

const safely = (action, fallback) => {
  try { return action() ?? fallback; } catch { return fallback; }
};
const within = (promise, delay) => {
  let timer;
  return Promise.race([
    Promise.resolve(promise).then(() => true, () => false),
    new Promise(resolve => { timer = setTimeout(() => resolve(false), delay); }),
  ]).finally(() => clearTimeout(timer));
};

// open(persistent) → instance ; close(instance) et erase(instance) → promesses ; onOpen : nouvelle instance.
export function createLocalData({ storage, session, open, close, erase, onOpen, eraseDelay = 3000 }) {
  const read = () => {
    const value = safely(() => JSON.parse(storage().getItem(LOCAL_DATA_KEY)), {});
    return { uid: String(value.uid || ''), synced: Array.isArray(value.synced) ? value.synced : [] };
  };
  const write = value => safely(() => storage().setItem(LOCAL_DATA_KEY, JSON.stringify(value)));

  // Firestore garde aussi des repères entre onglets (`firestore_…`) : laissés là, ils font passer un cache vide
  // ou partiel de la session suivante pour confirmé par le serveur.
  const forget = () => safely(() => {
    const store = storage();
    store.removeItem(LOCAL_DATA_KEY);
    Array.from({ length: store.length }, (_, index) => store.key(index))
      .filter(key => key?.startsWith('firestore_'))
      .forEach(key => store.removeItem(key));
  });

  let persistent = safely(() => session().getItem(SESSION_ONLY_KEY), '') !== 'true';
  let owner = ''; // compte qui utilise l'instance ouverte dans cet onglet
  let memorySynced = new Set();
  let instance = open(persistent);
  onOpen(instance);

  let queue = Promise.resolve();
  const enqueue = action => {
    queue = queue.then(action, action);
    return queue;
  };

  const reopen = async ({ keep, clear }) => {
    await within(close(instance), eraseDelay);
    // Effacement impossible (autre onglet figé) : la suite reste en mémoire et l'effacement est retenté plus tard.
    const cleared = !clear || await within(erase(instance), eraseDelay);
    if (clear && cleared) forget();
    persistent = keep && cleared;
    owner = '';
    memorySynced = new Set();
    instance = open(persistent);
    onOpen(instance);
  };

  return {
    // Avant la connexion : cache sur disque (« Rester connecté ») ou en mémoire.
    prepare: stay => enqueue(async () => {
      safely(() => (stay ? session().removeItem(SESSION_ONLY_KEY) : session().setItem(SESSION_ONLY_KEY, 'true')));
      if (persistent !== stay) await reopen({ keep: stay, clear: false });
    }),
    // Session ouverte : les données d'un autre compte sont effacées avant toute lecture.
    claim: uid => enqueue(async () => {
      if (owner === uid) return;
      const foreign = Boolean(read().uid) && read().uid !== uid;
      if ((foreign && persistent) || owner) await reopen({ keep: persistent, clear: foreign && persistent });
      owner = uid;
      if (persistent && read().uid !== uid) write({ uid, synced: [] });
    }),
    // Session fermée (déconnexion, expiration, autre onglet) ou visite sans compte.
    release: () => enqueue(async () => {
      const stored = read().uid;
      // Un autre onglet a déjà ouvert la session d'un autre compte : ses données ne sont pas à nous.
      const clear = persistent && (owner ? !stored || stored === owner : Boolean(stored));
      const wasSessionOnly = safely(() => session().getItem(SESSION_ONLY_KEY), '') === 'true';
      safely(() => session().removeItem(SESSION_ONLY_KEY));
      if (owner || clear || wasSessionOnly) await reopen({ keep: true, clear });
    }),
    wasSynced: key => (persistent ? read().synced.includes(key) : memorySynced.has(key)),
    markSynced: key => {
      if (!persistent) { memorySynced.add(key); return; }
      const stored = read();
      if (!owner || stored.uid !== owner || stored.synced.includes(key)) return;
      write({ uid: owner, synced: [...stored.synced, key].slice(-MAX_SYNCED_READS) });
    },
  };
}
