// Contrastes WCAG des couleurs Tailwind : utilisé par les tests seulement.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Couleurs réelles de Tailwind (oklch) → luminance relative WCAG.
const theme = readFileSync(new URL('../../node_modules/tailwindcss/theme.css', import.meta.url), 'utf8');
export function luminance(name) {
  if (name === 'white') return 1;
  const match = new RegExp(`--color-${name}: oklch\\(([\\d.]+)% ([\\d.]+) ([\\d.]+)\\)`).exec(theme);
  assert.ok(match, `couleur inconnue : ${name}`);
  const [lightness, chroma, hue] = [match[1] / 100, Number(match[2]), (match[3] * Math.PI) / 180];
  const [a, b] = [chroma * Math.cos(hue), chroma * Math.sin(hue)];
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = value => Math.min(1, Math.max(0, value));
  return 0.2126 * channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
    + 0.7152 * channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
    + 0.0722 * channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
}
export const contrast = (one, two) => {
  const [dark, light] = [luminance(one), luminance(two)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};
export const gradientStops = classes => [...classes.matchAll(/(?:from|to)-((?:[a-z]+-\d+)|white)(?= |$)/g)].map(match => match[1]);
