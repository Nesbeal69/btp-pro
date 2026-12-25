// Les quatre langues réunies, pour les tests seulement : l'application ne doit pas importer ce fichier,
// il ramènerait toutes les langues dans le premier chargement (voir dictionaries.js).
import en from './locales/en.js';
import fr from './locales/fr.js';
import pt from './locales/pt.js';
import ro from './locales/ro.js';

export { dateLocales, languageNames, supportedLanguages } from './languages.js';
export const translations = { fr, en, pt, ro };
