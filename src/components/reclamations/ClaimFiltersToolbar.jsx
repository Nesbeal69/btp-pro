import { useRef, useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { activeFilterCount, EXTRA_FACETS, emptyClaimFilters, removeFilterValue, toggleFilterValue } from './claimFilters';

const HOUSING_LIMIT = 12;
const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Recherche générale (tableau et agenda), avec bouton d'effacement.
export function ClaimSearchInput({ value, onChange, t, className = '' }) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={t('complaints.searchPlaceholder')}
        aria-label={t('complaints.searchPlaceholder')}
        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label={t('complaints.table.clearSearch')}
          title={t('complaints.table.clearSearch')}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

// Barre d'outils du tableau : recherche générale + bouton Filtres (panneau repliable des facettes),
// puis les filtres actifs, visibles seulement s'il y en a.
export default function ClaimFiltersToolbar({ search, onSearchChange, facets, filters, onChange, resultCount, t }) {
  const [open, setOpen] = useState(false);
  const [housingQuery, setHousingQuery] = useState('');
  const [showAllHousings, setShowAllHousings] = useState(false);
  const buttonRef = useRef(null);
  const tt = (key, values) => t(`complaints.filters.${key}`, values);
  const tl = (key, values) => t(`complaints.table.${key}`, values);

  const active = activeFilterCount(filters);
  const toggle = (facet, value) => onChange(toggleFilterValue(filters, facet, value));
  const remove = (facet, value) => onChange(removeFilterValue(filters, facet, value));
  const reset = () => onChange(emptyClaimFilters());
  const close = () => { setOpen(false); buttonRef.current?.focus(); };
  const severalBuildings = new Set(facets.housings.map(option => option.building)).size > 1;
  const housingTitle = option => [option.building && tl('building', { name: option.building }), tl('apartment', { name: option.label })].filter(Boolean).join(' · ');

  const chip = (facet, option, content = option.label, title = undefined) => {
    const on = filters[facet].includes(option.value);
    return (
      <button
        key={option.value}
        type="button"
        aria-pressed={on}
        title={title}
        onClick={() => toggle(facet, option.value)}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${on ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:ring-slate-300'}`}
      >
        {content}
        <span className={`tabular-nums ${on ? 'text-blue-100' : 'text-slate-400'}`}>{option.count}</span>
      </button>
    );
  };
  const section = (facet, body) => (
    <div key={facet} className="min-w-0">
      <p id={`claim-filter-${facet}`} className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{tt(facet)}</p>
      {body}
    </div>
  );
  const chips = (facet, render = option => chip(facet, option)) => (
    facets[facet].length === 0
      ? <p className="text-xs text-slate-400">—</p>
      : <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`claim-filter-${facet}`}>{facets[facet].map(render)}</div>
  );

  const query = fold(housingQuery.trim());
  const housings = query
    ? facets.housings.filter(option => fold(`${option.label} ${option.building}`).includes(query))
    : facets.housings;
  const shownHousings = showAllHousings || query ? housings : housings.slice(0, HOUSING_LIMIT);

  const activeLabel = (facet, value) => {
    const option = facets[facet].find(entry => entry.value === value);
    const label = option?.label ?? value;
    if (facet === 'buildings') return tl('building', { name: label });
    if (facet === 'housings') return option ? housingTitle(option) : tl('apartment', { name: label });
    if (facet === 'floors') return tl('floor', { floor: label });
    if (facet === 'reporters') return tl('metaReportedBy', { name: label });
    if (facet === 'occupants') return tl('metaOccupant', { name: label });
    return label;
  };

  return (
    <div className="border-b border-slate-200">
      <div className="flex items-center gap-2 px-4 py-3">
        <ClaimSearchInput value={search} onChange={onSearchChange} t={t} className="flex-1" />
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls="claim-filters-panel"
          onClick={() => setOpen(value => !value)}
          className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold ring-1 ring-inset transition-colors ${open || active ? 'bg-blue-50 text-blue-700 ring-blue-200' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'}`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {tt('more')}
          {active > 0 && <span className="min-w-[1.25rem] rounded-full bg-blue-600 px-1.5 text-center text-[11px] font-bold tabular-nums text-white">{active}</span>}
        </button>
      </div>

      {open && (
        <div
          id="claim-filters-panel"
          role="region"
          aria-label={tt('label')}
          onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}
          className="space-y-4 border-t border-slate-200 bg-slate-50/70 px-4 py-4"
        >
          {section('buildings', chips('buildings'))}
          {section('housings', (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-labelledby="claim-filter-housings">
              <label className="relative inline-flex items-center">
                <span className="sr-only">{tt('housingSearch')}</span>
                <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={housingQuery}
                  onChange={event => setHousingQuery(event.target.value)}
                  placeholder={tt('housingSearch')}
                  className="h-7 w-44 rounded-lg border border-slate-200 bg-white pl-7 pr-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>
              {shownHousings.map(option => chip(
                'housings',
                option,
                severalBuildings && option.building
                  ? <span><span className={filters.housings.includes(option.value) ? 'text-blue-100' : 'text-slate-400'}>{option.building} · </span>{option.label}</span>
                  : option.label,
                housingTitle(option),
              ))}
              {(query ? housings.length === 0 : facets.housings.length === 0) && <span className="text-xs text-slate-500">{tt('noHousing')}</span>}
              {!query && housings.length > HOUSING_LIMIT && (
                <button type="button" onClick={() => setShowAllHousings(value => !value)} className="text-xs font-semibold text-blue-700 hover:underline">
                  {showAllHousings ? tt('showLess') : tt('showAll', { count: housings.length })}
                </button>
              )}
            </div>
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            {EXTRA_FACETS.map(facet => section(facet, chips(facet, option => chip(facet, option, facet === 'floors' ? tl('floor', { floor: option.label }) : option.label))))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={reset}
              disabled={!active}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />{tt('reset')}
            </button>
            <button type="button" onClick={close} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
              {tt('showResults', { count: resultCount })}
            </button>
          </div>
        </div>
      )}

      {active > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-4 py-2.5" role="group" aria-label={tt('active')}>
          {Object.entries(filters).flatMap(([facet, values]) => values.map(value => {
            const label = activeLabel(facet, value);
            return (
              <span key={`${facet}:${value}`} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 py-0.5 pl-2 pr-1 text-xs font-semibold text-blue-800 ring-1 ring-inset ring-blue-200">
                {label}
                <button type="button" onClick={() => remove(facet, value)} className="rounded p-0.5 text-blue-500 hover:bg-blue-100 hover:text-blue-800" aria-label={tt('remove', { label })} title={tt('remove', { label })}>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            );
          }))}
          <button type="button" onClick={reset} className="ml-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-red-700 hover:bg-red-50">
            {tt('clearAll')}
          </button>
        </div>
      )}
    </div>
  );
}
