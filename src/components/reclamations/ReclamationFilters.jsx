import { ChevronRight, X } from 'lucide-react';
import { CANCEL_BUTTON, FOCUS } from '../ui/focus';
import FilterMenu from './FilterMenu';
import { FACETS, NO_FILTERS, filterCount, toggleFilter } from './filterModel';

export const PANEL_ID = 'reclamation-filters';
const CHIP = `app-choice inline-flex min-h-11 max-w-full items-center gap-1.5 px-3 text-sm font-semibold tabular-nums text-blue-800 md:min-h-8 md:px-2.5 md:text-[13px] ${FOCUS}`;
export const DEFAULT_STATUS = 'À faire';
const STATUSES = [[DEFAULT_STATUS, 'kpiOpen'], ['Fait', 'resolved'], ['all', 'allStatuses']];

// Le statut n'est pas un critère des archives.
export const activeFilterCount = (filters, status, archived) => filterCount(filters) + (!archived && status !== DEFAULT_STATUS ? 1 : 0);

const optionText = (t, { zone, label, labelKey }) => (labelKey ? t(labelKey) : zone ? `${zone} - ${label}` : label);

// Filtre d'un critère, identique dans le panneau et dans l'en-tête d'une colonne : même choix, même effet.
// `facet` : un critère de FACETS, ou 'status' (en cours, résolues ou toutes).
export function FacetMenu({ t, facet, options, filters, onChange, status, onStatus, variant }) {
  const label = t(`complaints.filters.${facet}`);
  if (facet === 'status') {
    return <FilterMenu t={t} single variant={variant} label={label} active={status !== DEFAULT_STATUS} options={STATUSES.map(([value, key]) => ({ value, text: t(`complaints.${key}`) }))} selected={[status]} onToggle={onStatus} />;
  }
  return (
    <FilterMenu
      t={t} variant={variant} label={label} selected={filters[facet]}
      options={options[facet].map(option => ({ value: option.value, count: option.count, text: optionText(t, option) }))}
      onToggle={value => onChange(toggleFilter(filters, facet, value))}
      onClear={() => onChange(filters[facet].reduce((next, value) => toggleFilter(next, facet, value), filters))}
    />
  );
}

// Panneau repliable des critères, puis les filtres actifs, toujours visibles et retirables un par un.
export default function ReclamationFilters({ t, open, onToggle, archived, options, filters, onChange, status, onStatus }) {
  const shown = FACETS.filter(facet => !(archived && facet === 'rdv'));
  const facets = archived ? shown : [...shown, 'status'];
  const statusActive = !archived && status !== DEFAULT_STATUS;
  const count = activeFilterCount(filters, status, archived);
  const active = FACETS.flatMap(facet => filters[facet].map(value => ({
    key: `${facet}:${value}`,
    label: `${t(`complaints.filters.${facet}`)} : ${optionText(t, options[facet].find(entry => entry.value === value))}`,
    remove: () => onChange(toggleFilter(filters, facet, value)),
  })));
  if (statusActive) active.push({ key: 'status', label: `${t('complaints.filters.status')} : ${t(`complaints.${STATUSES.find(([value]) => value === status)[1]}`)}`, remove: () => onStatus(DEFAULT_STATUS) });
  return (
    <>
      {/* Sur téléphone, le bouton « Filtres » de la page ouvre ce panneau : pas de second bouton ici. */}
      <section className={`app-panel ${open ? '' : 'max-sm:hidden'}`}>
        <button type="button" aria-expanded={open} aria-controls={PANEL_ID} onClick={onToggle} className={`flex min-h-11 w-full items-center gap-2 rounded-2xl max-sm:hidden px-4 text-left text-sm font-bold tabular-nums text-slate-950 ${FOCUS}`}>
          <ChevronRight className={`h-4 w-4 shrink-0 text-slate-600 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} aria-hidden="true" />
          {t('complaints.filters.title')}{count > 0 && ` (${count})`}
        </button>
        <div id={PANEL_ID} hidden={!open} className="px-4 pb-4 pt-1 max-sm:pt-3">
          {open && (
            <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
              {facets.map(facet => (
                <div key={facet} className="min-w-0">
                  <p aria-hidden="true" className="mb-1 text-[13px] text-slate-700">{t(`complaints.filters.${facet}`)}</p>
                  <FacetMenu t={t} facet={facet} options={options} filters={filters} onChange={onChange} status={status} onStatus={onStatus} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      {active.length > 0 && (
        <div role="group" aria-label={t('complaints.filters.active')} className="flex flex-wrap items-center gap-2">
          {active.map(({ key, label, remove }) => (
            <button key={key} type="button" onClick={remove} aria-label={t('complaints.filters.remove', { name: label })} className={CHIP}>
              <span className="truncate">{label}</span> <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          ))}
          <button type="button" onClick={() => { onChange(NO_FILTERS); if (statusActive) onStatus(DEFAULT_STATUS); }} className={CANCEL_BUTTON}>{t('complaints.filters.clear')}</button>
        </div>
      )}
    </>
  );
}
