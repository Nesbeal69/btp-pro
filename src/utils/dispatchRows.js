// Lignes du tableau de régulation (Planning). Une ligne décrit un travail à faire, d'où qu'il vienne :
// aujourd'hui une feuille de route (`kind: 'plan'`), demain un ordre de travail (`kind: 'workOrder'`).
// Le tableau ne lit que cette forme ; chaque ligne garde son propre `projectCode` et l'objet d'origine (`source`),
// ce qui suffit à une vue multi-chantiers ou « Ma journée » sans changer le chantier actif.
import { planRecipientName } from './planningAssignments.js';

const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
const LOCATION = /^(?:zone|b[âa]t(?:iment)?\.?|lgt|logt?\.?|logement|lieu|appt?\.?|appartement|[ée]tage|hall|cage|villa|maison)\b.*\d/i;
const SPLIT = /^(.{1,60}?)(?:\s+[-–—]\s+|\s*:\s+)(.+)$/;

// « Zone 15, lieu 361 - Pose des nourrices » → lieu et travail, pour deux colonnes distinctes.
// Affichage seulement : sans lieu reconnaissable, le titre reste entier dans la consigne.
export function splitTaskTitle(title) {
  const text = clean(title);
  const match = SPLIT.exec(text);
  if (match && /\d/.test(match[1])) return { place: match[1], work: match[2] };
  if (!match && text.length <= 40 && LOCATION.test(text)) return { place: text, work: '' };
  return { place: '', work: text };
}

export function planRow(plan, { fallbackTime = () => '' } = {}) {
  const tasks = Array.isArray(plan.tasksList) && plan.tasksList.length ? plan.tasksList : [plan];
  return {
    key: plan.firestoreId || plan.assignmentGroupId,
    kind: 'plan',
    projectCode: plan.projectCode || '',
    date: plan.date || '',
    teamId: plan.teamId || '',
    people: planRecipientName(plan),
    tasks: tasks.map(task => ({
      ...splitTaskTitle(task.title),
      title: clean(task.title),
      description: String(task.description || '').trim(),
      slotType: task.slotType || '',
      time: task.timeLabel || (task === plan ? fallbackTime(plan.date) : ''),
      category: clean(task.category),
      color: task.color,
    })),
    files: Array.isArray(plan.files) ? plan.files : [],
    source: plan,
  };
}

const normalize = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Chaque mot cherché doit être présent dans la feuille (personnes, lieu, lot, consigne ou nom de PDF).
export function searchRows(rows, query, teamNames = new Map()) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter(row => {
    const text = normalize([
      row.people, teamNames.get(row.teamId), row.date,
      ...row.tasks.flatMap(task => [task.title, task.description, task.category, task.time]),
      ...row.files.map(file => file?.name),
    ].filter(Boolean).join(' '));
    return words.every(word => text.includes(word));
  });
}

export const rowCounts = rows => ({
  sheets: rows.length,
  tasks: rows.reduce((sum, row) => sum + row.tasks.length, 0),
  days: new Set(rows.map(row => row.date).filter(Boolean)).size,
  files: rows.reduce((sum, row) => sum + row.files.length, 0),
});
