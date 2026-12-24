import { useId, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { searchEntries } from '../utils/globalSearch';
import { FOCUS } from './ui/focus';

// `getEntries` : appelé seulement pendant la saisie (voir src/utils/globalSearch.js).
export default function HeaderSearch({ t, getEntries }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef(null);
  const ready = open && query.trim().length > 1;
  const results = ready ? searchEntries(getEntries(), query) : [];
  const current = Math.min(active, results.length - 1);

  const choose = entry => {
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
    entry.open();
  };
  const handleKey = event => {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (!results.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length);
    }
    if (event.key === 'Enter') { event.preventDefault(); choose(results[current]); }
  };

  return (
    <div className="relative w-44 xl:w-52" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={t('common.search')}
        aria-expanded={ready}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={results.length ? `${listId}-${current}` : undefined}
        autoComplete="off"
        value={query}
        placeholder={t('common.search')}
        onFocus={() => setOpen(true)}
        onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }}
        onKeyDown={handleKey}
        className={`app-field w-full pl-8 pr-2.5 text-[13px] placeholder:text-slate-500 ${FOCUS}`}
      />
      {ready && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-80 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
          <ul id={listId} role="listbox" aria-label={t('common.search')}>
            {results.map((entry, index) => (
              <li
                key={entry.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === current}
                // Le champ garde le focus : le clic n'est pas perdu à sa fermeture.
                onMouseDown={event => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(entry)}
                className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 ${index === current ? 'bg-blue-50' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-slate-950">{entry.label}</span>
                  {entry.detail && <span className="block truncate text-xs text-slate-600">{entry.detail}</span>}
                </span>
                <span className="shrink-0 text-xs text-slate-600">{entry.group}</span>
              </li>
            ))}
          </ul>
          {results.length === 0 && <p role="status" className="px-2.5 py-2 text-[13px] text-slate-600">{t('nav.searchEmpty')}</p>}
        </div>
      )}
    </div>
  );
}
