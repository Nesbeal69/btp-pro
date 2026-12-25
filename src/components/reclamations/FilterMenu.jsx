import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Funnel } from 'lucide-react';
import SearchField from '../ui/SearchField';
import { FOCUS } from '../ui/focus';
import { foldText } from '../../utils/reclamations';

const SEARCH_FROM = 9;
const WIDTH = 272;
const MARGIN = 8;
const ROW = 'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm tabular-nums text-slate-900 hover:bg-(--app-tint) has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600 md:min-h-8';

// Menu de valeurs à cocher, façon tableur. options : { value, text, count }.
// `variant` : 'field' (champ du panneau) ou 'column' (entonnoir d'une colonne). `single` : une seule valeur à la fois.
// Le menu est un « popover » du navigateur : il passe au-dessus du tableau sans être coupé ; Échap ou un clic à côté le ferme.
export default function FilterMenu({ t, label, options, selected, onToggle, onClear, single = false, active = selected.length > 0, variant = 'field' }) {
  const id = useId();
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const search = foldText(query);
  const shown = search ? options.filter(option => foldText(option.text).includes(search)) : options;
  const chosen = options.filter(option => selected.includes(option.value)).map(option => option.text);
  const name = t('complaints.filters.by', { name: label });

  // Sous le bouton, ou au-dessus s'il reste trop peu de place ; toujours dans l'écran.
  const place = () => {
    const button = buttonRef.current?.getBoundingClientRect();
    if (!button || !menuRef.current) return;
    const width = Math.min(Math.max(WIDTH, variant === 'field' ? button.width : 0), window.innerWidth - 2 * MARGIN);
    const below = window.innerHeight - button.bottom - 2 * MARGIN;
    const up = below < 240 && button.top > below;
    Object.assign(menuRef.current.style, {
      width: `${width}px`,
      left: `${Math.max(MARGIN, Math.min(button.left, window.innerWidth - width - MARGIN))}px`,
      top: up ? 'auto' : `${button.bottom + 4}px`,
      bottom: up ? `${window.innerHeight - button.top + 4}px` : 'auto',
      maxHeight: `${Math.min(360, up ? button.top - 2 * MARGIN : below)}px`,
    });
  };
  useEffect(() => {
    if (!open) return undefined;
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  });

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        popoverTarget={id}
        aria-expanded={open}
        aria-label={variant === 'column' || chosen.length ? [name, chosen.join(', ')].filter(Boolean).join(' : ') : name}
        className={variant === 'column'
          ? `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-slate-200 ${FOCUS} ${active ? 'bg-blue-100 text-blue-700' : 'text-slate-600'}`
          : `app-field flex w-full items-center justify-between gap-2 px-3 text-left text-sm ${FOCUS} ${active ? 'border-blue-600!' : ''}`}
      >
        {variant === 'column' ? <Funnel className="h-4 w-4" aria-hidden="true" /> : (
          <>
            <span className="min-w-0 truncate">{chosen.join(', ') || t('complaints.filters.any')}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          </>
        )}
      </button>
      <div
        ref={menuRef}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={name}
        onBeforeToggle={event => { if (event.newState === 'open') place(); }}
        onToggle={event => { setOpen(event.newState === 'open'); if (event.newState !== 'open') setQuery(''); }}
        className="fixed inset-auto m-0 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 font-normal shadow-lg"
      >
        {open && (
          <>
            {options.length >= SEARCH_FROM && <SearchField value={query} onChange={setQuery} label={t('complaints.filters.search', { name: label })} className="mb-1.5 block" />}
            {!single && !search && (
              <label className={ROW}>
                <input type="checkbox" checked={!selected.length} onChange={onClear} className="h-4 w-4 shrink-0 accent-blue-600 outline-none" />
                <span className="flex-1 font-semibold">{t('complaints.filters.any')}</span>
              </label>
            )}
            {shown.map(({ value, text, count }) => (
              <label key={value} className={ROW}>
                <input type={single ? 'radio' : 'checkbox'} name={single ? `${id}-choice` : undefined} checked={selected.includes(value)} onChange={() => onToggle(value)} className="h-4 w-4 shrink-0 accent-blue-600 outline-none" />
                <span className="min-w-0 flex-1 break-words">{text}</span>
                {count !== undefined && <span className="text-xs text-slate-600">{count}</span>}
              </label>
            ))}
            {!shown.length && <p className="px-2 py-1.5 text-[13px] text-slate-600">{t('complaints.filters.none')}</p>}
          </>
        )}
      </div>
    </>
  );
}
