import assert from 'node:assert/strict';
import test from 'node:test';
import { availabilityOf, placeName, shortTitle } from './reclamationText.js';

test('titre court : première phrase, sans salutation ni tout-majuscules', () => {
  for (const [text, title] of [
    ["FUITE SOUS L'ÉVIER, JOINT À REMPLACER. L'EAU ATTEINT LE SOL.", "Fuite sous l'évier, joint à remplacer"],
    ['VMC TRÈS BRUYANTE DANS LES WC', 'VMC très bruyante dans les WC'],
    ['Bonjour, la porte frotte au sol. Merci', 'La porte frotte au sol'],
    ['peinture écaillée\nà revoir avec M. Exemple', 'Peinture écaillée'],
    ['Bât. B : fuite en toiture. Urgent.', 'Bât. B : fuite en toiture'],
    ['Fuite', 'Fuite'], ['WC HS', 'WC HS'], ['Porte de 2.5 m à changer', 'Porte de 2.5 m à changer'], ['', ''], [undefined, ''],
  ]) assert.equal(shortTitle(text), title);
});

test('titre court : coupé entre deux mots, jamais plus de 65 caractères', () => {
  const title = shortTitle("La porte palière frotte au sol et ne se referme plus correctement depuis la pose du parquet dans l'entrée");
  assert.equal(title, 'La porte palière frotte au sol et ne se referme plus…');
  assert.ok(shortTitle('x'.repeat(300)).length <= 65);
  assert.ok(shortTitle('mot '.repeat(100)).length <= 65);
});

test('disponibilité : phrase reprise du texte, sans fausse alerte', () => {
  assert.equal(availabilityOf('Fuite. Disponible tous les matins avant 11 h. Merci'), 'Disponible tous les matins avant 11 h.');
  assert.equal(availabilityOf('VMC bruyante\nDISPO après 17 h'), 'DISPO après 17 h');
  for (const text of ['Dispositif de sécurité cassé', 'Radiateur mal disposé', 'Service indisponible', '', null]) assert.equal(availabilityOf(text), '', String(text));
});

test('zone et lieu : affichés tels que saisis, sans mot ajouté', () => {
  for (const [building, apartment, name] of [['41', '128', '41 - 128'], [41, 128, '41 - 128'], ['', '41-128', '41-128'], ['Bâtiment A', 'LGT 12', 'Bâtiment A - LGT 12'], ['', undefined, '—']]) {
    assert.equal(placeName({ building, apartment }), name);
  }
});
