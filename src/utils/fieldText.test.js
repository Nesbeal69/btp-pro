import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isShouting, normalizeFieldText, toParagraphs } from './fieldText.js';

const note = '"EAU COULE TOUJOURS EN BAS DE LA COLONNE DANS WC MALGRE LES 2 INTERVENTIONS DEJA REALISES PAR GCC RECEMMENT" LOCATAIRE DISPONIBLE LE 14/12 JUSQUE 13H00 LE MATIN + LE 15/12 = TOUTE LA MATINEE + SI LE 16 + 17 + 18 = A VOIR mais contacter Demo pour avertir la locataire.';

test('texte en majuscules : casse normale, sigles, étage et heures conservés lisibles', () => {
  assert.equal(isShouting(note), true);
  assert.equal(isShouting('Fuite sous évier'), false);
  assert.equal(normalizeFieldText('FUITE SOUS EVIER. VMC BRUYANTE AU R+3 DEPUIS 13H00'), 'Fuite sous evier. VMC bruyante au R+3 depuis 13h00');
  // Les mots déjà en casse mixte (noms) sont gardés.
  assert.match(normalizeFieldText(note), /contacter Demo pour avertir/);
  assert.match(normalizeFieldText(note), /^"Eau coule toujours en bas de la colonne dans WC .* par GCC recemment"/);
});

test('texte déjà lisible ou vide : inchangé', () => {
  assert.equal(normalizeFieldText('Refixer tuyaux d’évacuation dans la cuisine'), 'Refixer tuyaux d’évacuation dans la cuisine');
  assert.equal(normalizeFieldText('  Joint   à refaire  '), 'Joint à refaire');
  assert.equal(normalizeFieldText(null), '');
  assert.equal(normalizeFieldText('OK WC'), 'OK WC');
});

test('paragraphes : texte complet, dans l’ordre, aéré', () => {
  const paragraphs = toParagraphs(note);
  assert.deepEqual(paragraphs, [
    '"Eau coule toujours en bas de la colonne dans WC malgre les 2 interventions deja realises par GCC recemment"',
    'Locataire disponible le 14/12 jusque 13h00 le matin + le 15/12 = toute la matinee + si le 16 + 17 + 18 = a voir mais contacter Demo pour avertir la locataire.',
  ]);
  // Rien n'est retiré : mêmes caractères, hors casse et espaces.
  const squash = value => value.toLowerCase().replace(/\s+/g, '');
  assert.equal(squash(paragraphs.join(' ')), squash(note));
  assert.deepEqual(toParagraphs('Ligne 1\nfuite. Deuxième phrase ici.'), ['Ligne 1', 'Fuite.', 'Deuxième phrase ici.']);
  assert.deepEqual(toParagraphs(''), []);
});
