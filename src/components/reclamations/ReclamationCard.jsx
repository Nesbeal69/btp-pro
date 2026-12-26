import { ChevronRight } from 'lucide-react';
import { firstDeletion } from '../../utils/archiveExpiry';
import { placeName } from '../../utils/reclamationText';
import DeletionCountdown from '../ui/DeletionCountdown';
import { PassageList, Place, QuitusBadge, RdvBox, Title, UrgencyBadge } from './ReclamationParts';
import { FOCUS } from '../ui/focus';
import { SECONDARY } from './reclamationStyle';

// `actions` : { canUpdate, onUpdate, canRestore, onRestore, onOpen }, déjà limitées aux droits réels.
function EntryActions({ t, entry, archived, actions, className = '' }) {
  const { lead } = entry;
  return (
    <div className={className}>
      {!archived && actions.canUpdate(lead) && (
        <button type="button" onClick={() => actions.onUpdate(lead)} className={`${SECONDARY} relative z-1 max-sm:ml-auto`}>{t('complaints.update')}</button>
      )}
      {archived && actions.canRestore && entry.items.length === 1 && (
        <button type="button" onClick={() => actions.onRestore(lead)} className={`${SECONDARY} relative z-1 max-sm:ml-auto`}>{t('complaints.restore')}</button>
      )}
      <button type="button" onClick={() => actions.onOpen(lead.firestoreId)} className={`${SECONDARY} max-sm:hidden`}>
        {t('complaints.details')}<span className="sr-only"> : {placeName(entry)}</span>
      </button>
    </div>
  );
}

// Téléphone : toucher la carte ouvre la fiche, où se trouve l'historique du lieu ; il ne reste qu'un bouton.
export function ReclamationCard({ t, locale, entry, archived, actions }) {
  const { lead, others, passages } = entry;
  const deletion = archived && firstDeletion(entry.items);
  const occupant = [entry.floor && t('complaints.floor', { name: entry.floor }), entry.clientName].filter(Boolean).join(' · ');
  return (
    <article data-entry={entry.key} className="relative flex min-w-0 flex-col gap-3 app-panel p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base"><Place item={entry} /></h3>
          {occupant && <p className="mt-1 break-words text-xs text-slate-600">{occupant}</p>}
        </div>
        <UrgencyBadge t={t} item={lead} />
      </div>
      <p className="line-clamp-2 break-words text-sm font-semibold text-slate-950 max-sm:hidden"><Title t={t} item={lead} /></p>
      <button type="button" onClick={() => actions.onOpen(lead.firestoreId)} className={`flex min-h-10 w-full items-center gap-2 text-left text-sm font-semibold text-slate-950 after:absolute after:inset-0 after:rounded-2xl sm:hidden ${FOCUS}`}>
        <span className="line-clamp-2 min-w-0 flex-1 break-words"><Title t={t} item={lead} /></span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
      </button>
      <div className="flex empty:hidden"><QuitusBadge t={t} item={lead} /></div>
      {others > 0 && <p className="text-xs tabular-nums text-slate-600">{t('complaints.more', { count: others })}</p>}
      {deletion && <p className="flex items-center gap-2 text-xs text-slate-700"><span aria-hidden="true">{t('complaints.columnDeletion')}</span><DeletionCountdown t={t} locale={locale} date={deletion} /></p>}
      {!archived && <RdvBox t={t} locale={locale} rdv={entry.rdv} other={entry.rdvOther} />}
      <details className="max-sm:hidden border-t border-slate-200 pt-1">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-xs font-bold text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600 md:min-h-8">
          <span aria-hidden="true" className="text-slate-500 transition-transform motion-reduce:transition-none [details[open]_&]:rotate-90">▸</span>
          <span className="tabular-nums">{t('complaints.history', { count: passages.length })}</span>
        </summary>
        <div className="pb-1 pt-2"><PassageList t={t} locale={locale} passages={passages} /></div>
      </details>
      <EntryActions t={t} entry={entry} archived={archived} actions={actions} className="mt-auto flex flex-wrap gap-2 empty:hidden" />
    </article>
  );
}
