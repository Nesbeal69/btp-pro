import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { searchByName } from '../../utils/searchPeople';
import { FOCUS } from './focus';

// Choix d'une ou plusieurs personnes : recherche avec liste dépliante, noms choisis sous la barre.
// `options` : { uid, name, detail } ; « all » est l'option « tout le monde ». `openUp` : liste vers le haut, pour un dernier
// champ de fenêtre. `keepUnknown` : un choix absent des options reste affiché par son numéro, pour pouvoir le retirer.
export default function PeoplePicker({
  t, label, emptyText, options, selected, onToggle, openUp = false, keepUnknown = false,
  labelClassName = 'mb-1 text-xs font-semibold text-slate-700',
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const results = searchByName(options, search);
  const activeIndex = Math.min(active, results.length - 1);
  const isChosen = uid => selected.some(value => String(value) === String(uid));
  const chosen = [
    ...options.filter(option => isChosen(option.uid)),
    ...(keepUnknown ? selected.filter(uid => !options.some(option => String(option.uid) === String(uid))).map(uid => ({ uid, name: String(uid) })) : []),
  ];
  const count = chosen.filter(option => option.uid !== 'all').length;
  const listRef = useRef(null);
  useEffect(() => { if (open) listRef.current?.scrollIntoView({ block: 'nearest' }); }, [open]);

  const show = index => {
    setOpen(true);
    setActive(index);
    document.getElementById(`${id}-${index}`)?.scrollIntoView({ block: 'nearest' });
  };
  const toggle = uid => {
    onToggle(uid);
    setSearch('');
    setActive(Math.max(0, options.findIndex(option => option.uid === uid)));
  };
  const onKeyDown = event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      show(open ? Math.min(activeIndex + 1, results.length - 1) : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      show(Math.max(activeIndex - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault(); // n'envoie pas le formulaire
      if (open && results[activeIndex]) toggle(results[activeIndex].uid);
    } else if (event.key === 'Escape' && open) {
      event.stopPropagation(); // ferme la liste, pas la fenêtre
      setOpen(false);
    }
  };

  return (
    <div>
      <label htmlFor={`${id}-input`} className={`block ${labelClassName}`}>
        {label}{count > 0 && ` · ${count}`}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && results.length > 0 ? `${id}-${activeIndex}` : undefined}
          value={search}
          placeholder={t('common.searchPerson')}
          onClick={() => setOpen(true)}
          onChange={event => { setSearch(event.target.value); setActive(0); setOpen(true); }}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={`min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-11 text-base text-slate-900 placeholder:text-slate-500 md:min-h-10 md:text-sm ${FOCUS}`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onMouseDown={event => { event.preventDefault(); inputRef.current?.focus(); setOpen(!open); }}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-600"
        >
          <ChevronDown className={`h-4 w-4 ${open === openUp ? '' : 'rotate-180'}`} aria-hidden="true" />
        </button>
        {open && (
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-multiselectable="true"
            aria-label={label}
            onMouseDown={event => event.preventDefault()}
            className={`absolute left-0 right-0 z-20 max-h-56 scroll-mb-24 overflow-y-auto rounded-lg border border-slate-300 bg-white py-1 shadow-lg ${openUp ? 'bottom-full mb-1' : 'top-full mt-1'}`}
          >
            {results.length === 0 && (
              <li role="presentation" className="px-3 py-2.5 text-sm text-slate-600">
                {options.length === 0 ? emptyText : t('common.noResults')}
              </li>
            )}
            {results.map((option, index) => {
              const isSelected = isChosen(option.uid);
              return (
                <li
                  key={option.uid}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => toggle(option.uid)}
                  onMouseEnter={() => setActive(index)}
                  className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm md:min-h-9 ${index === activeIndex ? 'bg-slate-100' : ''} ${isSelected ? 'font-semibold text-blue-800' : 'text-slate-800'}`}
                >
                  <span className="min-w-0 truncate">
                    {option.name}{option.detail && <span className="font-normal text-slate-600"> · {option.detail}</span>}
                  </span>
                  {isSelected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map(option => (
            <li key={option.uid} className="flex max-w-full items-center rounded-lg border border-slate-300 bg-slate-50 pl-2.5 text-sm text-slate-800">
              <span className="min-w-0 truncate">{option.name}</span>
              <button
                type="button"
                onClick={() => onToggle(option.uid)}
                aria-label={t('common.removePerson', { name: option.name })}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:text-slate-950 md:h-8 md:w-8 ${FOCUS}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
