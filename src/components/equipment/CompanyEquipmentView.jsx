import { useEffect, useId, useState } from 'react';
import { AlertTriangle, Building2, Undo2, UserCheck, Users, Warehouse, Wrench } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { useMergedQueries } from '../../hooks/useMergedQueries';
import { ConditionBadge, ConfirmSheet, SheetButton } from './EquipmentSheets';
import { LoanBadge } from './EquipmentTab';
import { toolCondition } from './equipmentModel';
import {
  availableViews, companyErrorKey, companyQuerySpecs, companyViewTools, groupByHolder, isAtDepot, onActiveLoan, toolSerial,
  toolTitle,
} from './companyEquipment';

const VIEW_ICONS = { people: Users, depot: Warehouse, loans: Undo2, mine: UserCheck };
const selectClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100';

export function CompanyToolRow({ t, locale, tool, uid, manager, toRecover = false, projectName, onAction }) {
  const holder = String(tool.assignedUid || '').trim();
  return (
    <li data-tool={tool.firestoreId} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 md:px-4">
      <span className="flex min-w-0 items-center gap-2 sm:w-64 sm:shrink-0">
        <span className="truncate rounded-lg bg-slate-900 px-2 py-1 font-mono text-xs font-bold text-white">{toolSerial(tool) || t('tools.unit.noSerial')}</span>
        <span className="truncate text-sm font-semibold text-slate-800">{toolTitle(tool) || t('tools.group.noName')}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          {isAtDepot(tool)
            ? <><Warehouse className="h-3.5 w-3.5" aria-hidden="true" />{t('tools.company.atDepot')}
              {tool.lastSeenProjectCode && <span data-last-seen className="text-slate-400">· {t('tools.company.lastSeen', { project: projectName(tool.lastSeenProjectCode) })}</span>}</>
            : <><Building2 className="h-3.5 w-3.5" aria-hidden="true" />{t('tools.company.location', { project: projectName(tool.projectCode) })}</>}
        </span>
        {toRecover && (
          <span data-to-recover="true" className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" /> {t('tools.company.toRecover')}
          </span>
        )}
        {onActiveLoan(tool) && (
          <LoanBadge t={t} locale={locale} loan={tool.loan} direction={tool.loan.toUid === uid ? 'in' : 'out'} projectName={projectName} />
        )}
      </span>
      <span className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
        <ConditionBadge t={t} condition={toolCondition(tool)} />
        {manager && !onActiveLoan(tool) && (
          <button type="button" onClick={() => onAction('assign', tool)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700">
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.company.actions.assign')}
          </button>
        )}
        {manager && holder && !onActiveLoan(tool) && (
          <button type="button" onClick={() => onAction('restitution', tool)} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${toRecover ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'}`}>
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.company.actions.restitution')}
          </button>
        )}
      </span>
    </li>
  );
}

function AssignHolderSheet({ t, tool, people, onClose, onConfirm }) {
  const [personUid, setPersonUid] = useState(people[0]?.uid || '');
  const person = people.find(item => item.uid === personUid);
  const [projectCode, setProjectCode] = useState('');
  const [busy, setBusy] = useState(false);
  const personId = useId();
  const projectId = useId();
  const chantiers = person?.chantiers || [];
  const chosenProject = chantiers.some(item => item.code === projectCode) ? projectCode : '';
  const confirm = async () => {
    setBusy(true);
    const ok = await onConfirm(tool, { toUid: personUid, ...(chosenProject ? { projectCode: chosenProject } : {}) });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Sheet
      title={t('tools.company.assignSheet.title')}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton busy={busy} disabled={!personUid} onClick={confirm}>{t('tools.company.assignSheet.confirm')}</SheetButton>
        </div>
      )}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-700">{toolTitle(tool)} · {toolSerial(tool) || t('tools.unit.noSerial')}</p>
        {people.length === 0 ? (
          <p className="text-sm font-semibold text-slate-600">{t('tools.company.assignSheet.noPeople')}</p>
        ) : (
          <>
            <div>
              <label htmlFor={personId} className="mb-1 block text-xs font-bold text-slate-700">{t('tools.company.assignSheet.person')}</label>
              <select id={personId} value={personUid} onChange={event => { setPersonUid(event.target.value); setProjectCode(''); }} className={selectClass}>
                {people.map(item => <option key={item.uid} value={item.uid}>{item.name}</option>)}
              </select>
            </div>
            {chantiers.length > 1 && (
              <div>
                <label htmlFor={projectId} className="mb-1 block text-xs font-bold text-slate-700">{t('tools.company.assignSheet.chantier')}</label>
                <select id={projectId} value={chosenProject} onChange={event => setProjectCode(event.target.value)} className={selectClass}>
                  <option value="">{t('tools.company.assignSheet.activeChantier')}</option>
                  {chantiers.map(item => <option key={item.code} value={item.code}>{item.name || item.code}</option>)}
                </select>
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

// Onglet Outillage en mode « assignee » : vue de l'entreprise, sans verrou par chantier. Le périmètre lu est
// celui que les règles accordent (administrateur / gestionnaire du parc : toute l'entreprise ; chef d'équipe :
// son équipe et ses prêts ; chacun : ses outils, y compris après la fin de sa mission jusqu'à la restitution).
export default function CompanyEquipmentView({ t, locale, setup, uid, teamLead = null, call, projectName = code => code, onNotify }) {
  const manager = Boolean(setup?.canManageCompany);
  const views = availableViews({ manager, teamLead });
  const [view, setView] = useState(views[0]);
  const [sheet, setSheet] = useState(null);
  const [holders, setHolders] = useState({ companyId: '', people: [], loaded: false });
  const { documents: tools, loading, error } = useMergedQueries('equipment', companyQuerySpecs({ setup, uid, teamLead }));
  const companyId = setup?.companyId || '';

  useEffect(() => {
    if (!manager || !companyId) return undefined;
    let cancelled = false;
    call('listEquipmentHolders', { companyId })
      .then(result => { if (!cancelled) setHolders({ companyId, people: result.people || [], loaded: true }); })
      .catch(listError => console.error('Personnes de l\'entreprise indisponibles :', listError));
    return () => { cancelled = true; };
  }, [manager, companyId, call]);

  const people = holders.companyId === companyId ? holders.people : [];
  const activeUids = manager && holders.loaded && holders.companyId === companyId ? new Set(people.map(person => person.uid)) : null;
  const names = new Map(people.map(person => [person.uid, person.name]));
  const scope = { uid, teamLead: teamLead ? { ...teamLead, manager } : null };
  const currentView = views.includes(view) ? view : views[0];
  const shown = companyViewTools(currentView, tools, scope);
  const groups = currentView === 'people' ? groupByHolder(shown, { activeUids, names }) : [];
  const toRecoverCount = manager ? groupByHolder(companyViewTools('people', tools, scope), { activeUids }).filter(group => group.toRecover).length : 0;

  const run = async (name, payload, successKey) => {
    try {
      await call(name, payload);
      onNotify?.(t(successKey), 'success');
      return true;
    } catch (actionError) {
      console.error('Outillage de l\'entreprise :', actionError);
      onNotify?.(t(companyErrorKey(actionError)), 'error');
      return false;
    }
  };
  const rowProps = { t, locale, uid, manager, projectName, onAction: (type, tool) => setSheet({ type, tool }) };
  const holderName = tool => names.get(tool.assignedUid) || String(tool.assignedTo || '').trim() || tool.assignedUid;

  return (
    <div className="space-y-4 pb-24 md:space-y-5">
      <header className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm"><Wrench className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 className="text-lg font-black text-slate-900 md:text-xl">{t('tools.company.title')}</h2>
          <p className="text-xs text-slate-500 md:text-sm">{t('tools.company.subtitle')}</p>
        </div>
      </header>

      <div role="tablist" aria-label={t('tools.company.title')} className="-mx-1 flex gap-2 overflow-x-auto px-1">
        {views.map(key => {
          const Icon = VIEW_ICONS[key];
          const count = companyViewTools(key, tools, scope).length;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={currentView === key}
              data-view={key}
              onClick={() => setView(key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${currentView === key ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {t(`tools.company.views.${key}`)} <span className="tabular-nums opacity-80">{count}</span>
            </button>
          );
        })}
      </div>

      {toRecoverCount > 0 && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" /> {t('tools.company.toRecoverSummary', { count: toRecoverCount })}
        </p>
      )}
      {error && <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{t('tools.company.loadError')}</p>}
      {currentView === 'people' && teamLead && !manager && <p className="text-xs text-slate-500">{t('tools.company.teamHint')}</p>}

      {loading && tools.length === 0 ? (
        <p className="text-sm text-slate-500">{t('tools.company.loading')}</p>
      ) : currentView === 'people' ? (
        groups.length === 0 ? <Empty t={t} view={currentView} /> : (
          <div className="space-y-3">
            {groups.map(group => (
              <article key={group.uid} data-holder={group.uid} className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${group.toRecover ? 'border-red-200' : 'border-slate-200'}`}>
                <h3 className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-sm font-black text-slate-900 md:px-4">
                  <UserCheck className="h-4 w-4 text-indigo-500" aria-hidden="true" /> {group.name}
                  <span className="text-xs font-semibold text-slate-400">· {group.tools.length}</span>
                </h3>
                <ul className="divide-y divide-slate-100">
                  {group.tools.map(tool => <CompanyToolRow key={tool.firestoreId} {...rowProps} tool={tool} toRecover={group.toRecover} />)}
                </ul>
              </article>
            ))}
          </div>
        )
      ) : shown.length === 0 ? <Empty t={t} view={currentView} /> : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {shown.map(tool => (
            <CompanyToolRow key={tool.firestoreId} {...rowProps} tool={tool} toRecover={Boolean(activeUids) && Boolean(tool.assignedUid) && !activeUids.has(tool.assignedUid)} />
          ))}
        </ul>
      )}

      {sheet?.type === 'assign' && (
        <AssignHolderSheet
          t={t}
          tool={sheet.tool}
          people={people}
          onClose={() => setSheet(null)}
          onConfirm={(tool, target) => run('assignToHolder', { equipmentId: tool.firestoreId, ...target }, 'tools.company.toast.assigned')}
        />
      )}
      {sheet?.type === 'restitution' && (
        <ConfirmSheet
          t={t}
          tone="primary"
          title={t('tools.company.restitutionConfirm.title')}
          body={t('tools.company.restitutionConfirm.body', { serial: toolSerial(sheet.tool) || t('tools.unit.noSerial'), holder: holderName(sheet.tool) })}
          confirmLabel={t('tools.company.actions.restitution')}
          onClose={() => setSheet(null)}
          onConfirm={() => run('assignToHolder', { equipmentId: sheet.tool.firestoreId, toDepot: true }, 'tools.company.toast.returned')}
        />
      )}
    </div>
  );
}

function Empty({ t, view }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
      <Wrench className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
      <p className="mt-3 text-sm font-bold text-slate-800">{t(`tools.company.empty.${view}`)}</p>
    </div>
  );
}
