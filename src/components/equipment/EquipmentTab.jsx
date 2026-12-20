import { useId, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowRightLeft, Camera, CheckCircle2, ChevronDown, History, ImagePlus, Pencil, Plus, Search, SlidersHorizontal, Undo2,
  UserCheck, Users, Warehouse, Wrench, X,
} from 'lucide-react';
import {
  EMPTY_FILTERS, HOLDER_KINDS, assignmentTargets, buildDirectory, canAssignTool, canCreateTool, canEditTool, canLendTool, lendWithoutTarget,
  canReportTool, canReturnLoan, countUnits, loanOverdue, describeTool, duplicateSerials, filterOptions, groupKey, groupUnits, hasActiveFilters,
  matchesFilters, modelPhotosByKey,
} from './equipmentModel';
import { formatEventDate, holderLabel, holderTeamLabel } from './equipmentDisplay';
import {
  AssignSheet, BulkEditSheet, ConditionBadge, ConditionSheet, ConfirmSheet, LendSheet, ModelPhotoSheet, ToolFormSheet, UnitSheet,
} from './EquipmentSheets';

const sameProjectName = code => code;

function formatDueDate(dueAt, locale) {
  return new Date(`${dueAt}T00:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

// Prêt en cours : « Prêté à B » sur le chantier d'origine, « Prêté par A » sur le chantier emprunteur.
export function LoanBadge({ t, locale, loan, direction = 'out', projectName = sameProjectName }) {
  const overdue = loanOverdue(loan);
  const label = direction === 'in'
    ? t('tools.loan.badgeIn', { project: projectName(loan.fromProjectCode) })
    : t('tools.loan.badgeOut', { project: projectName(loan.toProjectCode) });
  return (
    <span
      data-loan={direction}
      className={`inline-flex max-w-full shrink-0 items-center gap-1 truncate rounded-full border px-2 py-0.5 text-[11px] font-bold ${overdue ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}
    >
      <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="truncate">
        {label}
        {loan.dueAt ? ` · ${t('tools.loan.due', { date: formatDueDate(loan.dueAt, locale) })}` : ''}
        {overdue ? ` · ${t('tools.loan.overdue')}` : ''}
      </span>
    </span>
  );
}

function LoanActionButtons({ t, unit, permissions, onAction }) {
  return (
    <>
      {permissions.lendNoTarget && (
        <button type="button" disabled data-lend-disabled title={t('tools.loan.noTarget')} aria-label={`${t('tools.loan.lend')} : ${t('tools.loan.noTarget')}`} className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-400">
          <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.loan.lend')}
        </button>
      )}
      {permissions.lend && (
        <button type="button" onClick={() => onAction('lend', unit)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-amber-300 hover:text-amber-700">
          <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.loan.lend')}
        </button>
      )}
      {permissions.loanReturn && (
        <button type="button" onClick={() => onAction('loanReturn', unit)} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100">
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.loan.returnLoan')}
        </button>
      )}
    </>
  );
}

const selectClass = 'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100';

function Kpi({ label, value, Icon, tone, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex min-w-0 items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-sm transition hover:border-indigo-300 md:p-4 ${active ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200'}`}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0">
        <span className="block text-2xl font-black leading-none text-slate-900">{value}</span>
        <span className="mt-1 block truncate text-xs font-semibold text-slate-500">{label}</span>
      </span>
    </button>
  );
}

function Counter({ label, value, tone }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>
      <span className="tabular-nums">{value}</span> {label}
    </span>
  );
}

function HolderLine({ t, holder }) {
  const Icon = holder.kind === HOLDER_KINDS.DEPOT ? Warehouse : holder.kind === HOLDER_KINDS.TEAM ? Users : UserCheck;
  const team = holderTeamLabel(t, holder);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm">
      <Icon className={`h-4 w-4 shrink-0 ${holder.kind === HOLDER_KINDS.DEPOT ? 'text-slate-400' : 'text-indigo-500'}`} aria-hidden="true" />
      <span className="truncate font-semibold text-slate-800">{holderLabel(t, holder)}</span>
      {team && <span className="hidden truncate text-xs text-slate-500 sm:inline">· {team}</span>}
    </span>
  );
}

export function UnitRow({ t, locale, unit, selectable, selected, onToggle, permissions, onAction, projectName }) {
  const last = unit.lastEvent;
  return (
    <li className={`flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 md:px-4 ${selected ? 'bg-indigo-50/70' : ''}`}>
      <div className="flex min-w-0 items-center gap-3 sm:w-56 sm:shrink-0">
        {selectable ? (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggle(unit.id)}
            aria-label={t('tools.unit.select', { serial: unit.serial || t('tools.unit.noSerial') })}
            className="h-4 w-4 shrink-0 accent-indigo-600"
          />
        ) : <span className="hidden w-4 sm:block" aria-hidden="true" />}
        <button
          type="button"
          onClick={() => onAction('details', unit)}
          className="min-w-0 truncate rounded-lg bg-slate-900 px-2 py-1 font-mono text-xs font-bold text-white hover:bg-indigo-600"
          title={t('tools.actions.details')}
        >
          {unit.serial || t('tools.unit.noSerial')}
        </button>
        {unit.duplicateSerial && <span className="shrink-0 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">{t('tools.unit.duplicateSerial')}</span>}
        <span className="ml-auto sm:hidden"><ConditionBadge t={t} condition={unit.condition} /></span>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="min-w-0 flex-1">
          <HolderLine t={t} holder={unit.holder} />
          {unit.loan && <div className="mt-1"><LoanBadge t={t} locale={locale} loan={unit.loan} projectName={projectName} /></div>}
        </div>
        <span className="hidden sm:block"><ConditionBadge t={t} condition={unit.condition} /></span>
        <span className="hidden w-28 shrink-0 truncate text-right text-xs text-slate-400 lg:block" title={last?.author || ''}>
          {last ? formatEventDate(last.time, locale) : '—'}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
        {permissions.assign && (
          <button type="button" onClick={() => onAction('assign', unit)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700">
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.actions.assign')}
          </button>
        )}
        {permissions.assign && unit.holder.kind === HOLDER_KINDS.DEPOT && (
          <span className="hidden items-center gap-1 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-bold sm:invisible sm:inline-flex" aria-hidden="true">
            <Undo2 className="h-3.5 w-3.5" /> {t('tools.actions.returnShort')}
          </span>
        )}
        {permissions.assign && unit.holder.kind !== HOLDER_KINDS.DEPOT && (
          <button type="button" onClick={() => onAction('return', unit)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700">
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.actions.returnShort')}
          </button>
        )}
        <LoanActionButtons t={t} unit={unit} permissions={permissions} onAction={onAction} />
        {permissions.report && (
          <button type="button" onClick={() => onAction('report', unit)} className="inline-flex items-center justify-center gap-1 rounded-lg sm:min-w-[6.75rem] border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-amber-300 hover:text-amber-700">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {unit.problem ? t('tools.actions.updateConditionShort') : t('tools.actions.report')}
          </button>
        )}
        {unit.tool.imageURL && (
          <button
            type="button"
            onClick={() => onAction('photo', unit)}
            className="inline-flex items-center rounded-lg px-2 py-1.5 text-indigo-700 hover:bg-indigo-50"
            aria-label={t('tools.unitPhoto.aria', { serial: unit.serial || t('tools.unit.noSerial') })}
            title={t('tools.unitPhoto.show')}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {!unit.tool.imageURL && (
          <span className="hidden px-2 py-1.5 sm:invisible sm:inline-flex" aria-hidden="true"><Camera className="h-3.5 w-3.5" /></span>
        )}
        <button
          type="button"
          onClick={() => onAction('details', unit)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
          aria-label={t('tools.actions.historyAria', { serial: unit.serial || t('tools.unit.noSerial') })}
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" /> {(unit.tool.notes || []).length}
        </button>
      </div>
    </li>
  );
}

export default function EquipmentTab({
  t, locale, tools, models = [], members, assignees, teams, context, actions, projectField = null, loanedIn = [],
}) {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set());
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [selection, setSelection] = useState(() => new Set());
  const [sheet, setSheet] = useState(null);
  const searchId = useId();

  const directory = useMemo(() => buildDirectory({ members, teams }), [members, teams]);
  const allUnits = useMemo(() => {
    const duplicates = duplicateSerials(tools.filter(tool => !tool.archivedAt));
    return tools.map(tool => describeTool(tool, directory, duplicates));
  }, [tools, directory]);
  // Outils d'un autre chantier prêtés à celui-ci : affichés à part, hors KPI et filtres.
  const loanedUnits = useMemo(() => loanedIn.map(tool => describeTool(tool, directory)), [loanedIn, directory]);
  const unitsById = useMemo(
    () => new Map([...allUnits, ...loanedUnits].map(unit => [unit.id, unit])),
    [allUnits, loanedUnits]
  );
  const projectName = context.projectName || sameProjectName;
  const activeUnits = useMemo(() => allUnits.filter(unit => !unit.archived), [allUnits]);
  const kpis = useMemo(() => countUnits(activeUnits), [activeUnits]);
  const options = useMemo(() => filterOptions(activeUnits), [activeUnits]);
  const archivedCount = allUnits.length - activeUnits.length;
  const filtering = hasActiveFilters(filters);
  const visibleUnits = useMemo(
    () => allUnits.filter(unit => matchesFilters(unit, filters, { currentUid: context.uid })),
    [allUnits, filters, context.uid]
  );
  const modelPhotos = useMemo(() => modelPhotosByKey(models), [models]);
  const groups = useMemo(() => groupUnits(visibleUnits, modelPhotos), [visibleUnits, modelPhotos]);
  const allGroupsByKey = useMemo(
    () => new Map(groupUnits(activeUnits, modelPhotos).map(group => [group.key, group])),
    [activeUnits, modelPhotos]
  );
  const targets = useMemo(() => assignmentTargets({ members: assignees, teams }, context), [assignees, teams, context]);
  const createTargets = useMemo(() => (
    context.isAdmin ? targets : { ...targets, depot: false }
  ), [context.isAdmin, targets]);
  const permissionsFor = unit => ({
    assign: canAssignTool(unit, context),
    report: canReportTool(unit, context),
    edit: canEditTool(unit, context),
    note: canAssignTool(unit, context) || canEditTool(unit, context),
    lend: canLendTool(unit, context),
    lendNoTarget: lendWithoutTarget(unit, context),
    loanReturn: canReturnLoan(unit, context),
  });
  const selectionEnabled = activeUnits.some(unit => canAssignTool(unit, context));
  const selectedUnits = [...selection].map(id => unitsById.get(id)).filter(unit => unit && canAssignTool(unit, context));
  const isWorkerView = !context.canManageAll && !context.isTeamLead;

  const setFilter = patch => setFilters(previous => ({ ...previous, ...patch }));
  const clearFilters = () => { setFilters(EMPTY_FILTERS); setCollapsed(new Set()); };
  const isOpen = key => (filtering ? !collapsed.has(key) : expanded.has(key));
  const toggleGroup = key => {
    const [state, setState] = filtering ? [collapsed, setCollapsed] : [expanded, setExpanded];
    const next = new Set(state);
    if (next.has(key)) next.delete(key); else next.add(key);
    setState(next);
  };
  const toggleUnit = id => setSelection(previous => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleGroupSelection = group => {
    const ids = group.units.filter(unit => canAssignTool(unit, context)).map(unit => unit.id);
    setSelection(previous => {
      const next = new Set(previous);
      const all = ids.every(id => next.has(id));
      ids.forEach(id => (all ? next.delete(id) : next.add(id)));
      return next;
    });
  };
  const clearSelection = () => setSelection(new Set());

  const openAction = (type, unit) => {
    if (type === 'return') {
      setSheet({ type: 'confirmReturn', unitIds: [unit.id] });
      return;
    }
    if (type === 'photo') {
      setSheet({ type: 'details', unitIds: [unit.id], showPhoto: true });
      return;
    }
    setSheet({ type, unitIds: unit ? [unit.id] : [] });
  };
  const sheetGroup = sheet?.type === 'modelPhoto' ? allGroupsByKey.get(sheet.groupKey) : null;
  const closeSheet = () => setSheet(null);
  const sheetUnits = (sheet?.unitIds || []).map(id => unitsById.get(id)).filter(Boolean);
  const sheetUnit = sheetUnits[0] || null;

  const assignUnits = async (units, target, note) => {
    const ok = await actions.assign(units, target, note);
    if (ok) setSelection(previous => {
      const next = new Set(previous);
      units.forEach(unit => next.delete(unit.id));
      return next;
    });
    return ok;
  };

  const kpiTiles = [
    { key: 'all', label: t('tools.kpi.total'), value: kpis.total, Icon: Wrench, tone: 'bg-indigo-50 text-indigo-700' },
    { key: 'assigned', label: t('tools.kpi.assigned'), value: kpis.assigned, Icon: UserCheck, tone: 'bg-blue-50 text-blue-700' },
    { key: 'free', label: t('tools.kpi.free'), value: kpis.free, Icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
    { key: 'problems', label: t('tools.kpi.problems'), value: kpis.problems, Icon: AlertTriangle, tone: 'bg-red-50 text-red-700' },
  ];

  const advancedCount = ['holder', 'brand', 'category'].filter(key => filters[key] !== 'all').length + (filters.archived ? 1 : 0);

  return (
    <div className="space-y-4 pb-24 md:space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm"><Wrench className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-black text-slate-900 md:text-xl">{t('tools.title')}</h2>
            <p className="text-xs text-slate-500 md:text-sm">{isWorkerView ? t('tools.roleHint.worker') : context.isTeamLead && !context.canManageAll ? t('tools.roleHint.lead') : t('tools.description')}</p>
          </div>
        </div>
        {canCreateTool(context) && (
          <button
            type="button"
            onClick={() => setSheet({ type: 'create', unitIds: [] })}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> {t('tools.addTool')}
          </button>
        )}
      </header>

      <section aria-label={t('tools.kpi.label')} className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:gap-3">
        {kpiTiles.map(tile => (
          <Kpi
            key={tile.key}
            {...tile}
            active={!filters.archived && filters.status === tile.key && (tile.key !== 'all' || !filtering)}
            onClick={() => setFilter({ status: tile.key, archived: false })}
          />
        ))}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:p-4" aria-label={t('tools.filters.label')}>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <label htmlFor={searchId} className="sr-only">{t('tools.searchPlaceholder')}</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              id={searchId}
              type="search"
              value={filters.search}
              onChange={event => setFilter({ search: event.target.value })}
              placeholder={t('tools.searchPlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen(open => !open)}
            aria-expanded={filtersOpen}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-bold md:hidden ${advancedCount ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-700'}`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {t('tools.filters.open')}{advancedCount ? ` (${advancedCount})` : ''}
          </button>
        </div>
        <div className={`${filtersOpen ? 'grid' : 'hidden'} grid-cols-1 gap-2 md:grid md:grid-cols-3`}>
          <select aria-label={t('tools.filters.holder')} value={filters.holder} onChange={event => setFilter({ holder: event.target.value })} className={selectClass}>
            <option value="all">{t('tools.filters.allHolders')}</option>
            <option value="depot">{t('tools.holder.depot')}</option>
            {['member', 'other'].some(kind => options.holders.some(option => option.kind === kind)) && (
              <optgroup label={t('tools.filters.people')}>
                {options.holders.filter(option => option.kind !== HOLDER_KINDS.TEAM).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </optgroup>
            )}
            {options.holders.some(option => option.kind === HOLDER_KINDS.TEAM) && (
              <optgroup label={t('tools.filters.teams')}>
                {options.holders.filter(option => option.kind === HOLDER_KINDS.TEAM).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </optgroup>
            )}
          </select>
          <select aria-label={t('tools.filters.brand')} value={filters.brand} onChange={event => setFilter({ brand: event.target.value })} className={selectClass}>
            <option value="all">{t('tools.filters.allBrands')}</option>
            {options.brands.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <select aria-label={t('tools.filters.category')} value={filters.category} onChange={event => setFilter({ category: event.target.value })} className={selectClass}>
            <option value="all">{t('tools.filters.allCategories')}</option>
            {options.categories.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1">
          {['all', 'assigned', 'free', 'problems', 'broken', 'repair', 'missing'].map(value => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter({ status: value })}
              aria-pressed={filters.status === value}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition ${filters.status === value ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'}`}
            >
              {['all', 'assigned', 'free', 'problems'].includes(value) ? t(`tools.statusFilter.${value}`) : t(`tools.condition.${value}`)}
            </button>
          ))}
          {context.uid && (
            <button
              type="button"
              onClick={() => setFilter({ mine: !filters.mine })}
              aria-pressed={filters.mine}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${filters.mine ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'}`}
            >
              {t('tools.filters.mine')}
            </button>
          )}
          {context.isAdmin && archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setFilter({ archived: !filters.archived })}
              aria-pressed={filters.archived}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${filters.archived ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
            >
              {t('tools.filters.archived', { count: archivedCount })}
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>{t('tools.results', { count: visibleUnits.length, groups: groups.length })}</span>
          {filtering && (
            <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline">
              <X className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.filters.clear')}
            </button>
          )}
        </div>
      </section>

      <div className="space-y-3">
        {groups.map(group => {
          const open = isOpen(group.key);
          const assignable = group.units.filter(unit => canAssignTool(unit, context));
          const allSelected = assignable.length > 0 && assignable.every(unit => selection.has(unit.id));
          const panelId = `tool-group-${group.key.replace(/[^a-z0-9]/gi, '-')}`;
          return (
            <article key={group.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                aria-expanded={open}
                aria-controls={panelId}
                className="flex w-full items-center gap-3 p-3 text-left transition hover:bg-slate-50 md:p-4"
              >
                {group.imageURL ? (
                  <img src={group.imageURL} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover" />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-500"><Wrench className="h-5 w-5" aria-hidden="true" /></span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600">{group.brand || t('tools.group.noBrand')}</span>
                    {group.category && <span className="text-[11px] font-semibold text-slate-400">{group.category}</span>}
                  </span>
                  <span className="line-clamp-2 break-words text-base font-black leading-tight text-slate-900 sm:line-clamp-1">{group.name || t('tools.group.noName')}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <Counter label={t('tools.counts.total')} value={group.counts.total} tone="bg-slate-100 text-slate-700" />
                    <Counter label={t('tools.counts.assigned')} value={group.counts.assigned} tone="bg-blue-50 text-blue-800" />
                    <Counter label={t('tools.counts.free')} value={group.counts.free} tone="bg-emerald-50 text-emerald-800" />
                    <Counter label={t('tools.counts.problems')} value={group.counts.problems} tone={group.counts.problems ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-400'} />
                    {group.units.some(unit => unit.loan) && (
                      <Counter label={t('tools.loan.counter')} value={group.units.filter(unit => unit.loan).length} tone="bg-amber-50 text-amber-800" />
                    )}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-slate-500">
                  <span className="hidden sm:inline">{open ? t('tools.group.collapse') : t('tools.group.expand')}</span>
                  <ChevronDown className={`h-5 w-5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </span>
              </button>
              {open && (
                <div id={panelId} className="border-t border-slate-100">
                  {(assignable.length > 1 || context.isAdmin) && (
                    <div className="flex flex-wrap items-center gap-2 bg-slate-50 px-3 py-2 text-xs md:px-4">
                      {assignable.length > 1 && (
                        <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-slate-600">
                          <input type="checkbox" checked={allSelected} onChange={() => toggleGroupSelection(group)} className="h-4 w-4 accent-indigo-600" />
                          {t('tools.group.selectAll', { count: assignable.length })}
                        </label>
                      )}
                      {context.isAdmin && (
                        <button
                          type="button"
                          onClick={() => setSheet({ type: 'modelPhoto', unitIds: [], groupKey: group.key })}
                          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                        >
                          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.modelPhoto.button')}
                        </button>
                      )}
                    </div>
                  )}
                  <ul className="divide-y divide-slate-100">
                    {group.units.map(unit => (
                      <UnitRow
                        key={unit.id}
                        t={t}
                        locale={locale}
                        unit={unit}
                        selectable={selectionEnabled && canAssignTool(unit, context)}
                        selected={selection.has(unit.id)}
                        onToggle={toggleUnit}
                        permissions={permissionsFor(unit)}
                        onAction={openAction}
                        projectName={projectName}
                      />
                    ))}
                  </ul>
                </div>
              )}
            </article>
          );
        })}

        {groups.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
            <Wrench className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-bold text-slate-800">
              {filtering ? t('tools.empty.title') : isWorkerView ? t('tools.empty.noneWorker') : t('tools.empty.none')}
            </p>
            {filtering && <p className="mt-1 text-xs text-slate-500">{t('tools.empty.body')}</p>}
          </div>
        )}
      </div>

      {loanedUnits.length > 0 && (
        <section aria-labelledby="tools-loaned-in" className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
          <h3 id="tools-loaned-in" className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/60 px-3 py-2 text-sm font-black text-amber-900 md:px-4">
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" /> {t('tools.loan.section', { count: loanedUnits.length })}
          </h3>
          <ul className="divide-y divide-slate-100">
            {loanedUnits.map(unit => (
              <li key={unit.id} data-loaned-in={unit.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 md:px-4">
                <span className="flex min-w-0 items-center gap-2 sm:w-56 sm:shrink-0">
                  <span className="truncate rounded-lg bg-slate-900 px-2 py-1 font-mono text-xs font-bold text-white">{unit.serial || t('tools.unit.noSerial')}</span>
                  <span className="truncate text-sm font-semibold text-slate-800">{`${unit.brand} ${unit.name}`.trim()}</span>
                </span>
                <span className="min-w-0 flex-1">{unit.loan && <LoanBadge t={t} locale={locale} loan={unit.loan} direction="in" projectName={projectName} />}</span>
                <span className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
                  <ConditionBadge t={t} condition={unit.condition} />
                  <LoanActionButtons t={t} unit={unit} permissions={{ lend: false, loanReturn: canReturnLoan(unit, context) }} onAction={openAction} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selectedUnits.length > 0 && (
        <div className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-2xl bg-slate-900 p-2.5 pl-4 text-white shadow-2xl md:bottom-6" role="region" aria-label={t('tools.selection.label')}>
          <span className="mr-auto text-sm font-bold">{t('tools.selection.count', { count: selectedUnits.length })}</span>
          <button type="button" onClick={() => setSheet({ type: 'assign', unitIds: selectedUnits.map(unit => unit.id) })} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-bold hover:bg-indigo-400">
            <UserCheck className="h-4 w-4" aria-hidden="true" /> {t('tools.selection.assign')}
          </button>
          <button
            type="button"
            onClick={() => setSheet({ type: 'confirmReturn', unitIds: selectedUnits.map(unit => unit.id) })}
            disabled={selectedUnits.every(unit => unit.holder.kind === HOLDER_KINDS.DEPOT)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" /> {t('tools.selection.return')}
          </button>
          {context.isAdmin && (
            <button type="button" onClick={() => setSheet({ type: 'bulkEdit', unitIds: selectedUnits.map(unit => unit.id) })} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">
              <Pencil className="h-4 w-4" aria-hidden="true" /> {t('tools.selection.edit')}
            </button>
          )}
          <button type="button" onClick={clearSelection} className="rounded-xl p-2 hover:bg-white/10" aria-label={t('tools.selection.clear')}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {sheet?.type === 'details' && sheetUnit && (
        <UnitSheet
          key={`${sheetUnit.id}-${sheet.showPhoto ? 'photo' : 'details'}`}
          t={t}
          locale={locale}
          unit={sheetUnit}
          modelPhoto={modelPhotos.get(groupKey(sheetUnit)) || ''}
          initialShowPhoto={Boolean(sheet.showPhoto)}
          permissions={permissionsFor(sheetUnit)}
          onClose={closeSheet}
          onAction={openAction}
          onAddNote={actions.addNote}
        />
      )}
      {sheet?.type === 'assign' && sheetUnits.length > 0 && (
        <AssignSheet t={t} units={sheetUnits} targets={targets} teams={teams} onClose={closeSheet} onConfirm={assignUnits} />
      )}
      {sheet?.type === 'confirmReturn' && sheetUnits.length > 0 && (
        <ConfirmSheet
          t={t}
          tone="primary"
          title={sheetUnits.length === 1 ? t('tools.returnConfirm.title') : t('tools.returnConfirm.titleMany', { count: sheetUnits.length })}
          body={sheetUnits.length === 1
            ? t('tools.returnConfirm.body', { serial: sheetUnit.serial || t('tools.unit.noSerial'), holder: holderLabel(t, sheetUnit.holder) })
            : t('tools.returnConfirm.bodyMany', { serials: sheetUnits.map(unit => unit.serial || t('tools.unit.noSerial')).join(', ') })}
          confirmLabel={t('tools.actions.return')}
          onClose={closeSheet}
          onConfirm={() => assignUnits(sheetUnits, { kind: HOLDER_KINDS.DEPOT }, '')}
        />
      )}
      {sheet?.type === 'lend' && sheetUnit && (
        <LendSheet t={t} unit={sheetUnit} targets={context.lendTargets || []} onClose={closeSheet} onConfirm={actions.lend} />
      )}
      {sheet?.type === 'loanReturn' && sheetUnit?.loan && (
        <ConfirmSheet
          t={t}
          tone="primary"
          title={t('tools.loan.returnConfirm.title')}
          body={t('tools.loan.returnConfirm.body', {
            serial: sheetUnit.serial || t('tools.unit.noSerial'),
            from: projectName(sheetUnit.loan.toProjectCode),
            to: projectName(sheetUnit.loan.fromProjectCode),
          })}
          confirmLabel={t('tools.loan.returnLoan')}
          onClose={closeSheet}
          onConfirm={() => actions.returnLoan(sheetUnit)}
        />
      )}
      {sheet?.type === 'bulkEdit' && context.isAdmin && sheetUnits.length > 0 && (
        <BulkEditSheet
          t={t}
          units={sheetUnits}
          brands={options.brands}
          categories={options.categories}
          onClose={closeSheet}
          onError={actions.notifyError}
          onConfirm={actions.bulkEdit}
        />
      )}
      {sheet?.type === 'modelPhoto' && context.isAdmin && sheetGroup && (
        <ModelPhotoSheet t={t} group={sheetGroup} onClose={closeSheet} onError={actions.notifyError} onConfirm={actions.setModelPhoto} />
      )}
      {sheet?.type === 'report' && sheetUnit && (
        <ConditionSheet t={t} unit={sheetUnit} onClose={closeSheet} onConfirm={actions.setCondition} />
      )}
      {(sheet?.type === 'create' || (sheet?.type === 'edit' && sheetUnit)) && (
        <ToolFormSheet
          t={t}
          mode={sheet.type}
          unit={sheet.type === 'edit' ? sheetUnit : null}
          tools={tools.filter(tool => !tool.archivedAt)}
          brands={options.brands}
          categories={options.categories}
          targets={createTargets}
          defaultTargetKey={context.isTeamLead && !context.isAdmin && context.teamId ? `team:${context.teamId}` : 'depot'}
          projectField={projectField}
          onClose={closeSheet}
          onError={actions.notifyError}
          onSubmit={draft => (sheet.type === 'edit' ? actions.edit(sheetUnit, draft) : actions.create(draft))}
        />
      )}
      {sheet?.type === 'archive' && sheetUnit && (
        <ConfirmSheet
          t={t}
          title={t('tools.archiveConfirm.title')}
          body={t('tools.archiveConfirm.body', { name: `${sheetUnit.brand} ${sheetUnit.name}`.trim(), serial: sheetUnit.serial || t('tools.unit.noSerial') })}
          confirmLabel={t('tools.actions.archive')}
          onClose={closeSheet}
          onConfirm={() => actions.archive(sheetUnit)}
        />
      )}
      {sheet?.type === 'restore' && sheetUnit && (
        <ConfirmSheet
          t={t}
          tone="primary"
          title={t('tools.restoreConfirm.title')}
          body={t('tools.restoreConfirm.body', { serial: sheetUnit.serial || t('tools.unit.noSerial') })}
          confirmLabel={t('tools.actions.restore')}
          onClose={closeSheet}
          onConfirm={() => actions.restore(sheetUnit)}
        />
      )}
    </div>
  );
}
