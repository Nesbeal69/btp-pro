import { useState } from 'react';
import { MessageSquare, Plus } from 'lucide-react';
import { filterRequests, legacyRequesterId, requestCounts } from '../../utils/materialRequests';
import EmptyState from '../ui/EmptyState';
import PageHeader from '../ui/PageHeader';
import SearchField from '../ui/SearchField';
import DataPending from '../ui/DataPending';
import StatStrip from '../ui/StatStrip';
import RequestDetailSheet from './RequestDetailSheet';
import RequestTable from './RequestTable';
import { FOCUS, CTA, KPI_STYLES, SECONDARY, STATUS_STYLES } from './requestStyle';

const FIELD = `app-field min-w-0 text-sm ${FOCUS}`;

// Onglet Matériel. `requests` : demandes déjà chargées et limitées au rôle par App.jsx (aucune lecture ici).
// `actions` porte les droits réels ; `workers` et `onSms` ne sont fournis qu'à l'admin.
export default function RequestsPage({ t, locale, requests, dataStatus = 'ready', workers = null, status, onStatus, worker, onWorker, query, onQuery, onAdd, onSms = null, actions }) {
  const [openId, setOpenId] = useState('');
  const counts = requestCounts(requests);
  const chosen = workers && worker !== 'all' ? { uid: worker, legacyId: legacyRequesterId(workers.find(user => user.firestoreId === worker)) } : null;
  const rows = filterRequests(requests, { status, query, owner: chosen });
  const opened = openId && requests.find(request => request.firestoreId === openId);
  const show = filter => { onQuery(''); onWorker('all'); onStatus(filter); };
  const rowActions = { ...actions, onOpen: setOpenId };

  return (
    <div className="space-y-3 md:space-y-4">
      <PageHeader title={t('nav.material')} description={t(workers ? 'requests.adminDescription' : 'requests.userDescription')} actions={(
        <>
          {onSms && <button type="button" onClick={onSms} className={SECONDARY}><MessageSquare className="h-4 w-4" aria-hidden="true" /> {t('requests.waitingSms')}</button>}
          {onAdd && <button type="button" onClick={onAdd} className={CTA}><Plus className="h-4 w-4" aria-hidden="true" /> {t('requests.newRequest')}</button>}
        </>
      )} />

      <StatStrip
        t={t}
        label={t('nav.material')}
        items={Object.entries(KPI_STYLES).map(([id, { Icon, filter, labelKey, tone }]) => ({ id, Icon, tone, label: t(labelKey), value: counts[id], status: dataStatus, onClick: () => show(filter) }))}
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={query} onChange={onQuery} label={t('requests.searchPlaceholder')} />
        <select value={status} onChange={event => onStatus(event.target.value)} aria-label={t('requests.statusFilter')} className={`${FIELD} flex-auto px-2.5 sm:flex-none`}>
          <option value="all">{t('requests.allStatuses')}</option>
          {Object.entries(STATUS_STYLES).map(([value, { labelKey }]) => <option key={value} value={value}>{t(labelKey)}</option>)}
          <option value="urgent">{t('requests.urgentPending')}</option>
          <option value="toReceive">{t('requests.toReceive')}</option>
          <option value="received">{t('requests.received')}</option>
        </select>
        {workers && (
          <select value={worker} onChange={event => onWorker(event.target.value)} aria-label={t('requests.requester')} className={`${FIELD} flex-auto px-2.5 sm:max-w-52 sm:flex-none`}>
            <option value="all">{t('common.allWorkers')}</option>
            {workers.map(user => <option key={user.firestoreId} value={user.firestoreId}>{user.firstName} {user.name}</option>)}
          </select>
        )}
        {(query || status !== 'all' || chosen) && <button type="button" onClick={() => show('all')} className={SECONDARY}>{t('requests.clearFilters')}</button>}
      </div>

      {rows.length > 0 ? <RequestTable t={t} locale={locale} requests={rows} actions={rowActions} /> : dataStatus !== 'ready' ? <DataPending t={t} status={dataStatus} /> : (
        <EmptyState title={t('requests.noRequests')} description={t('requests.emptyMobileDescription')} />
      )}

      {opened && <RequestDetailSheet t={t} locale={locale} request={opened} actions={actions} onClose={() => setOpenId('')} />}
    </div>
  );
}
