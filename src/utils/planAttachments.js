// Pièces jointes d'une feuille de route : enregistrées en base64 dans le document Firestore, limité à 1 Mio.
export const PLAN_FILE_MAX_BYTES = 600 * 1024;
// Place gardée pour les tâches et les métadonnées de la feuille.
export const PLAN_FILES_MAX_ENCODED = 950 * 1024;

const DATA_URL_PREFIX = 64;
const encodedSize = bytes => Math.ceil(bytes / 3) * 4 + DATA_URL_PREFIX;

// Trie les fichiers choisis : acceptés, trop lourds seuls, ou en trop par rapport à la place restante.
export function selectPlanFiles(files, currentFiles = []) {
  let used = (currentFiles || []).reduce((sum, file) => sum + String(file?.data || '').length, 0);
  const result = { accepted: [], tooLarge: [], overTotal: [] };
  for (const file of files) {
    if (file.size > PLAN_FILE_MAX_BYTES) {
      result.tooLarge.push(file);
    } else if (used + encodedSize(file.size) > PLAN_FILES_MAX_ENCODED) {
      result.overTotal.push(file);
    } else {
      used += encodedSize(file.size);
      result.accepted.push(file);
    }
  }
  return result;
}
