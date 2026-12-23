import assert from 'node:assert/strict';
import test from 'node:test';
import { DASHBOARD_WIDGETS } from '../../utils/dashboardLayout.js';
import { contrast, gradientStops, luminance } from '../../utils/wcagContrast.js';
import { WIDGET_STYLES } from './widgetStyle.js';

test('calcul de contraste : noir sur blanc et valeurs repères', () => {
  assert.ok(contrast('slate-950', 'white') > 17);
  assert.ok(Math.abs(contrast('red-700', 'white') - 6.42) < 0.1);
});

test('chaque widget a son icône et sa couleur, liée à son module', () => {
  assert.deepEqual(Object.keys(WIDGET_STYLES).sort(), DASHBOARD_WIDGETS.map(widget => widget.id).sort());
  assert.match(WIDGET_STYLES.requestsPending.surface, /orange-100/);
  assert.match(WIDGET_STYLES.hoursWeek.mark, /indigo/);
  assert.match(WIDGET_STYLES.fieldTeam.mark, /emerald/);
  for (const id of ['reclamationsOpen', 'today', 'planning', 'activity']) {
    assert.doesNotMatch(WIDGET_STYLES[id].surface + WIDGET_STYLES[id].panel, /orange|amber|emerald|green/, id);
  }
});

test('WCAG AA : textes lisibles sur chaque fond pastel, icônes distinctes', () => {
  for (const [id, { surface, panel, icon }] of Object.entries(WIDGET_STYLES)) {
    assert.match(panel, /bg-white/, id);
    const backgrounds = [...gradientStops(surface), 'white'];
    assert.equal(backgrounds.length, 3, id);
    for (const background of backgrounds) {
      for (const text of ['slate-950', 'slate-700', 'slate-600']) {
        assert.ok(contrast(text, background) >= 4.5, `${id} : ${text} sur ${background} = ${contrast(text, background).toFixed(2)}`);
      }
      assert.ok(luminance(background) > 0.75, `${id} : ${background} n’est pas un pastel léger`);
    }
    assert.ok(contrast(icon.replace('text-', ''), 'white') >= 4.5, `${id} : icône`);
  }
});

test('WCAG AA : textes et boutons sur les fonds de l’application', () => {
  for (const [text, background] of [
    ['slate-500', 'app-surface'], ['slate-600', 'app-surface'], ['slate-500', 'slate-100'], ['slate-700', 'slate-200'],
    ['blue-700', 'app-surface'], ['blue-600', 'white'], ['blue-800', 'indigo-100'], ['white', 'blue-600'], ['white', 'indigo-600'], ['white', 'app-ink'],
  ]) assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background} = ${contrast(text, background).toFixed(2)}`);
});
