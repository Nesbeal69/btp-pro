import { ClipboardSignature, MapPin } from 'lucide-react';
import { quitusState } from '../../utils/reclamationQuitus';
import { appointmentOf } from '../../utils/reclamations';
import DeletionCountdown from '../ui/DeletionCountdown';
import { Sheet } from '../ui/Sheet';
import { deletionDate, deletionDay } from '../../utils/archiveExpiry';
import { availabilityOf, shortTitle } from '../../utils/reclamationText';
import { readReclamationPhoto } from './reclamationPhotos';
import { PassageList, Place, QuitusBadge, RdvBox, Title, UrgencyBadge } from './ReclamationParts';
import { CANCEL_BUTTON } from '../ui/focus';
import { PRIMARY, SECONDARY } from './reclamationStyle';

const LABEL = 'text-xs font-bold tabular-nums text-slate-700';

// `action` : 'create', 'open' ou 'none', selon les droits et l'état du chantier.
function QuitusBlock({ t, item, action, onQuitus }) {
  if (action === 'none' && quitusState(item) === 'none') return null;
  return (
    <div data-complaint-quitus={action} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      {quitusState(item) === 'none' ? <p className="text-sm text-slate-700">{t('complaints.quitus.none')}</p> : <QuitusBadge t={t} item={item} />}
      {action !== 'none' && <button type="button" onClick={() => onQuitus(item)} className={CANCEL_BUTTON}><ClipboardSignature className="h-4 w-4" aria-hidden="true" />{t(`complaints.quitus.${action}`)}</button>}
    </div>
  );
}

// Fiche : toutes les réclamations d'un lieu, avec l'historique complet. Suit les données en direct.
export default function ReclamationDetailSheet({ t, locale, today, entry, archived, actions, teamLabels, onClose }) {
  return (
    <Sheet
      placement="wide"
      icon={MapPin}
      title={<Place item={entry} />}
      subtitle={[entry.floor && t('complaints.floor', { name: entry.floor }), entry.clientName].filter(Boolean).join(' · ')}
      closeLabel={t('common.close')}
      onClose={onClose}
    >
      {entry.items.map(item => {
        const teams = teamLabels(item);
        const availability = availabilityOf(item.observation);
        const deletion = archived && deletionDate(item.archivedAt);
        const fullText = String(item.observation || '').trim();
        return (
          <article key={item.firestoreId} className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <h4 className="min-w-0 break-words text-base font-bold leading-snug text-slate-950"><Title t={t} item={item} /></h4>
              <UrgencyBadge t={t} item={item} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
              {teams.map(name => <span key={name} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-800">{name}</span>)}
            </div>
            {fullText !== shortTitle(fullText) && (
              <div>
                <h5 className={LABEL}>{t('complaints.fullText')}</h5>
                <p className="whitespace-pre-wrap break-words text-sm text-slate-900">{fullText}</p>
              </div>
            )}
            <p className="text-xs tabular-nums text-slate-600">
              {t('complaints.createdBy')} {item.createdBy || '—'}{item.createdAt && ` · ${new Date(item.createdAt).toLocaleDateString(locale)}`}
            </p>
            {deletion && <p className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-slate-700"><DeletionCountdown t={t} locale={locale} date={deletion} /><span aria-hidden="true">{t('common.deletedOn', { date: deletionDay(deletion, locale) })}</span></p>}
            {!archived && <RdvBox t={t} locale={locale} rdv={appointmentOf(item, today)} />}
            {availability && (
              <div>
                <h5 className={LABEL}>{t('complaints.availability')}</h5>
                <p className="break-words text-sm text-slate-900">{availability}</p>
              </div>
            )}
            <QuitusBlock t={t} item={item} action={actions.quitusAction(item)} onQuitus={actions.onQuitus} />
            <div className="border-t border-slate-200 pt-3">
              <h5 className={`${LABEL} mb-2`}>{t('complaints.history', { count: (item.passages || []).length })}</h5>
              <PassageList t={t} locale={locale} passages={item.passages || []} readPhoto={readReclamationPhoto} />
            </div>
            <div className="flex flex-wrap gap-2 empty:hidden">
              {!archived && actions.canUpdate(item) && <button type="button" onClick={() => actions.onUpdate(item)} className={PRIMARY}>{t('complaints.update')}</button>}
              {!archived && actions.canEdit(item) && <button type="button" onClick={() => actions.onEdit(item)} className={SECONDARY}>{t('complaints.edit')}</button>}
              {!archived && actions.canArchive && <button type="button" onClick={() => actions.onArchive(item)} className={SECONDARY}>{t('complaints.archive')}</button>}
              {archived && actions.canRestore && <button type="button" onClick={() => actions.onRestore(item)} className={SECONDARY}>{t('complaints.restore')}</button>}
            </div>
          </article>
        );
      })}
    </Sheet>
  );
}
