// Réduction des photos dans le navigateur avant l'envoi dans Documents : moins de stockage et surtout
// moins de téléchargement à chaque consultation. 2 560 px gardent lisible une page ou un plan photographié.
// Seuls JPEG et WebP sont touchés (PNG = captures et plans, HEIC = illisible par la plupart des navigateurs).
// Au moindre doute (décodage impossible, gain trop faible), le fichier d'origine est envoyé tel quel.

export const MAX_PHOTO_SIDE = 2560;
export const MIN_PHOTO_BYTES = 600 * 1024;
const QUALITY = 0.78;
const PHOTO_TYPES = ['image/jpeg', 'image/webp'];

export function isCompressible(file) {
  return PHOTO_TYPES.includes(String(file?.type || '').toLowerCase()) && file.size > MIN_PHOTO_BYTES;
}

export function targetSize(width, height, maxSide = MAX_PHOTO_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function encodeInBrowser(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = targetSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
    return await new Promise(resolve => { canvas.toBlob(resolve, file.type, QUALITY); });
  } finally {
    bitmap.close();
  }
}

// Une photo à la fois : décoder vingt photos ensemble saturerait la mémoire d'un téléphone.
let queue = Promise.resolve();

export function compressPhoto(file, encode = encodeInBrowser) {
  if (!isCompressible(file)) return Promise.resolve(file);
  const result = queue.then(async () => {
    try {
      const blob = await encode(file);
      if (!blob || blob.type !== file.type || blob.size > file.size * 0.9) return file;
      return new File([blob], file.name, { type: file.type, lastModified: file.lastModified });
    } catch (error) {
      console.warn('Photo envoyée sans réduction :', error);
      return file;
    }
  });
  queue = result;
  return result;
}
