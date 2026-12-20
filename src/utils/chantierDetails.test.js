import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  DETAIL_LIMITS, OPTIONAL_PUBLIC_FIELDS, PRIVATE_FIELDS, PROJECT_TYPES, PUBLIC_FIELDS,
  chantierDetailsFromProject, fieldErrors, parseChantierDetails, parseFirstTeam,
} from './chantierDetails.js';

const require = createRequire(import.meta.url);
const server = require('../../functions/chantierDetails.js');

const samples = [
  {},
  { name: '  Résidence  Démo ' },
  { name: 'A', city: 'x'.repeat(81), projectType: 'piscine' },
  { name: 'A', plannedStartDate: '2027-03-10', plannedEndDate: '2027-03-01' },
  { name: 'A', plannedStartDate: '2027-02-30', plannedEndDate: '2027-04-01', projectType: 'RENOVATION' },
  { name: 'x'.repeat(121), reference: 'r'.repeat(61), clientName: 'Client' },
];

test('la copie navigateur valide exactement comme le serveur', () => {
  assert.deepEqual([...PROJECT_TYPES], [...server.PROJECT_TYPES]);
  assert.deepEqual({ ...DETAIL_LIMITS }, { ...server.DETAIL_LIMITS });
  assert.deepEqual([...PUBLIC_FIELDS], [...server.PUBLIC_FIELDS]);
  assert.deepEqual([...PRIVATE_FIELDS], [...server.PRIVATE_FIELDS]);
  for (const sample of samples) {
    assert.deepEqual(parseChantierDetails(sample), server.parseChantierDetails(sample), JSON.stringify(sample));
  }
  for (const team of [undefined, null, { name: '' }, { name: ' Équipe ', specialty: 'p'.repeat(81) }]) {
    assert.deepEqual(parseFirstTeam(team), server.parseFirstTeam(team));
  }
});

test('erreurs par champ pour l’affichage', () => {
  assert.deepEqual(fieldErrors(['name:required', 'plannedEndDate:beforeStart', 'name:tooLong']), {
    name: 'required', plannedEndDate: 'beforeStart',
  });
  assert.deepEqual(fieldErrors(undefined), {});
});

test('un chantier existant sans informations donne un formulaire vide sauf le nom', () => {
  const values = chantierDetailsFromProject({ name: 'Ancien', code: 'CHT-OLD' });
  assert.equal(values.name, 'Ancien');
  assert.equal(values.city, '');
  assert.equal(values.clientName, '');
  assert.equal(chantierDetailsFromProject({ name: 'N', city: 'Lyon' }, { reference: 'R-1' }).reference, 'R-1');
});

test('nom d’export et notes du chantier : facultatifs, alignés avec le serveur, notes multilignes', () => {
  assert.deepEqual([...OPTIONAL_PUBLIC_FIELDS], [...server.OPTIONAL_PUBLIC_FIELDS]);
  const sample = { name: 'A', exportName: '  Groupement   Test ', notes: '  Accès  portail B \r\n\r\n\r\n\r\nHoraires : 7h30 – 16h30  ' };
  assert.deepEqual(parseChantierDetails(sample), server.parseChantierDetails(sample));
  const { values, errors } = parseChantierDetails(sample);
  assert.deepEqual(errors, []);
  assert.equal(values.exportName, 'Groupement Test');
  assert.equal(values.notes, 'Accès portail B\n\nHoraires : 7h30 – 16h30');
  assert.deepEqual(parseChantierDetails({ name: 'A', exportName: 'x'.repeat(121), notes: 'n'.repeat(1001) }).errors, ['exportName:tooLong', 'notes:tooLong']);
  assert.equal(parseChantierDetails({ name: 'A' }).values.exportName, '');
  const form = chantierDetailsFromProject({ name: 'A', exportName: 'Groupement', notes: 'Ligne 1\nLigne 2' });
  assert.equal(form.exportName, 'Groupement');
  assert.equal(form.notes, 'Ligne 1\nLigne 2');
  assert.equal(chantierDetailsFromProject({ name: 'A' }).notes, '');
});
