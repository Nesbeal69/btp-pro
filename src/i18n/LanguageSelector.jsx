import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Languages } from 'lucide-react';
import { languageNames, supportedLanguages } from './translations';
import { useTranslation } from './useTranslation';

const languageFlags = {
  fr: '🇫🇷',
  en: '🇬🇧',
  pt: '🇵🇹',
  ro: '🇷🇴',
};

// `plain` : liste sans pictogramme de langue, avec un chevron, pour l'écran de connexion.
export default function LanguageSelector({ className = '', alignEnd = false, plain = false }) {
  const { language, setLanguage, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const handleClick = event => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const handleResize = () => {
      if (window.matchMedia('(min-width: 64rem)').matches) setOpen(false);
    };
    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`inline-flex flex-col items-start gap-2 lg:flex-row lg:items-center ${className}`}>
      <div className={`flex flex-col ${alignEnd ? 'items-end' : 'items-start'} lg:hidden`}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={`${t('language.select')} : ${languageNames[language]}`}
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen(value => !value)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-xl outline-none transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <span aria-hidden="true">{languageFlags[language]}</span>
        </button>
        {open && (
          <ul id={menuId} aria-label={t('language.select')} className="mt-2 w-40 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
            {supportedLanguages.map(code => (
              <li key={code}>
                <button
                  type="button"
                  aria-pressed={language === code}
                  onClick={() => {
                    setLanguage(code);
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-blue-500 ${language === code ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'}`}
                >
                  <span aria-hidden="true">{languageFlags[code]}</span>
                  {languageNames[code]}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <label className={`hidden items-center gap-2 lg:inline-flex${plain ? ' relative' : ''}`}>
        {plain
          ? <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-500" aria-hidden="true" />
          : <Languages className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />}
        <span className="sr-only">{t('language.select')}</span>
        <select
          value={language}
          onChange={event => setLanguage(event.target.value)}
          aria-label={t('language.select')}
          className={`min-w-0 cursor-pointer rounded-lg border bg-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 ${plain
            ? 'h-9 appearance-none border-slate-300 pl-3 pr-9 text-sm text-slate-800'
            : 'border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700'}`}
        >
          {supportedLanguages.map(code => (
            <option key={code} value={code}>
              {languageFlags[code]} {languageNames[code]} ({code})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
