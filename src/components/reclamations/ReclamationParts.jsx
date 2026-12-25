import { CalendarClock, Camera, ClipboardSignature } from 'lucide-react';
import { quitusState } from '../../utils/reclamationQuitus';
import { urgencyOf } from '../../utils/reclamations';
import StoredPhoto from '../ui/StoredPhoto';
import { shortTitle } from '../../utils/reclamationText';
import { shortDate } from './reclamationLabels';
import { QUITUS_STYLES, STATUS_STYLES, URGENCY_STYLES } from './reclamationStyle';

const PASSAGE_KEYS = { Fait: 'complaints.statusDone', 'Occupant absent': 'complaints.absent', Réintervenir: 'complaints.revisit' };

// Urgence d'une réclamation, ou « Résolue » (`id` : section de la vue par urgence).
export function UrgencyBadge({ t, item, id }) {
  const { labelKey, badge, Icon } = URGENCY_STYLES[id || (item.status === 'Fait' ? 'Fait' : urgencyOf(item))];
  return <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${badge}`}><Icon className="h-3.5 w-3.5" aria-hidden="true" />{t(labelKey)}</span>;
}

// Avancement : en cours ou résolue.
export function StatusBadge({ t, item }) {
  const done = item.status === 'Fait';
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[done ? 'done' : 'open']}`}>{t(done ? 'complaints.statusDone' : 'complaints.statusOpen')}</span>;
}

// Statut du quitus lié ; rien sans quitus.
export function QuitusBadge({ t, item }) {
  const state = quitusState(item);
  if (state === 'none') return null;
  return <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${QUITUS_STYLES[state]}`}><ClipboardSignature className="h-3.5 w-3.5" aria-hidden="true" />{t(`complaints.quitus.${state}`)}</span>;
}

// Encart RDV d'une carte.
export function RdvBox({ t, locale, rdv, other = false }) {
  if (!rdv) return null;
  return (
    <div className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs ${rdv.late ? 'border-red-200 bg-red-50 text-red-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
      <CalendarClock className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0">
        <span className="block font-bold">{t(rdv.late ? 'complaints.rdvLate' : 'complaints.rdv')}{other && ` · ${t('complaints.rdvOther')}`}</span>
        <span className="block tabular-nums">{rdv.isToday ? t('common.today') : shortDate(rdv.date, locale)} · {rdv.time || t('complaints.noTime')}</span>
      </p>
    </div>
  );
}

// RDV d'une ligne : jour puis heure ; sans RDV, signale une disponibilité notée dans le texte.
export function RdvCell({ t, locale, rdv, hasAvailability }) {
  const SUB = 'text-xs text-slate-600 @4xl:block';
  if (!rdv) return hasAvailability
    ? <span className="text-sm text-slate-900">{t('complaints.noRdv')} <span className={SUB}>{t('complaints.availabilityNoted')}</span></span>
    : <span className="text-xs text-slate-600">{t('complaints.noRdv')}</span>;
  const { late, isToday, time, date } = rdv;
  return (
    <span className={`text-sm leading-tight tabular-nums ${late ? 'font-bold text-red-700' : isToday ? 'font-bold text-blue-700' : 'text-slate-900 @4xl:font-bold'}`}>
      {isToday ? t('common.today') : shortDate(date, locale)}{' '}
      <span className={late ? 'text-xs font-normal text-red-700 @4xl:block' : `font-normal ${SUB}`}>{late && `${t('complaints.rdvLateShort')} - `}{time || t('complaints.noTime')}</span>
    </span>
  );
}

// Zone en étiquette bleue, puis lieu : valeurs telles que saisies, sans mot ajouté.
export function Place({ item: { building, apartment }, className = '' }) {
  return (
    <span className={`flex min-w-0 flex-wrap items-center gap-2 font-bold leading-tight tabular-nums text-slate-950 ${className}`}>
      {building && <span className="max-w-full break-words rounded-md border border-slate-300 bg-slate-50 px-1.5 font-semibold text-slate-800">{building}</span>}
      <span className="min-w-0 max-w-full break-words">{apartment || (building ? '' : '—')}</span>
    </span>
  );
}

export const Title = ({ t, item }) => shortTitle(item.observation) || t('complaints.details');

// `readPhoto` : historique du lieu ouvert seulement. Ailleurs, une mention signale la photo sans la télécharger.
export function PassageList({ t, locale, passages, readPhoto }) {
  if (!passages.length) return <p className="text-xs text-slate-600">{t('complaints.noPassage')}</p>;
  return (
    <ol className="space-y-3">
      {passages.map((passage, index) => (
        <li key={`${passage.date}-${index}`} className="border-l-2 border-slate-300 pl-3 text-xs text-slate-700">
          <p>
            <span className="font-bold text-slate-900">{PASSAGE_KEYS[passage.status] ? t(PASSAGE_KEYS[passage.status]) : passage.status}</span>
            {passage.date && <span className="tabular-nums text-slate-600"> · {new Date(passage.date).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}</span>}
          </p>
          {passage.details && <p className="mt-0.5 whitespace-pre-wrap break-words">{passage.details}</p>}
          {passage.photoPath && (readPhoto
            ? <div className="my-1.5"><StoredPhoto path={passage.photoPath} read={readPhoto} label={t('complaints.photo')} /></div>
            : <p className="mt-0.5 flex items-center gap-1 text-slate-600"><Camera className="h-3.5 w-3.5" aria-hidden="true" />{t('complaints.photo')}</p>)}
          {passage.author && <p className="mt-0.5 text-slate-600">{t('complaints.createdBy')} {passage.author}</p>}
        </li>
      ))}
    </ol>
  );
}
