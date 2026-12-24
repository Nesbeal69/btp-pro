import assert from 'node:assert/strict';
import test from 'node:test';
import { DASHBOARD_WIDGETS } from '../../utils/dashboardLayout.js';
import { contrast } from '../../utils/wcagContrast.js';
import { PANEL, WIDGET_ICONS } from './widgetStyle.js';

test('calcul de contraste : noir sur blanc et valeurs repères', () => {
  assert.ok(contrast('slate-950', 'white') > 17);
  assert.ok(Math.abs(contrast('lime-700', 'white') - 4.8) < 0.3); // couleur de Tailwind, hors thème
});

test('chaque widget a son icône ; le panneau reste neutre, la couleur est réservée aux statuts', () => {
  assert.deepEqual(Object.keys(WIDGET_ICONS).sort(), DASHBOARD_WIDGETS.map(widget => widget.id).sort());
  assert.match(PANEL, /app-panel/);
  assert.doesNotMatch(PANEL, /gradient|linear|orange|amber|emerald|blue|indigo/);
});

test('WCAG AA : textes et boutons sur les fonds de l’application', () => {
  for (const [text, background] of [
    ['slate-500', 'app-surface'], ['slate-600', 'app-surface'], ['slate-500', 'slate-100'], ['slate-700', 'slate-200'],
    ['orange-800', 'orange-100'], ['orange-800', 'app-tint'], ['blue-700', 'app-surface'], ['blue-600', 'white'], ['blue-700', 'blue-50'], ['slate-600', 'slate-50'], ['slate-600', 'slate-100'], ['slate-700', 'blue-50'], ['blue-700', 'slate-100'], ['white', 'blue-600'], ['white', 'blue-700'], ['white', 'blue-800'], ['blue-600', 'blue-50'], ['blue-600', 'blue-100'], ['red-700', 'white'], ['red-700', 'red-50'], ['red-700', 'red-100'], ['slate-500', 'slate-50'], ['white', 'emerald-600'], ['white', 'red-600'], ['white', 'app-ink'],
  ]) assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background} = ${contrast(text, background).toFixed(2)}`);
});
