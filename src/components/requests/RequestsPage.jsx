import { useState } from 'react';
import { MessageSquare, Plus, Search } from 'lucide-react';
import { filterRequests, legacyRequesterId, requestCounts } from '../../utils/materialRequests';
import RequestDetailSheet from './RequestDetailSheet';
import RequestTable from './RequestTable';
import { FOCUS, KPI_STYLES, PRIMARY, SECONDARY, STATUS_STYLES } from './requestStyle';

const FIELD = `min-h-11 min-w-0 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 ${FOCUS}`;

// Onglet Matériel. `requests` : demandes déjà chargées et limitées au rôle par App.jsx (aucune lecture ici).
// `actions` porte les droits réels ; `workers` et `onSms` ne sont fournis qu'à l'admin.
export default function RequestsPage({ t, locale, requests, workers = null, status, onStatus, worker, onWorker, query, onQuery, onAdd, onSms = null, actions }) {
  const [openId, setOpenId] = useState('');
  const counts = requestCounts(requests);
  const chosen = workers && worker !== 'all' ? { uid: worker, legacyId: legacyRequesterId(workers.find(user => user.firestoreId === worker)) } : null;
  const rows = filterRequests(requests, { status, query, owner: chosen });
  const opened = openId && requests.find(request => request.firestoreId === openId);
  const show = filter => { onQuery(''); onWorker('all'); onStatus(filter); };
  const rowActions = { ...actions, onOpen: setOpenId };

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-black tracking-tight text-slate-950 md:text-3xl">{t('nav.material')}</h2>
          <p className="text-sm text-slate-600">{t(workers ? 'requests.adminDescription' : 'requests.userDescription')}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
          {onSms && <button type="button" onClick={onSms} className={`${SECONDARY} md:min-h-11 md:text-sm`}><MessageSquare className="h-4 w-4" aria-hidden="true" /> {t('requests.waitingSms')}</button>}
          <button type="button" onClick={onAdd} className={`${PRIMARY} md:min-h-11 md:text-sm`}><Plus className="h-4 w-4" aria-hidden="true" /> {t('requests.newRequest')}</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 md:gap-5">
        {Object.entries(KPI_STYLES).map(([id, { Icon, filter, labelKey, icon, surface }]) => (
          <button key={id} type="button" data-kpi={id} onClick={() => show(filter)} className={`flex min-w-0 flex-col items-start gap-2 rounded-2xl border p-3 text-left transition hover:border-amber-400 sm:flex-row sm:items-center sm:gap-4 md:rounded-3xl md:p-5 ${surface} ${FOCUS}`}>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-xs md:h-12 md:w-12 ${icon}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
            <span className="min-w-0 max-w-full">
              <span className="block break-words text-xs font-medium leading-tight text-slate-700 md:text-sm">{t(labelKey)}</span>
              <span className="mt-1 block text-2xl font-black leading-none tabular-nums text-slate-950 md:text-3xl">{counts[id]}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-[1_1_12rem]">
          <span className="sr-only">{t('requests.searchPlaceholder')}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input type="search" value={query} onChange={event => onQuery(event.target.value)} placeholder={t('requests.searchPlaceholder')} className={`${FIELD} w-full pl-9 pr-3 placeholder:text-slate-500`} />
        </label>
        <select value={status} onChange={event => onStatus(event.target.value)} aria-label={t('requests.statusFilter')} className={`${FIELD} flex-auto px-3 font-semibold sm:flex-none`}>
          <option value="all">{t('requests.allStatuses')}</option>
          {Object.entries(STATUS_STYLES).map(([value, { labelKey }]) => <option key={value} value={value}>{t(labelKey)}</option>)}
          <option value="urgent">{t('requests.urgentPending')}</option>
          <option value="toReceive">{t('requests.toReceive')}</option>
          <option value="received">{t('requests.received')}</option>
        </select>
        {workers && (
          <select value={worker} onChange={event => onWorker(event.target.value)} aria-label={t('requests.requester')} className={`${FIELD} flex-auto px-3 font-semibold sm:max-w-52 sm:flex-none`}>
            <option value="all">{t('common.allWorkers')}</option>
            {workers.map(user => <option key={user.firestoreId} value={user.firestoreId}>{user.firstName} {user.name}</option>)}
          </select>
        )}
        {(query || status !== 'all' || chosen) && <button type="button" onClick={() => show('all')} className={`${SECONDARY} md:min-h-10`}>{t('requests.clearFilters')}</button>}
      </div>

      {rows.length > 0 ? <RequestTable t={t} locale={locale} requests={rows} actions={rowActions} /> : (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-12 text-center">
          <p className="text-sm font-bold text-slate-900">{t('requests.noRequests')}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">{t('requests.emptyMobileDescription')}</p>
        </div>
      )}

      {opened && <RequestDetailSheet t={t} locale={locale} request={opened} actions={actions} onClose={() => setOpenId('')} />}
    </div>
  );
}
