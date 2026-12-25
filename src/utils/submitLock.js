// Empêche deux envois simultanés de la même action : un second appui pendant l'enregistrement est ignoré.
export function createSubmitLock() {
  const running = new Set();
  return async (key, task) => {
    if (running.has(key)) return undefined;
    running.add(key);
    try {
      return await task();
    } finally {
      running.delete(key);
    }
  };
}
