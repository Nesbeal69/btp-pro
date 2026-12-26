import { AlertTriangle, Building2, CalendarDays, CheckCircle2, ClipboardSignature, History } from 'lucide-react';
import { quitusState } from '../../utils/reclamationQuitus';
import { appointmentOf, urgencyOf } from '../../utils/reclamations';
import DeletionCountdown from '../ui/DeletionCountdown';
import { Sheet } from '../ui/Sheet';
import StoredPhoto from '../ui/StoredPhoto';
import { deletionDate, deletionDay } from '../../utils/archiveExpiry';
import { availabilityOf, shortTitle } from '../../utils/reclamationText';
import { QuitusBadge, RdvBox, StatusBadge, Title, UrgencyBadge } from './ReclamationParts';
import { placeLabel, reportedLabel } from './reclamationLabels';
import { readReclamationPhoto } from './reclamationPhotos';
import { CANCEL_BUTTON } from '../ui/focus';
import { PRIMARY } from './reclamationStyle';

const TAG = 'max-w-full break-words rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700';

function Section({ id, Icon, tone, title, children }) {
  return (
    <section data-section={id} aria-labelledby={`reclamation-${id}`} className="space-y-2 rounded-2xl border border-slate-200 bg-(--app-head) p-4 shadow-(--app-shadow)">
      <h4 id={`reclamation-${id}`} className="flex items-center gap-2 text-sm font-bold text-slate-950"><Icon className={`h-4 w-4 shrink-0 ${tone}`} aria-hidden="true" />{title}</h4>
      {children}
    </section>
  );
}

// Fiche d'une seule réclamation. Les passages et les autres réclamations du lieu sont dans l'historique (`onHistory`).
export default function ReclamationDetailSheet({ t, locale, today, item, archived, actions, teamLabels, onHistory, onClose }) {
  const fullText = String(item.observation || '').trim();
  const availability = availabilityOf(item.observation);
  const rdv = archived ? null : appointmentOf(item, today);
  const deletion = archived && deletionDate(item.archivedAt);
  const quitusAction = actions.quitusAction(item);
  const place = [item.floor && t('complaints.floor', { name: item.floor }), item.clientName].filter(Boolean).join(' · ');
  const tags = [
    item.clientName && `${t('complaints.filters.occupants')} : ${item.clientName}`,
    item.createdBy && `${t('complaints.contact')} : ${item.createdBy}`,
    ...teamLabels(item).map(name => `${t('complaints.filters.teams')} : ${name}`),
  ].filter(Boolean);
  return (
    <Sheet
      placement="detail"
      icon={Building2}
      title={`${t('complaints.detailTitle')} — ${placeLabel(t, item)}`}
      subtitle={[place, reportedLabel(t, item, locale)].filter(Boolean).join(' — ')}
      headerExtra={(
        <div className="flex flex-wrap items-center gap-2 pl-6.5">
          <UrgencyBadge t={t} id={urgencyOf(item)} />
          <StatusBadge t={t} item={item} />
          {deletion && <span className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-slate-700"><DeletionCountdown t={t} locale={locale} date={deletion} /><span aria-hidden="true">{t('common.deletedOn', { date: deletionDay(deletion, locale) })}</span></span>}
        </div>
      )}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" data-place-history onClick={onHistory} className={`${CANCEL_BUTTON} max-sm:w-full py-1.5 text-left`}>
            <History className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="leading-tight">{t('complaints.placeHistoryOpen')} <span className="block text-xs font-normal text-slate-600">{t('complaints.placeHistoryOpenHint')}</span></span>
          </button>
          <div className="flex flex-wrap justify-end gap-2 empty:hidden max-sm:w-full max-sm:*:flex-1">
            {!archived && actions.canArchive && <button type="button" onClick={() => actions.onArchive(item)} className={CANCEL_BUTTON}>{t('complaints.archive')}</button>}
            {!archived && actions.canEdit(item) && <button type="button" onClick={() => actions.onEdit(item)} className={CANCEL_BUTTON}>{t('complaints.edit')}</button>}
            {!archived && actions.canUpdate(item) && <button type="button" onClick={() => actions.onUpdate(item)} className={PRIMARY}>{t('complaints.update')}</button>}
            {archived && actions.canRestore && <button type="button" onClick={() => actions.onRestore(item)} className={PRIMARY}>{t('complaints.restore')}</button>}
          </div>
        </div>
      )}
    >
      <Section id="incident" Icon={AlertTriangle} tone="text-red-600" title={t('complaints.incident')}>
        <p className="break-words text-base font-bold leading-snug text-slate-950"><Title t={t} item={item} /></p>
        {fullText.replace(/[\s.]+$/, '') !== shortTitle(fullText) && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">{fullText}</p>}
        {item.photoPath && <StoredPhoto path={item.photoPath} read={readReclamationPhoto} label={t('complaints.reportPhoto')} />}
      </Section>
      <Section id="contact" Icon={CalendarDays} tone="text-blue-600" title={t('complaints.availabilityContact')}>
        <RdvBox t={t} locale={locale} rdv={rdv} />
        {availability ? <p className="break-words text-sm leading-relaxed text-slate-900">{availability}</p> : !rdv && <p className="text-sm text-slate-600">{t('complaints.noAvailability')}</p>}
        {tags.length > 0 && <div className="flex flex-wrap gap-1.5 pt-1">{tags.map(tag => <span key={tag} className={TAG}>{tag}</span>)}</div>}
      </Section>
      {(quitusAction !== 'none' || quitusState(item) !== 'none') && (
        <Section id="quitus" Icon={CheckCircle2} tone="text-emerald-700" title={t('complaints.quitus.title')}>
          <div data-complaint-quitus={quitusAction} className="flex flex-wrap items-center justify-between gap-2">
            {quitusState(item) === 'none' ? <p className="text-sm text-slate-700">{t('complaints.quitus.none')}</p> : <QuitusBadge t={t} item={item} />}
            {quitusAction !== 'none' && <button type="button" onClick={() => actions.onQuitus(item)} className={CANCEL_BUTTON}><ClipboardSignature className="h-4 w-4" aria-hidden="true" />{t(`complaints.quitus.${quitusAction}`)}</button>}
          </div>
        </Section>
      )}
    </Sheet>
  );
}
