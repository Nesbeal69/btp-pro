import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { contrast } from '../../utils/wcagContrast.js';

const root = new URL('../../', import.meta.url);

test('aucun bouton bleu ne reçoit une autre couleur de texte (un refus ou un retard utilise app-danger)', () => {
  const files = readdirSync(root, { recursive: true }).map(file => file.replaceAll('\\', '/')).filter(file => /\.(jsx|js)$/.test(file) && !file.endsWith('.test.js'));
  for (const file of files) {
    for (const line of readFileSync(new URL(file, root), 'utf8').split('\n')) {
      assert.ok(!/(app-key|app-cta|(SECONDARY|PRIMARY)(_BUTTON)?\})[^"`]*\btext-(red|amber|orange|emerald)-\d/.test(line), `${file} : ${line.trim().slice(0, 160)}`);
    }
  }
});

test('WCAG AA : boutons pleins, boutons à contour, menu actif et textes sur le fond de page', () => {
  for (const [text, background] of [['white', 'blue-600'], ['blue-600', 'white'], ['blue-600', 'blue-50'], ['blue-600', 'blue-100'], ['blue-600', 'app-tint'], ['red-700', 'white'], ['slate-600', 'app-surface'], ['slate-500', 'app-surface'], ['slate-600', 'app-head']]) {
    assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background}`);
  }
});
