// Images d'un quitus, préparées dans le navigateur : photos en JPEG de 1 600 px au plus, signatures en petit PNG.
const PHOTO_SIDE = 1600;
const SIGNATURE_WIDTH = 480;

function draw(source, width, height, background) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (background) { context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height); }
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function photoToJpeg(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = draw(bitmap, bitmap.width * scale, bitmap.height * scale, '#fff');
    const blob = await new Promise(resolve => { canvas.toBlob(resolve, 'image/jpeg', 0.8); });
    if (!blob) throw new Error('Conversion de la photo impossible.');
    return blob;
  } finally {
    bitmap.close();
  }
}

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
