import { MapPin } from 'lucide-react';
import { appointmentOf } from '../../utils/reclamations';
import { Sheet } from '../ui/Sheet';
import { availabilityOf, shortTitle } from '../../utils/reclamationText';
import { PassageList, Place, RdvBox, Title, UrgencyBadge } from './ReclamationParts';
import { PRIMARY, SECONDARY } from './reclamationStyle';

const LABEL = 'text-xs font-bold tabular-nums text-slate-700';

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
        const fullText = String(item.observation || '').trim();
        return (
          <article key={item.firestoreId} className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <h4 className="min-w-0 break-words text-base font-bold leading-snug text-slate-950"><Title t={t} item={item} /></h4>
              <UrgencyBadge t={t} item={item} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
              {teams.map(name => <span key={name} className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800">{name}</span>)}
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
            {!archived && <RdvBox t={t} locale={locale} rdv={appointmentOf(item, today)} />}
            {availability && (
              <div>
                <h5 className={LABEL}>{t('complaints.availability')}</h5>
                <p className="break-words text-sm text-slate-900">{availability}</p>
              </div>
            )}
            <div className="border-t border-slate-200 pt-3">
              <h5 className={`${LABEL} mb-2`}>{t('complaints.history', { count: (item.passages || []).length })}</h5>
              <PassageList t={t} locale={locale} passages={item.passages || []} />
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
