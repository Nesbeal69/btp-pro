// Compression d'une photo d'outil dans le navigateur avant enregistrement dans le document Firestore.

export const MAX_PHOTO_BYTES = 200 * 1024;
const MAX_DIMENSION = 900;

const loadImage = file => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image-unreadable')); };
  image.src = url;
});

/** Renvoie une URL data JPEG de moins de 200 Ko, ou lève `image-unreadable` / `image-too-large`. */
export async function compressToolPhoto(file) {
  if (!file || !String(file.type || '').startsWith('image/')) throw new Error('image-unreadable');
  const image = await loadImage(file);
  let scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.78, 0.65, 0.5]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length * 0.75 <= MAX_PHOTO_BYTES) return dataUrl;
    }
    scale *= 0.7;
  }
  throw new Error('image-too-large');
}
