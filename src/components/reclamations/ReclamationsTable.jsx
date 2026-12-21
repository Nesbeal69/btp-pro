import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Check, CheckCircle2, ChevronRight, Clock, Edit3, History, Layers, MousePointerClick, Phone, RotateCcw } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { normalizeFieldText, splitFieldNote } from '../../utils/fieldText';
import { buildRows, countByUrgency, filterByUrgency, housingHistory, isDone, ticketEvents, URGENCIES, urgencyOf } from './reclamationsModel';

const URGENCY_KEYS = { Critique: 'urgencyCritical', Urgent: 'urgencyUrgent', Normal: 'urgencyNormal' };
// Une seule couleur d'alerte : le rouge, réservé à l'urgence Critique.
const URGENCY_DOT = {
  Critique: 'bg-red-600',
  Urgent: 'bg-slate-700',
  Normal: 'border border-slate-400 bg-white',
};
const URGENCY_TEXT = { Critique: 'text-red-700', Urgent: 'text-slate-800', Normal: 'text-slate-500' };
const CRITICAL_EDGE = 'shadow-[inset_3px_0_0_0_rgb(220_38_38)]';
const TIMELINE_LIMIT = 3;

const formatDate = (value, locale) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

// Vue partagée : tableau à gauche, panneau de détails à droite (dans le flux) ;
// sur mobile, le même panneau s'ouvre par le bas au toucher d'une carte.
export default function ReclamationsTable({
  groups, view, t, dateLocale, today, teamLabels, canUpdateStatus, canEdit, isAdmin,
  onUpdate, onEdit, onHistory, onHousingHistory, onArchive, onRestore,
  initialMobileKey = null, initialPanel = 'ticket',
}) {
  const [urgency, setUrgency] = useState('all');
  const [selectedKey, setSelectedKey] = useState(initialMobileKey);
  const [mobileOpen, setMobileOpen] = useState(Boolean(initialMobileKey));
  const [panel, setPanel] = useState(initialPanel);
  const archives = view === 'archives';
  const tt = (key, values) => t(`complaints.table.${key}`, values);

  const rows = useMemo(() => buildRows(groups, view), [groups, view]);
  const counts = useMemo(() => countByUrgency(rows), [rows]);
  const visibleRows = useMemo(() => filterByUrgency(rows, urgency), [rows, urgency]);
  // Par défaut (ou si la sélection sort des filtres), la première réclamation de la liste.
  const selected = visibleRows.find(row => row.key === selectedKey) || visibleRows[0] || null;
  const selectedHousing = selected?.housingKey;
  const history = useMemo(() => (selectedHousing ? housingHistory(groups, selectedHousing) : null), [groups, selectedHousing]);
  const rowOfItem = useMemo(() => new Map(visibleRows.map(row => [row.item, row])), [visibleRows]);

  // Indicateurs discrets : point + libellé, sans pastille colorée.
  const urgencyIndicator = item => {
    const value = urgencyOf(item);
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${URGENCY_TEXT[value]}`}>
        <span className={`h-2 w-2 shrink-0 rounded-full ${URGENCY_DOT[value]}`} aria-hidden="true" />
        {tt(URGENCY_KEYS[value])}
      </span>
    );
  };
  const statusText = item => {
    if (archives) return <span className="whitespace-nowrap text-xs text-slate-500">{tt('statusArchived')}</span>;
    if (isDone(item)) {
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-600">
          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />{tt('statusDone')}
        </span>
      );
    }
    return <span className="whitespace-nowrap text-xs text-slate-600">{tt('statusOpen')}</span>;
  };
  const tradeText = item => teamLabels(item).join(', ');
  const buildingLabel = group => (group.building ? tt('building', { name: group.building }) : tt('noBuilding'));
  const apartmentLabel = group => tt('apartment', { name: group.apartment || '—' });
  const floorLabel = group => (group.floor ? tt('floor', { floor: group.floor }) : '');
  // Autres tickets (actifs ou résolus) du même logement : simple compteur neutre.
  const others = row => {
    const count = row.othersActive + row.othersResolved;
    if (count <= 0) return null;
    const label = tt('othersTitle', { active: row.othersActive, resolved: row.othersResolved });
    return (
      <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium tabular-nums text-slate-500" title={label} aria-label={label}>
        <Layers className="h-3 w-3" aria-hidden="true" />{tt('others', { count })}
      </span>
    );
  };
  const appointmentLine = item => {
    if (archives || isDone(item) || !item.hasRdv || !item.rdvDate) return null;
    const overdue = item.rdvDate < today;
    const date = item.rdvDate === today
      ? t('common.today')
      : new Date(`${item.rdvDate}T00:00:00`).toLocaleDateString(dateLocale, { weekday: 'short', day: '2-digit', month: 'short' });
    return {
      overdue,
      text: `${overdue ? `${t('complaints.overdue')} : ` : ''}${date}${item.rdvTime ? ` · ${item.rdvTime}` : ''}`,
    };
  };

  const choose = key => { setSelectedKey(key); setPanel('ticket'); };
  const openMobile = key => () => { choose(key); setMobileOpen(true); };
  // Boutons d'action : ne déclenchent pas la sélection de la ligne ; sur mobile, ferment le panneau.
  const call = (action, payload) => event => {
    event.stopPropagation();
    setMobileOpen(false);
    action(payload);
  };

  const sectionTitle = text => <h4 className="text-xs font-semibold text-slate-500">{text}</h4>;

  // Bloc « Accès & disponibilités » : rendez-vous, créneaux et consignes de contact, une ligne chacun.
  const accessBlock = (note, appointment) => {
    const lines = [
      ...(appointment ? [{ key: 'rdv', icon: Clock, label: tt('appointmentLabel'), items: [appointment.text], alert: appointment.overdue }] : []),
      ...(note.availability.length ? [{ key: 'availability', icon: Clock, label: tt('availabilityLabel'), items: note.availability }] : []),
      ...(note.contact.length ? [{ key: 'contact', icon: Phone, label: tt('contactLabel'), items: note.contact }] : []),
    ];
    if (!lines.length) return null;
    return (
      <section className="space-y-2">
        {sectionTitle(tt('accessTitle'))}
        <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {lines.map(({ key, icon: Icon, label, items, alert }) => (
            <div key={key} className="flex gap-3 px-3.5 py-2.5">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
                {items.map((text, index) => (
                  <dd key={index} className={`break-words text-sm leading-relaxed ${alert ? 'font-semibold text-red-700' : 'text-slate-800'}`}>{text}</dd>
                ))}
              </div>
            </div>
          ))}
        </dl>
      </section>
    );
  };

  // Historique court : le signalement (sans répéter la description), puis les derniers passages.
  const ticketTimeline = item => {
    const events = ticketEvents(item);
    const created = events.find(event => event.kind === 'created');
    const passages = events.filter(event => event.kind === 'passage');
    const shown = passages.slice(-TIMELINE_LIMIT);
    const hidden = passages.length - shown.length;
    const entries = [...(hidden > 0 ? [] : [created]), ...shown].filter(Boolean);
    return (
      <section className="space-y-2.5">
        {sectionTitle(tt('ticketTimeline'))}
        <ol className="relative space-y-3 pl-4 before:absolute before:bottom-1.5 before:left-[3px] before:top-1.5 before:w-px before:bg-slate-200">
          {entries.map(event => {
            const done = event.kind === 'passage' && event.status === 'Fait';
            return (
              <li key={event.key} className="relative text-xs">
                <span className={`absolute -left-4 top-1 h-[7px] w-[7px] rounded-full ${done ? 'bg-emerald-600' : 'bg-slate-400'}`} aria-hidden="true" />
                <p className="text-slate-500">
                  <span className="font-medium tabular-nums text-slate-700">{formatDate(event.date, dateLocale)}</span>
                  {' · '}
                  {event.kind === 'created' ? tt('eventCreatedBy', { name: event.author || '—' }) : `${tt('eventPassage')}${event.author ? ` · ${event.author}` : ''}`}
                </p>
                {event.kind === 'passage' && event.text && (
                  <p className="mt-0.5 break-words leading-relaxed text-slate-700">{normalizeFieldText(event.text)}</p>
                )}
              </li>
            );
          })}
        </ol>
        {hidden > 0 && (
          <button type="button" onClick={call(onHistory, item)} className="text-xs font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline">
            {tt('showAllSteps', { count: passages.length })}
          </button>
        )}
      </section>
    );
  };

  const ticketPanel = row => {
    const { item } = row;
    const note = splitFieldNote(item.observation);
    return (
      <div className="space-y-6">
        <section className="space-y-2">
          {sectionTitle(tt('fullDescription'))}
          <div className="space-y-2.5 text-sm leading-relaxed text-slate-800">
            {note.description.map((paragraph, index) => <p key={index} className="whitespace-pre-line break-words normal-case">{paragraph}</p>)}
          </div>
        </section>
        {accessBlock(note, appointmentLine(item))}
        {ticketTimeline(item)}
      </div>
    );
  };

  const housingTicket = item => {
    const row = rowOfItem.get(item);
    const current = selected?.item === item;
    const content = (
      <>
        <span className="flex items-center justify-between gap-2">
          {urgencyIndicator(item)}
          <span className="flex items-center gap-2 text-[11px] tabular-nums text-slate-500">
            {statusText(item)}<span>{formatDate(item.createdAt, dateLocale)}</span>
          </span>
        </span>
        <span className="mt-1 line-clamp-2 break-words text-sm leading-relaxed text-slate-700">{normalizeFieldText(item.observation)}</span>
      </>
    );
    const base = `block w-full px-3.5 py-3 text-left ${current ? 'bg-slate-50' : ''}`;
    return (
      <li key={item.firestoreId || item.createdAt}>
        {row && !current ? (
          <button type="button" onClick={() => choose(row.key)} className={`${base} transition-colors hover:bg-slate-50`}>{content}</button>
        ) : (
          <div className={base} aria-current={current || undefined}>{content}</div>
        )}
      </li>
    );
  };

  const housingPanel = () => {
    const active = history.items.filter(item => !isDone(item));
    const resolved = history.items.filter(isDone);
    const sections = archives
      ? [['archived', tt('archivedSection', { count: history.items.length }), history.items]]
      : [['active', tt('activeSection', { count: active.length }), active], ['resolved', tt('resolvedSection', { count: resolved.length }), resolved]];
    return (
      <div className="space-y-5">
        {sections.filter(([, , items]) => items.length).map(([key, label, items]) => (
          <section key={key} className="space-y-2">
            {sectionTitle(label)}
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">{items.map(housingTicket)}</ul>
          </section>
        ))}
        <button type="button" onClick={call(onHousingHistory, history.items)} className="text-xs font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline">
          {tt('fullHistory', { count: history.items.length })}
        </button>
      </div>
    );
  };

  // En-tête du panneau : logement / étage, une ligne méta, un seul indicateur d'état, onglets soulignés.
  const panelHeader = row => {
    const { item, group } = row;
    const meta = [
      group.clientName && tt('metaOccupant', { name: group.clientName }),
      tt('metaReportedBy', { name: item.createdBy || '—' }),
      formatDate(item.createdAt, dateLocale),
    ].filter(Boolean);
    return (
      <div className="space-y-3">
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-500">{buildingLabel(group)}</p>
          <h3 className="truncate text-base font-bold tabular-nums text-slate-900">{[apartmentLabel(group), floorLabel(group)].filter(Boolean).join(' · ')}</h3>
          <p className="mt-1 text-xs tabular-nums text-slate-500">{meta.join(' · ')}</p>
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          {urgencyIndicator(item)}
          <span aria-hidden="true">·</span>
          {statusText(item)}
          {tradeText(item) && <><span aria-hidden="true">·</span><span className="text-slate-600">{tradeText(item)}</span></>}
        </p>
        <div role="tablist" aria-label={tt('panelView')} className="flex gap-5 border-b border-slate-200">
          {[['ticket', tt('tabTicket')], ['housing', tt('tabHousing', { count: history?.items.length || 0 })]].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={panel === value}
              onClick={() => setPanel(value)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-2 text-sm font-semibold tabular-nums transition-colors ${panel === value ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const panelBody = row => (
    <div role="tabpanel">{panel === 'housing' && history ? housingPanel() : ticketPanel(row)}</div>
  );

  // Actions : Mettre à jour (primaire), Modifier (secondaire discret), icônes utilitaires (Historique, Archiver).
  const actionBar = ({ item }) => {
    const passages = (item.passages || []).length;
    const icon = 'inline-flex h-9 items-center justify-center gap-1 rounded-lg px-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800';
    const historyButton = (
      <button type="button" onClick={call(onHistory, item)} className={icon} title={tt('history', { count: passages })} aria-label={tt('history', { count: passages })}>
        <History className="h-4 w-4" aria-hidden="true" /><span className="text-xs font-semibold tabular-nums">{passages}</span>
      </button>
    );
    if (archives) {
      return (
        <div className="flex items-center gap-2">
          {isAdmin && (
            <button type="button" onClick={call(onRestore, item)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> {tt('restore')}
            </button>
          )}
          <span className="ml-auto">{historyButton}</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1.5">
        {canUpdateStatus(item) && (
          <button type="button" onClick={call(onUpdate, item)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {tt('update')}
          </button>
        )}
        {canEdit(item) && (
          <button type="button" onClick={call(onEdit, item)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100">
            <Edit3 className="h-4 w-4 text-slate-500" aria-hidden="true" /> {tt('edit')}
          </button>
        )}
        <span className="ml-auto flex items-center gap-0.5">
          {historyButton}
          {isAdmin && (
            <button type="button" onClick={call(onArchive, item)} className={`${icon} hover:!bg-red-50 hover:!text-red-700`} title={tt('archive')} aria-label={tt('archive')}>
              <Archive className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </span>
      </div>
    );
  };

  const filters = (
    <div className="flex gap-5 overflow-x-auto" role="group" aria-label={tt('urgencyFilter')}>
      {['all', ...URGENCIES].map(value => (
        <button
          key={value}
          type="button"
          aria-pressed={urgency === value}
          onClick={() => setUrgency(value)}
          className={`-mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 py-3 text-sm font-semibold transition-colors ${urgency === value ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
        >
          {value !== 'all' && <span className={`h-2 w-2 rounded-full ${URGENCY_DOT[value]}`} aria-hidden="true" />}
          {value === 'all' ? tt('urgencyAll') : tt(URGENCY_KEYS[value])}
          <span className="text-xs font-medium tabular-nums text-slate-400">{counts[value]}</span>
        </button>
      ))}
    </div>
  );

  const emptyTexts = archives
    ? [t('complaints.noArchived'), t('complaints.noArchivedDescription')]
    : view === 'resolved'
      ? [tt('noResolved'), tt('noResolvedDescription')]
      : [t('complaints.noFound'), t('complaints.noFoundDescription')];
  const empty = (
    <div className="space-y-2 px-4 py-16 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
        {archives ? <Archive className="h-5 w-5" /> : view === 'resolved' ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
      </div>
      <h4 className="text-sm font-semibold text-slate-800">{emptyTexts[0]}</h4>
      <p className="mx-auto max-w-xs text-xs text-slate-500">{emptyTexts[1]}</p>
    </div>
  );

  const CELL = 'px-3 py-3.5';
  return (
    <div className="lg:flex lg:items-start lg:gap-4">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:flex-1 dark:border-slate-200 dark:bg-white">
        <div className="border-b border-slate-200 px-4">{filters}</div>

        {visibleRows.length === 0 ? empty : (
          <>
            <table className="hidden w-full table-fixed text-left lg:table">
              <thead className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <tr>
                  <th scope="col" className="w-[34%] py-2.5 pl-5 pr-3 font-medium xl:w-[22%]">{tt('colHousing')}</th>
                  <th scope="col" className="w-[96px] px-3 py-2.5 font-medium">{tt('colUrgency')}</th>
                  <th scope="col" className="hidden w-[14%] px-3 py-2.5 font-medium xl:table-cell">{tt('colTrade')}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{tt('colDescription')}</th>
                  <th scope="col" className="hidden w-[15%] px-3 py-2.5 font-medium xl:table-cell">{tt('colReportedBy')}</th>
                  <th scope="col" className="hidden w-[96px] px-3 py-2.5 font-medium 2xl:table-cell">{tt('colStatus')}</th>
                  <th scope="col" className="w-[40px] py-2.5 pl-1 pr-3"><span className="sr-only">{tt('details')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(row => {
                  const active = selected?.key === row.key;
                  const critical = urgencyOf(row.item) === 'Critique';
                  return (
                    <tr
                      key={row.key}
                      onClick={() => choose(row.key)}
                      aria-selected={active}
                      className={`cursor-pointer align-top transition-colors ${active ? 'bg-slate-100/80' : 'hover:bg-slate-50'}`}
                    >
                      <td className={`py-3.5 pl-5 pr-3 ${critical ? CRITICAL_EDGE : ''}`}>
                        <p className="truncate text-xs text-slate-500">{buildingLabel(row.group)}</p>
                        <p className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-semibold tabular-nums text-slate-900">{apartmentLabel(row.group)}</span>
                          {others(row)}
                        </p>
                        {(row.group.floor || row.group.clientName) && (
                          <p className="truncate text-xs tabular-nums text-slate-500">{[floorLabel(row.group), row.group.clientName].filter(Boolean).join(' · ')}</p>
                        )}
                      </td>
                      <td className={CELL}>{urgencyIndicator(row.item)}</td>
                      <td className={`hidden xl:table-cell ${CELL}`}><p className="truncate text-xs text-slate-600" title={tradeText(row.item)}>{tradeText(row.item) || '—'}</p></td>
                      <td className={CELL}>
                        <p className="line-clamp-2 break-words text-sm leading-relaxed text-slate-700" title={normalizeFieldText(row.item.observation)}>{normalizeFieldText(row.item.observation)}</p>
                      </td>
                      <td className={`hidden xl:table-cell ${CELL}`}>
                        <p className="truncate text-xs font-medium text-slate-700">{row.item.createdBy}</p>
                        <p className="text-xs tabular-nums text-slate-500">{formatDate(row.item.createdAt, dateLocale)}</p>
                      </td>
                      <td className={`hidden 2xl:table-cell ${CELL}`}>{statusText(row.item)}</td>
                      <td className="py-3.5 pl-1 pr-3 text-right">
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); choose(row.key); }}
                          aria-label={tt('details')}
                          title={tt('details')}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors ${active ? 'text-slate-900' : 'text-slate-300 hover:bg-slate-100 hover:text-slate-600'}`}
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <ul className="divide-y divide-slate-100 lg:hidden">
              {visibleRows.map(row => (
                <li key={row.key}>
                  <button
                    type="button"
                    onClick={openMobile(row.key)}
                    className={`block w-full space-y-1.5 py-3.5 pl-4 pr-3 text-left transition-colors active:bg-slate-50 ${urgencyOf(row.item) === 'Critique' ? CRITICAL_EDGE : ''}`}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-xs text-slate-500">{buildingLabel(row.group)}{row.group.floor ? ` · ${floorLabel(row.group)}` : ''}</span>
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-semibold tabular-nums text-slate-900">{apartmentLabel(row.group)}</span>
                          {others(row)}
                        </span>
                      </span>
                      {urgencyIndicator(row.item)}
                    </span>
                    <span className="line-clamp-2 break-words text-sm leading-relaxed text-slate-700">{normalizeFieldText(row.item.observation)}</span>
                    <span className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="min-w-0 truncate">{[tradeText(row.item), row.item.createdBy, formatDate(row.item.createdAt, dateLocale)].filter(Boolean).join(' · ')}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <aside
        aria-label={tt('detailsTitle')}
        className="hidden w-[380px] shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] dark:border-slate-200 dark:bg-white"
      >
        {selected ? (
          <>
            <header className="shrink-0 px-5 pt-4">{panelHeader(selected)}</header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{panelBody(selected)}</div>
            <footer className="sticky bottom-0 shrink-0 border-t border-slate-200 bg-white px-4 py-3">{actionBar(selected)}</footer>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-slate-400">
            <MousePointerClick className="h-6 w-6" aria-hidden="true" />
            <p className="text-xs font-semibold">{tt('selectPrompt')}</p>
          </div>
        )}
      </aside>

      {mobileOpen && selected && (
        <div className="lg:hidden">
          <Sheet
            placement="side"
            title={tt('detailsTitle')}
            closeLabel={tt('close')}
            onClose={() => setMobileOpen(false)}
            footer={actionBar(selected)}
          >
            <div className="-mx-5 -mt-4 px-5 pt-4">{panelHeader(selected)}</div>
            {panelBody(selected)}
          </Sheet>
        </div>
      )}
    </div>
  );
}
