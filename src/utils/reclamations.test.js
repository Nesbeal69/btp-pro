import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_DISPLAY, appointmentOf, groupByUnit, parseDisplay, reclamationCounts, reclamationSections } from './reclamations.js';

const today = '2026-12-23';
const rec = (firestoreId, building, apartment, extra = {}) => ({
  firestoreId, building, apartment, urgency: 'Normal', status: 'À faire', observation: `obs ${firestoreId}`, createdAt: '2026-12-01T08:00:00.000Z', passages: [], ...extra,
});
const rdv = (rdvDate, rdvTime = '09:00') => ({ hasRdv: true, rdvDate, rdvTime });
const list = [
  rec('joint', 'B', '12', { ...rdv('2026-12-24'), passages: [{ date: '2026-12-02', status: 'Réintervenir' }] }),
  rec('fuite', 'B', '12', { urgency: 'Critique', clientName: 'Mme Exemple', passages: [{ date: '2026-12-05', status: 'Occupant absent' }] }),
  rec('ancien', 'B', '12', { urgency: 'Critique', status: 'Fait', ...rdv(today) }),
  rec('froid', 'C', '21', { urgency: 'Urgent', ...rdv('2026-12-20') }),
  rec('porte', 'A', 304, { urgency: 'Urgent', createdAt: '2026-12-10T08:00:00.000Z', ...rdv(today, '14:00') }),
  rec('regle', 'A', '7', { status: 'Fait' }),
];
const ids = sections => sections.map(section => [section.id, section.entries.map(entry => entry.lead.firestoreId)]);

test('par lieu : une entrée par lieu, la plus urgente en tête, historique cumulé et trié', () => {
  const units = groupByUnit(list, { today });
  assert.equal(units.length, 4);
  const [unit] = units;
  assert.deepEqual(unit.items.map(item => item.firestoreId), ['fuite', 'joint', 'ancien']);
  assert.equal(unit.others, 1); // la résolue ne compte pas parmi les autres en cours
  assert.equal(unit.clientName, 'Mme Exemple');
  assert.deepEqual(unit.passages.map(passage => passage.status), ['Occupant absent', 'Réintervenir']);
  // Le RDV d'une autre réclamation du lieu reste visible, et signalé comme tel.
  assert.deepEqual([unit.rdv.date, unit.rdvOther], ['2026-12-24', true]);
});

test('filtres : en cours, résolues, tous ; tri par urgence puis par date', () => {
  assert.deepEqual(ids(reclamationSections(list, { today })), [['all', ['fuite', 'porte', 'froid']]]);
  assert.deepEqual(ids(reclamationSections(list, { today, status: 'Fait' })), [['all', ['regle']]]);
  assert.deepEqual(ids(reclamationSections(list, { today, status: 'all' })), [['all', ['fuite', 'porte', 'froid', 'regle']]]);
});

test('par urgence : une entrée par réclamation, résolues à part, sections vides absentes', () => {
  const options = { today, grouping: 'urgency' };
  assert.deepEqual(ids(reclamationSections(list, options)), [['Critique', ['fuite']], ['Urgent', ['porte', 'froid']], ['Normal', ['joint']]]);
  assert.deepEqual(ids(reclamationSections(list, { ...options, status: 'Fait' })), [['Fait', ['ancien', 'regle']]]);
  assert.equal(reclamationSections(list, { ...options, status: 'all' }).at(-1).id, 'Fait');
  assert.equal(reclamationSections(list, options)[0].entries[0].others, 0);
  assert.deepEqual(ids(reclamationSections([rec('x', '', '', { urgency: 'inconnue' })], options)), [['Normal', ['x']]]);
});

test('recherche : lieu, étage, nom ou texte, même si le numéro n’est pas une chaîne', () => {
  const find = (query, grouping) => reclamationSections(list, { today, query, grouping }).flatMap(section => section.entries.map(entry => entry.lead.firestoreId));
  assert.deepEqual(find(' 304 '), ['porte']);
  assert.deepEqual(find('exemple'), ['fuite']);
  assert.deepEqual(find('OBS JOINT'), ['fuite']); // le lieu entier est trouvé
  assert.deepEqual(find('OBS JOINT', 'urgency'), ['joint']);
  assert.deepEqual(find('zzz'), []);
});

test('archives : toujours par lieu, de la plus récente à la plus ancienne, sans filtre de statut', () => {
  const archived = [rec('a', 'A', '1', { archivedAt: '2026-12-01' }), rec('b', 'A', '2', { archivedAt: '2026-12-09', status: 'Fait' })];
  assert.deepEqual(ids(reclamationSections(archived, { today, grouping: 'urgency', archived: true })), [['all', ['b', 'a']]]);
});

test('compteurs : résolues exclues ; RDV du jour, en retard, sans date', () => {
  assert.deepEqual(reclamationCounts(list, today), { critical: 1, open: 4, rdvToday: 1 });
  assert.deepEqual(reclamationCounts(undefined, today), { critical: 0, open: 0, rdvToday: 0 });
  assert.deepEqual(appointmentOf(list[3], today), { date: '2026-12-20', time: '09:00', isToday: false, late: true });
  assert.equal(appointmentOf(list[2], today), null);
  assert.equal(appointmentOf(rec('x', 'A', '1', { hasRdv: true, rdvDate: '' }), today), null);
});

test('choix d’affichage : par lieu et en cartes par défaut, contenu invalide ignoré', () => {
  for (const raw of [null, '', '{', '"x"', '{"grouping":"x","layout":1}']) assert.deepEqual(parseDisplay(raw), DEFAULT_DISPLAY, String(raw));
  assert.equal(DEFAULT_DISPLAY.layout, 'list');
  assert.deepEqual(parseDisplay('{"grouping":"unit","layout":"cards"}'), { grouping: 'unit', layout: 'cards' });
  assert.deepEqual(parseDisplay('{"grouping":"urgency","layout":"list"}'), { grouping: 'urgency', layout: 'list' });
});
