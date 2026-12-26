import { History } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import StoredPhoto from '../ui/StoredPhoto';
import { CANCEL_BUTTON } from '../ui/focus';
import { urgencyOf } from '../../utils/reclamations';
import { shortTitle } from '../../utils/reclamationText';
import { PassageList, QuitusBadge, StatusBadge, Title, UrgencyBadge } from './ReclamationParts';
import { placeLabel, reportedLabel } from './reclamationLabels';
import { readReclamationPhoto } from './reclamationPhotos';

// Tiroir : toutes les réclamations d'un lieu déjà chargées, archives comprises, avec leurs passages et leurs photos.
// `entries` : { item, archived }, de la plus récente à la plus ancienne. `currentId` : réclamation de la fiche ouverte dessous.
export default function ReclamationHistorySheet({ t, locale, entries, currentId, onOpen, onClose }) {
  return (
    <Sheet
      placement="side"
      icon={History}
      title={t('complaints.placeHistory')}
      subtitle={`${placeLabel(t, entries[0].item)} · ${t('complaints.total', { count: entries.length })}`}
      closeLabel={t('common.close')}
      onClose={onClose}
    >
      {entries.map(({ item, archived }) => {
        const current = item.firestoreId === currentId;
        const text = String(item.observation || '').trim();
        return (
          <article key={item.firestoreId} data-history={item.firestoreId} aria-current={current || undefined} className={`space-y-3 rounded-2xl border p-4 ${current ? 'border-blue-600' : 'border-slate-200'}`}>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <UrgencyBadge t={t} id={urgencyOf(item)} />
                <StatusBadge t={t} item={item} />
                <QuitusBadge t={t} item={item} />
                {archived && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{t('complaints.archivedTag')}</span>}
              </div>
              <h4 className="break-words text-sm font-bold leading-snug text-slate-950"><Title t={t} item={item} /></h4>
              <p className="text-xs tabular-nums text-slate-600">{reportedLabel(t, item, locale)}</p>
            </div>
            {text.replace(/[\s.]+$/, '') !== shortTitle(text) && <p className="whitespace-pre-wrap break-words text-[13px] text-slate-800">{text}</p>}
            {item.photoPath && <StoredPhoto path={item.photoPath} read={readReclamationPhoto} label={t('complaints.reportPhoto')} />}
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h5 className="text-xs font-bold tabular-nums text-slate-700">{t('complaints.history', { count: (item.passages || []).length })}</h5>
              <PassageList t={t} locale={locale} passages={item.passages || []} readPhoto={readReclamationPhoto} />
            </div>
            {current
              ? <p className="text-xs font-semibold text-blue-700">{t('complaints.currentOne')}</p>
              : <button type="button" onClick={() => onOpen(item.firestoreId, archived)} className={CANCEL_BUTTON}>{t('complaints.openOne')}</button>}
          </article>
        );
      })}
    </Sheet>
  );
}
