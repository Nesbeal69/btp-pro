import { useCallback, useEffect, useMemo, useState } from 'react';
import { frenchDictionary, loadDictionary, loadedDictionary } from './dictionaries';
import { dateLocales, supportedLanguages } from './languages';
import { I18nContext } from './I18nContext';

const LANGUAGE_STORAGE_KEY = 'btp:language';

export function getStoredLanguage() {
  try {
    const storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return supportedLanguages.includes(storedLanguage) ? storedLanguage : 'fr';
  } catch (error) {
    console.error('Impossible de lire la langue enregistrée :', error);
    return 'fr';
  }
}

function getValue(dictionary, path) {
  return path.split('.').reduce((value, part) => value?.[part], dictionary);
}

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(getStoredLanguage);
  // Textes affichés : ceux de la langue précédente restent à l'écran pendant le chargement de la nouvelle.
  const [dictionary, setDictionary] = useState(() => loadedDictionary(language) || frenchDictionary);

  useEffect(() => {
    let current = true;
    loadDictionary(language).then(next => {
      if (current) setDictionary(next);
    }).catch(error => console.error('Impossible de charger la langue :', error));
    return () => { current = false; };
  }, [language]);

  const setLanguage = useCallback((nextLanguage) => {
    if (!supportedLanguages.includes(nextLanguage)) {
      console.error(`Langue non prise en charge : ${nextLanguage}`);
      return;
    }

    setLanguageState(nextLanguage);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch (error) {
      console.error('Impossible de mémoriser la langue sélectionnée :', error);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo(() => {
    const t = (key, values = {}) => {
      const localizedValue = getValue(dictionary, key);
      const fallbackValue = getValue(frenchDictionary, key);
      const template = typeof localizedValue === 'string'
        ? localizedValue
        : typeof fallbackValue === 'string'
          ? fallbackValue
          : key;

      return template.replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? ''));
    };

    return { language, setLanguage, t, dateLocale: dateLocales[language] || dateLocales.fr };
  }, [language, setLanguage, dictionary]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
