// Photo de profil réduite dans le navigateur : la fiche du compte est relue souvent, elle doit rester légère.
const MAX_SIDE = 320;
export const PROFILE_PHOTO_LIMIT = 200000;

export async function profilePhotoDataUrl(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('unreadable-image'));
      element.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.85);
    if (data.length > PROFILE_PHOTO_LIMIT) throw new Error('image-too-large');
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
