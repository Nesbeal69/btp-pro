// Pièces jointes d'une feuille de route : enregistrées en base64 dans le document Firestore, limité à 1 Mio.
export const PLAN_FILE_MAX_BYTES = 600 * 1024;
// Place gardée pour les tâches et les métadonnées de la feuille.
export const PLAN_FILES_MAX_ENCODED = 950 * 1024;

const DATA_URL_PREFIX = 64;
const encodedSize = bytes => Math.ceil(bytes / 3) * 4 + DATA_URL_PREFIX;

const PDF_TYPE = 'application/pdf';
const PDF_SIGNATURE = 'JVBERi0'; // « %PDF- » en base64

// Vrai PDF, reconnu à son contenu : data URL au type toujours réécrit en application/pdf. Sinon null.
// Le nom et le type annoncés ne prouvent rien. Même contrôle que planPdf dans firestore.rules.
export function toPdfDataUrl(data) {
  if (typeof data !== 'string') return null;
  const comma = data.indexOf(',');
  if (comma < 0 || !/^data:.*;base64$/i.test(data.slice(0, comma))) return null;
  const body = data.slice(comma + 1);
  return body.startsWith(PDF_SIGNATURE) ? `data:${PDF_TYPE};base64,${body}` : null;
}

// Avant un enregistrement : `files` prêts à écrire, `refused` à retirer par l'utilisateur.
export function checkPlanFiles(list) {
  const files = [];
  const refused = [];
  for (const file of Array.isArray(list) ? list : []) {
    const data = toPdfDataUrl(file?.data);
    if (data) files.push({ ...file, data });
    else refused.push(file);
  }
  return { files, refused };
}

// Contenu à ouvrir : un Blob application/pdf, donc jamais exécuté comme une page de l'application. Sinon null.
export function planFileBlob(file) {
  const data = toPdfDataUrl(file?.data);
  if (!data) return null;
  try {
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), char => char.charCodeAt(0));
    return new Blob([bytes], { type: PDF_TYPE });
  } catch {
    return null;
  }
}

// Nom de téléchargement : toujours en .pdf, pour ne pas rouvrir le fichier comme une page depuis l'appareil.
export function pdfFileName(name) {
  const clean = String(name || '').trim();
  if (!clean) return 'document.pdf';
  return /\.pdf$/i.test(clean) ? clean : `${clean}.pdf`;
}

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
