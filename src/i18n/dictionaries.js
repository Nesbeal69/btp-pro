import fr from './locales/fr.js';

// Le français est toujours chargé (textes de secours) ; les autres langues seulement si elles sont choisies.
const loaders = {
  en: () => import('./locales/en.js'),
  pt: () => import('./locales/pt.js'),
  ro: () => import('./locales/ro.js'),
};
const loaded = { fr };

export const frenchDictionary = fr;
export const loadedDictionary = language => loaded[language];

export async function loadDictionary(language) {
  if (!loaded[language]) loaded[language] = (await loaders[language]()).default;
  return loaded[language];
}
