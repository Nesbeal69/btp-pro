import { Languages } from 'lucide-react';
import { languageNames, supportedLanguages } from './translations';
import { useTranslation } from './useTranslation';

const languageFlags = {
  fr: '🇫🇷',
  en: '🇬🇧',
  pt: '🇵🇹',
  ro: '🇷🇴',
};

export default function LanguageSelector({ className = '' }) {
  const { language, setLanguage, t } = useTranslation();

  return (
    <label className={`inline-flex items-center gap-2 ${className}`}>
      <Languages className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
      <span className="sr-only">{t('language.select')}</span>
      <select
        value={language}
        onChange={event => setLanguage(event.target.value)}
        aria-label={t('language.select')}
        className="min-w-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      >
        {supportedLanguages.map(code => (
          <option key={code} value={code}>
            {languageFlags[code]} {languageNames[code]} ({code})
          </option>
        ))}
      </select>
    </label>
  );
}
