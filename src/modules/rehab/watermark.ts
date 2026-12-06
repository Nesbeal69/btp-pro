import type { Logement, PhotoMeta, RehabContext } from './types';

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = src;
  });

const readFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

/** Redimensionne (max 1600px) et incruste le filigrane. Retourne un JPEG data URL. */
export const stampPhoto = async (
  file: File,
  logement: Logement,
  ctx: RehabContext,
  maxSide = 1600,
): Promise<{ dataUrl: string; meta: PhotoMeta }> => {
  const img = await loadImage(await readFile(file));
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas indisponible');
  g.drawImage(img, 0, 0, w, h);

  const now = new Date();
  const lines = [
    ctx.chantier,
    `Bât. ${logement.batiment}${logement.cage ? ` / Cage ${logement.cage}` : ''} - Log. ${logement.numero} (ét. ${logement.etage})`,
    `${now.toLocaleDateString('fr-FR')} ${now.toLocaleTimeString('fr-FR')} - ${ctx.operateur}`,
  ];
  const fs = Math.max(14, Math.round(w / 38));
  const pad = Math.round(fs * 0.6);
  const lh = Math.round(fs * 1.3);
  const boxH = lines.length * lh + pad * 2;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0, h - boxH, w, boxH);
  g.font = `600 ${fs}px sans-serif`;
  g.fillStyle = '#fff';
  g.textBaseline = 'top';
  lines.forEach((line, i) => g.fillText(line, pad, h - boxH + pad + i * lh, w - pad * 2));

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.82),
    meta: { prisLe: now.toISOString(), operateur: ctx.operateur, chantier: ctx.chantier, largeur: w, hauteur: h },
  };
};
