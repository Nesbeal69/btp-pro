import { ClipboardList, Paperclip } from 'lucide-react';
import { requesterName, supplyTitle } from '../../utils/materialRequests';
import { Sheet } from '../ui/Sheet';
import { ReceiveButton, StatusCell, Urgency } from './RequestParts';
import { DANGER, SECONDARY } from './requestStyle';

const LABEL = 'mb-1 text-xs font-bold text-slate-700';
const isSafeFile = data => /^(data:(image\/|application\/pdf)|https?:\/\/)/i.test(data || '');

// Fiche d'une demande : désignation et précisions complètes, pièce jointe, actions permises. Suit les données en direct.
export default function RequestDetailSheet({ t, locale, request, actions, onClose }) {
  const { items, description, attachmentData, attachmentName, quantity, urgency, createdAt } = request;
  const title = supplyTitle(items) || '—';
  // Son auteur peut la corriger tant que personne ne l'a traitée (même condition dans les règles).
  const own = actions.canEditOwn?.(request);
  const fullItems = String(items || '').trim();
  return (
    <Sheet
      placement="wide"
      icon={ClipboardList}
      title={title}
      subtitle={[requesterName(request), createdAt && new Date(createdAt).toLocaleDateString(locale)].filter(Boolean).join(' · ')}
      closeLabel={t('common.close')}
      onClose={onClose}
    >
      <dl className="@container grid grid-cols-2 gap-4 sm:grid-cols-[auto_auto_minmax(0,14rem)] sm:justify-between">
        <div><dt className={LABEL}>{t('requests.quantity')}</dt><dd className="text-2xl font-extrabold leading-tight tabular-nums text-slate-950">{quantity}</dd></div>
        <div><dt className={LABEL}>{t('requests.urgency')}</dt><dd><Urgency t={t} urgency={urgency} /></dd></div>
        <div className="col-span-2 sm:col-span-1"><dt className={LABEL}>{t('requests.statusReception')}</dt><dd><StatusCell t={t} locale={locale} request={request} actions={actions} /></dd></div>
      </dl>
      {fullItems !== title && (
        <div><h4 className={LABEL}>{t('requests.fullItems')}</h4><p className="whitespace-pre-wrap break-words text-sm text-slate-900">{fullItems}</p></div>
      )}
      {description && (
        <div><h4 className={LABEL}>{t('requests.details')}</h4><p className="whitespace-pre-wrap break-words text-sm text-slate-900">{description}</p></div>
      )}
      {isSafeFile(attachmentData) && (
        <div>
          <h4 className={LABEL}>{t('requests.attachmentLabel')}</h4>
          {/^data:image\//i.test(attachmentData) && <img src={attachmentData} alt={attachmentName || t('requests.attachmentLabel')} className="mb-2 max-h-72 max-w-full rounded-xl border border-slate-200 object-contain" />}
          <a href={attachmentData} download={attachmentName || true} target="_blank" rel="noreferrer" className={`${SECONDARY} max-w-full`}>
            <Paperclip className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{attachmentName || t('requests.attachment')}</span>
          </a>
        </div>
      )}
      {(actions.canManage || own) && (
        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4">
          {actions.canManage && <ReceiveButton t={t} request={request} actions={actions} primary />}
          {own && <button type="button" onClick={() => { onClose(); actions.onEdit(request); }} className={SECONDARY}>{t('requests.editRequest')}</button>}
          <button type="button" onClick={() => { onClose(); actions.onDelete(request.firestoreId, !actions.canManage); }} className={`${DANGER} ml-auto`}>{t(actions.canManage ? 'requests.deleteRequest' : 'requests.cancelRequest')}</button>
        </div>
      )}
    </Sheet>
  );
}
