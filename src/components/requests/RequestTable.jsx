import { MessageSquareText, Paperclip } from 'lucide-react';
import { requesterName, supplyTitle } from '../../utils/materialRequests';
import { ReceiveButton, StatusCell, Urgency } from './RequestParts';

const COLUMNS = '@4xl:grid-cols-[minmax(0,1fr)_4.5rem_8.5rem_6rem_11.5rem_8rem] @4xl:gap-x-4 @4xl:px-3';

function Row({ t, locale, request, actions }) {
  return (
    // Toute la ligne ouvre la fiche : le bouton du titre la recouvre, statut et réception restent au-dessus.
    <li
      data-request={request.firestoreId}
      className={`group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-200 bg-white p-3 transition-colors hover:bg-slate-50 @max-4xl:shadow-[0_1px_2px_rgba(15,23,42,0.06)] @max-4xl:hover:border-slate-400 @4xl:min-h-11 @4xl:rounded-none @4xl:border-0 @4xl:border-t @4xl:border-slate-100 @4xl:py-1.5 ${COLUMNS}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => actions.onOpen(request.firestoreId)}
          title={request.items}
          className="line-clamp-2 min-w-0 break-words text-left text-sm font-semibold text-slate-950 outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-blue-600 group-hover:text-blue-700 @4xl:text-[13px] @4xl:after:rounded-none"
        >
          {supplyTitle(request.items) || '—'}
        </button>
        {request.description && <span className="shrink-0 text-slate-500"><MessageSquareText className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{t('requests.details')}</span></span>}
        {request.attachmentData && <span className="shrink-0 text-slate-500"><Paperclip className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{t('requests.attachmentLabel')}</span></span>}
      </div>
      <span className="self-start justify-self-end @4xl:order-2 @4xl:self-center @4xl:justify-self-start"><Urgency t={t} urgency={request.urgency} /></span>
      <p className="min-w-0 break-words text-sm text-slate-900 @4xl:order-1">
        {requesterName(request)}{' '}
        <span className="text-xs tabular-nums text-slate-600 @4xl:block">{request.createdAt ? new Date(request.createdAt).toLocaleDateString(locale) : '—'}</span>
      </p>
      <p className="justify-self-end text-sm font-bold leading-none tabular-nums text-slate-950">
        <span className="text-xs font-normal text-slate-600 @4xl:sr-only">{t('requests.quantity')} </span>{request.quantity}
      </p>
      <div className="col-span-2 min-w-0 @4xl:order-3 @4xl:col-span-1"><StatusCell t={t} locale={locale} request={request} actions={actions} /></div>
      <ReceiveButton t={t} request={request} actions={actions} className="relative z-10 col-span-2 @4xl:min-h-8! @4xl:order-4 @4xl:col-span-1 @4xl:justify-self-end" />
    </li>
  );
}

// Tableau à colonnes si la place le permet, sinon une carte par demande sur une colonne.
export default function RequestTable({ t, locale, requests, actions }) {
  return (
    <div className="@container">
      <div className="@4xl:overflow-hidden @4xl:rounded-2xl @4xl:border @4xl:border-slate-200 @4xl:bg-white">
        <p className="pb-2 text-xs font-semibold tabular-nums text-slate-700 @4xl:bg-(--app-head) @4xl:px-3 @4xl:py-2 @4xl:text-[13px]">{t('common.request', { count: requests.length })}</p>
        <div aria-hidden="true" className={`hidden border-t border-slate-200 bg-(--app-head) py-2 text-xs font-semibold text-slate-600 @4xl:grid ${COLUMNS}`}>
          {['supply', 'quantity', 'requester', 'urgency', 'statusReception'].map(key => <span key={key} className={key === 'quantity' ? 'text-right' : ''}>{t(`requests.${key}`)}</span>)}
        </div>
        <ul className="space-y-2.5 @4xl:space-y-0">
          {requests.map(request => <Row key={request.firestoreId} t={t} locale={locale} request={request} actions={actions} />)}
        </ul>
      </div>
    </div>
  );
}
