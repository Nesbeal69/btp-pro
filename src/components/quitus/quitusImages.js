// Images d'un quitus, préparées dans le navigateur : photos en JPEG de 1 600 px au plus, signatures en petit PNG.
const PHOTO_SIDE = 1600;
const SIGNATURE_WIDTH = 480;
const LOGO_SIDE = 600;

function draw(source, width, height, background) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (background) { context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height); }
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function toJpeg(file, side, quality) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = draw(bitmap, bitmap.width * scale, bitmap.height * scale, '#fff');
    const blob = await new Promise(resolve => { canvas.toBlob(resolve, 'image/jpeg', quality); });
    if (!blob) throw new Error('Conversion de la photo impossible.');
    return blob;
  } finally {
    bitmap.close();
  }
}

export const photoToJpeg = file => toJpeg(file, PHOTO_SIDE, 0.8);
// Fond transparent remplacé par du blanc, comme la page du PDF.
export const logoToJpeg = file => toJpeg(file, LOGO_SIDE, 0.9);

export async function shrinkSignature(dataUrl) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const scale = Math.min(1, SIGNATURE_WIDTH / image.width);
  return draw(image, image.width * scale, image.height * scale).toDataURL('image/png');
}

export const blobToDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

// Petit logo BÂTIR+ PRO du pied de page (icône du site). Illisible : le PDF garde la mention seule.
export async function readAppLogo() {
  try {
    const response = await fetch('/icons/favicon-64.png');
    // Un chemin absent peut renvoyer la page de l'application au lieu d'une image.
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) return null;
    return await blobToDataUrl(await response.blob());
  } catch (error) {
    console.error('Logo du pied de page illisible :', error);
    return null;
  }
}
