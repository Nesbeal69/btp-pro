import { CONDITIONS, EVENT_TYPES, HOLDER_KINDS } from './equipmentModel';

export const CONDITION_STYLES = {
  [CONDITIONS.OK]: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  [CONDITIONS.BROKEN]: 'border-red-200 bg-red-50 text-red-700',
  [CONDITIONS.REPAIR]: 'border-amber-200 bg-amber-50 text-amber-800',
  [CONDITIONS.MISSING]: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800',
};

/** Libellé lisible du détenteur (personne, équipe ou dépôt). */
export function holderLabel(t, holder) {
  if (!holder || holder.kind === HOLDER_KINDS.DEPOT) return t('tools.holder.depot');
  if (holder.kind === HOLDER_KINDS.TEAM) return t('tools.holder.team', { name: holder.teamName || holder.teamId });
  return holder.name || t('tools.holder.unknownMember');
}

export function holderTeamLabel(t, holder) {
  if (holder?.kind !== HOLDER_KINDS.MEMBER || !holder.teamId) return '';
  return t('tools.holder.team', { name: holder.teamName || holder.teamId });
}

export function formatEventDate(time, locale) {
  if (!time) return '';
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** Détail d'une modification de fiche (« Marque : BOSCH → Bosch »). */
export function describeChange(t, change) {
  if (change.field === 'photo') {
    if (!change.from) return t('tools.change.photoAdded');
    if (!change.to) return t('tools.change.photoRemoved');
    return t('tools.change.photoReplaced');
  }
  return t('tools.change.line', {
    field: t(`tools.change.field.${change.field}`),
    from: change.from || t('tools.change.empty'),
    to: change.to || t('tools.change.empty'),
  });
}

/** Texte d'une entrée d'historique : les anciennes notes sont affichées telles qu'enregistrées. */
export function describeEvent(t, entry) {
  const from = entry.from || t('tools.holder.depot');
  const to = entry.to || t('tools.holder.depot');
  switch (entry.type) {
    case EVENT_TYPES.CREATED: return t('tools.event.created', { to });
    case EVENT_TYPES.ASSIGNED: return t('tools.event.assigned', { from, to });
    case EVENT_TYPES.RETURNED: return t('tools.event.returned', { from });
    case EVENT_TYPES.CONDITION: return t('tools.event.condition', { condition: t(`tools.condition.${entry.condition || CONDITIONS.OK}`) });
    case EVENT_TYPES.NOTE: return t('tools.event.note');
    case EVENT_TYPES.EDITED: return Array.isArray(entry.changes) && entry.changes.length > 0
      ? t('tools.event.editedFields', { fields: entry.changes.map(change => t(`tools.change.field.${change.field}`)).join(', ') })
      : t('tools.event.edited');
    case EVENT_TYPES.ARCHIVED: return t('tools.event.archived');
    case EVENT_TYPES.RESTORED: return t('tools.event.restored');
    // Transfert entre chantiers / dépôt de l'entreprise (Cloud Function transferEquipment).
    case 'transfer': return t('tools.event.transferred', {
      from: entry.from === 'depot' ? t('dataScope.depot') : entry.from,
      to: entry.to === 'depot' ? t('dataScope.depot') : entry.to,
    });
    // Prêt temporaire et retour (Cloud Functions lendEquipment / returnEquipment).
    case 'loan': return t('tools.event.loan', { from: entry.from, to: entry.to });
    case 'loanReturn': return t('tools.event.loanReturn', { from: entry.from, to: entry.to });
    default: return entry.text || t('tools.event.legacy');
  }
}
