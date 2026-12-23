// Données des widgets de l'accueil, dérivées des lectures déjà en place (aucune requête ici).
import { STATES, DAY_TYPES, summarizeWeek } from '../components/pointage/pointageModel.js';
import { isoWeekDates, isoWeekOf } from './isoWeek.js';
import { isWorkingDate } from './workSchedule.js';

// Heures de la semaine en cours, avec les mêmes règles que l'onglet Pointage (journées refusées exclues,
// une seule fiche par personne et par jour). workerKeys : limite aux effectifs affichés dans cet onglet.
// Un jour non travaillé n'apparaît que si des heures y sont pointées.
export function buildWeekHours(records, { today, workerKeys = null, schedule = null }) {
  const { year, week } = isoWeekOf(today);
  const dates = isoWeekDates(year, week);
  const allowed = workerKeys && new Set(workerKeys);
  const byWorker = new Map();
  (records || []).forEach(record => {
    const key = String(record.userId ?? '');
    if (allowed && !allowed.has(key)) return;
    if (!byWorker.has(key)) byWorker.set(key, []);
    byWorker.get(key).push(record);
  });
  const hours = dates.map(() => 0);
  byWorker.forEach(list => summarizeWeek(list, dates, today, schedule).days.forEach(({ record }, index) => {
    if (record?.dayType === DAY_TYPES.PRESENT && record.state !== STATES.REJECTED) hours[index] += record.hours;
  }));
  const days = dates
    .map((date, index) => ({ date, hours: hours[index], isToday: date === today }))
    .filter(day => day.hours > 0 || isWorkingDate(schedule, day.date));
  return { days, total: hours.reduce((sum, value) => sum + value, 0) };
}

// Prochains RDV des réclamations en cours, aujourd'hui compris, du plus proche au plus lointain.
// reclamations : liste déjà chargée et limitée au périmètre du rôle.
export function buildReclamationAppointments(reclamations, { today, limit = 3 }) {
  const dated = (reclamations || []).filter(item => item.hasRdv && item.rdvDate && item.status !== 'Fait');
  const upcoming = dated
    .filter(item => item.rdvDate >= today)
    .sort((a, b) => a.rdvDate.localeCompare(b.rdvDate) || (a.rdvTime || '').localeCompare(b.rdvTime || ''));
  return {
    items: upcoming.slice(0, limit).map(item => ({
      id: item.firestoreId, date: item.rdvDate, isToday: item.rdvDate === today, time: item.rdvTime || '',
      building: String(item.building || '').trim(), apartment: String(item.apartment || '').trim(),
      summary: String(item.observation || '').trim().replace(/\s+/g, ' '),
    })),
    more: Math.max(0, upcoming.length - limit),
    overdue: dated.length - upcoming.length,
  };
}

const ROLE_ORDER = ['admin', 'chef_equipe', 'compagnon', 'compagnon_interimaire'];

// Équipe terrain : rôles de terrain du chantier (teamId : seulement cette équipe), responsables d'abord.
export function buildFieldTeam(roster, { teamId = null, locale = 'fr-FR' } = {}) {
  const rank = role => { const index = ROLE_ORDER.indexOf(role); return index < 0 ? ROLE_ORDER.length : index; };
  return (roster || [])
    .filter(member => member.isFieldWorker && (!teamId || member.teamId === teamId))
    .map(member => {
      const first = String(member.firstName || '').trim();
      const last = String(member.name || '').trim();
      return {
        uid: String(member.uid || member.firestoreId || ''),
        name: `${first} ${last}`.trim() || '—',
        initials: `${first.charAt(0)}${last.charAt(0)}`.toLocaleUpperCase(locale) || '—',
        role: member.chantierRole === 'admin' ? 'admin' : member.terrainRole || '',
        teamId: member.teamId || null,
      };
    })
    .sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name, locale));
}
