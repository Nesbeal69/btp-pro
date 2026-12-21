import { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { activeFilterCount, EXTRA_FACETS, removeFilterValue, toggleFilterValue } from './claimFilters';

const HOUSING_LIMIT = 12;
const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Barre de filtres par facettes : bâtiments, logements (en cascade), autres critères repliables,
// filtres actifs supprimables un par un et réinitialisation.
export default function ClaimFiltersBar({ facets, filters, onChange, t }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [housingQuery, setHousingQuery] = useState('');
  const [showAllHousings, setShowAllHousings] = useState(false);
  const tt = (key, values) => t(`complaints.filters.${key}`, values);
  const tl = (key, values) => t(`complaints.table.${key}`, values);

  const active = activeFilterCount(filters);
  const extraActive = EXTRA_FACETS.reduce((total, facet) => total + filters[facet].length, 0);
  const hasOptions = Object.values(facets).some(options => options.length > 0);
  const hasExtra = EXTRA_FACETS.some(facet => facets[facet].length > 0 || filters[facet].length > 0);
  if (!hasOptions && !active) return null;

  const toggle = (facet, value) => onChange(toggleFilterValue(filters, facet, value));
  const remove = (facet, value) => onChange(removeFilterValue(filters, facet, value));
  const severalBuildings = new Set(facets.housings.map(option => option.building)).size > 1;

  const chip = (facet, option, content = option.label, title = undefined) => {
    const on = filters[facet].includes(option.value);
    return (
      <button
        key={option.value}
        type="button"
        aria-pressed={on}
        title={title}
        onClick={() => toggle(facet, option.value)}
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${on ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:ring-slate-300'}`}
      >
        {content}
        <span className={`tabular-nums ${on ? 'text-blue-100' : 'text-slate-400'}`}>{option.count}</span>
      </button>
    );
  };
  const groupLabel = (text, id) => (
    <span id={id} className="w-full shrink-0 text-[11px] sm:w-20 sm:pt-1 font-bold uppercase tracking-wider text-slate-500">{text}</span>
  );

  const query = fold(housingQuery.trim());
  const housings = query
    ? facets.housings.filter(option => fold(`${option.label} ${option.building}`).includes(query))
    : facets.housings;
  const shownHousings = showAllHousings || query ? housings : housings.slice(0, HOUSING_LIMIT);
  const housingTitle = option => [option.building && tl('building', { name: option.building }), tl('apartment', { name: option.label })].filter(Boolean).join(' · ');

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
    <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/60 px-4 py-3" role="region" aria-label={tt('label')}>
      {(facets.buildings.length > 0 || hasExtra) && (
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 sm:flex-nowrap">
          {facets.buildings.length > 0 ? (
            <>
              {groupLabel(tt('buildings'), 'claim-filter-buildings')}
              <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5" role="group" aria-labelledby="claim-filter-buildings">
                {facets.buildings.map(option => chip('buildings', option))}
              </div>
            </>
          ) : <span className="flex-1" />}
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="claim-filter-more"
            onClick={() => setMoreOpen(open => !open)}
            title={tt('moreTitle')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ring-inset transition-colors ${moreOpen || extraActive ? 'bg-blue-50 text-blue-700 ring-blue-200' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'}`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            {tt('more')}
            {extraActive > 0 && <span className="rounded-full bg-blue-600 px-1.5 text-[11px] tabular-nums text-white">{extraActive}</span>}
          </button>
        </div>
      )}

      {facets.housings.length > 0 && (
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 sm:flex-nowrap">
          {groupLabel(tt('housings'), 'claim-filter-housings')}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="group" aria-labelledby="claim-filter-housings">
            <label className="relative inline-flex shrink-0 items-center">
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
            {query && housings.length === 0 && <span className="text-xs text-slate-500">{tt('noHousing')}</span>}
            {!query && housings.length > HOUSING_LIMIT && (
              <button type="button" onClick={() => setShowAllHousings(value => !value)} className="text-xs font-semibold text-blue-700 hover:underline">
                {showAllHousings ? tt('showLess') : tt('showAll', { count: housings.length })}
              </button>
            )}
          </div>
        </div>
      )}

      {moreOpen && (
        <div id="claim-filter-more" className="grid gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2">
          {EXTRA_FACETS.map(facet => (
            <div key={facet} className="min-w-0">
              <p id={`claim-filter-${facet}`} className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{tt(facet)}</p>
              {facets[facet].length === 0
                ? <p className="text-xs text-slate-400">—</p>
                : (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`claim-filter-${facet}`}>
                    {facets[facet].map(option => chip(facet, option, facet === 'floors' ? tl('floor', { floor: option.label }) : option.label))}
                  </div>
                )}
            </div>
          ))}
        </div>
      )}

      {active > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label={tt('active')} role="group">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{tt('active')}</span>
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
          <button type="button" onClick={() => onChange(Object.fromEntries(Object.keys(filters).map(facet => [facet, []])))} className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-red-700 hover:bg-red-50">
            <RotateCcw className="h-3 w-3" aria-hidden="true" />{tt('resetAll')}
          </button>
        </div>
      )}
    </div>
  );
}
