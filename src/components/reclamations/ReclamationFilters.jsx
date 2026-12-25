import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import SearchField from '../ui/SearchField';
import { CANCEL_BUTTON, FOCUS } from '../ui/focus';
import { foldText } from '../../utils/reclamations';
import { FACETS, NO_FILTERS, filterCount, toggleFilter } from './filterModel';

const LIMIT = 12;
const CHIP = `app-choice inline-flex min-h-11 max-w-full items-center gap-1.5 px-3 text-sm font-semibold tabular-nums md:min-h-8 md:px-2.5 md:text-[13px] ${FOCUS}`;
const PANEL_ID = 'reclamation-filters';
const optionText = ({ zone, label }) => (zone ? `${zone} - ${label}` : label);

export function FiltersButton({ t, open, onToggle, filters }) {
  const count = filterCount(filters);
  return (
    <button type="button" aria-expanded={open} aria-controls={PANEL_ID} onClick={onToggle} className={`${CHIP} md:min-h-9 md:text-sm ${open || count ? 'border-blue-600! text-blue-700' : 'text-slate-700'}`}>
      <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> {t('complaints.filters.title')}{count > 0 && ` (${count})`}
    </button>
  );
}

// Un critère : ses douze premiers choix, puis « Tout voir » et une recherche s'il y en a davantage.
function Facet({ t, facet, options, selected, onToggle }) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  if (!options.length) return null;
  const long = options.length > LIMIT;
  const search = foldText(query);
  const found = long && search ? options.filter(option => foldText(optionText(option)).includes(search)) : options;
  // Un choix actif reste toujours visible.
  const shown = !long || all || search ? found : found.filter((option, index) => index < LIMIT || selected.includes(option.value));
  const title = t(`complaints.filters.${facet}`);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-bold text-slate-700">{title}</legend>
      {long && <SearchField value={query} onChange={setQuery} label={t('complaints.filters.search', { name: title })} className="mb-2 block max-w-xs" />}
      <div className="flex flex-wrap items-center gap-2 md:gap-1.5">
        {shown.map(option => {
          const on = selected.includes(option.value);
          return (
            <button key={option.value} type="button" aria-pressed={on} onClick={() => onToggle(facet, option.value)} className={`${CHIP} ${on ? 'border-blue-600! bg-blue-600! text-white' : 'text-slate-800'}`}>
              <span className="truncate">{optionText(option)}</span> <span className={on ? 'text-white' : 'text-slate-600'}>{option.count}</span>
            </button>
          );
        })}
        {!shown.length && <p className="text-[13px] text-slate-600">{t('complaints.filters.none')}</p>}
        {long && !search && <button type="button" onClick={() => setAll(!all)} className={`min-h-11 px-1 text-[13px] font-semibold text-blue-700 underline md:min-h-8 ${FOCUS}`}>{all ? t('complaints.filters.less') : t('complaints.filters.all', { count: options.length })}</button>}
      </div>
    </fieldset>
  );
}

// Panneau des critères (ouvert à la demande), puis les filtres actifs, chacun retirable.
export default function ReclamationFilters({ t, open, options, filters, onChange, count, onClose }) {
  const toggle = (facet, value) => onChange(toggleFilter(filters, facet, value));
  const active = FACETS.flatMap(facet => filters[facet].map(value => ({ facet, value, option: options[facet].find(entry => entry.value === value) })));
  return (
    <>
      {open && (
        <section id={PANEL_ID} aria-label={t('complaints.filters.title')} className="app-panel grid grid-cols-1 gap-4 p-3 md:grid-cols-2 md:p-4">
          {FACETS.map(facet => <Facet key={facet} t={t} facet={facet} options={options[facet]} selected={filters[facet]} onToggle={toggle} />)}
          {FACETS.every(facet => !options[facet].length) && <p className="text-[13px] text-slate-600">{t('complaints.filters.none')}</p>}
          <div className="border-t border-slate-200 pt-3 md:col-span-2"><button type="button" onClick={onClose} className={`${CANCEL_BUTTON} w-full tabular-nums sm:w-auto`}>{t('complaints.filters.show', { count })}</button></div>
        </section>
      )}
      {active.length > 0 && (
        <div role="group" aria-label={t('complaints.filters.active')} className="flex flex-wrap items-center gap-2">
          {active.map(({ facet, value, option }) => {
            const label = `${t(`complaints.filters.${facet}`)} : ${optionText(option)}`;
            return (
              <button key={`${facet}:${value}`} type="button" onClick={() => toggle(facet, value)} aria-label={t('complaints.filters.remove', { name: label })} className={`${CHIP} text-blue-800`}>
                <span className="truncate">{label}</span> <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            );
          })}
          <button type="button" onClick={() => onChange(NO_FILTERS)} className={CANCEL_BUTTON}>{t('complaints.filters.clear')}</button>
        </div>
      )}
    </>
  );
}
