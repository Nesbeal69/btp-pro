import assert from 'node:assert/strict';
import test from 'node:test';
import { DASHBOARD_WIDGETS } from '../../utils/dashboardLayout.js';
import { contrast, gradientStops, luminance } from '../../utils/wcagContrast.js';
import { WIDGET_STYLES } from './widgetStyle.js';

test('calcul de contraste : noir sur blanc et valeurs repères', () => {
  assert.ok(contrast('slate-950', 'white') > 19);
  assert.ok(Math.abs(contrast('slate-500', 'white') - 4.76) < 0.1);
});

test('chaque widget a son icône et sa couleur, liée à son module', () => {
  assert.deepEqual(Object.keys(WIDGET_STYLES).sort(), DASHBOARD_WIDGETS.map(widget => widget.id).sort());
  assert.match(WIDGET_STYLES.requestsPending.surface, /orange-100/);
  for (const id of ['hoursWeek', 'fieldTeam']) assert.match(WIDGET_STYLES[id].panel, /emerald-50/, id);
  for (const id of ['reclamationsOpen', 'today', 'planning', 'activity']) {
    assert.doesNotMatch(WIDGET_STYLES[id].surface + WIDGET_STYLES[id].panel, /orange|amber|emerald|green/, id);
  }
});

test('WCAG AA : textes lisibles sur chaque fond pastel, icônes distinctes', () => {
  for (const [id, { surface, panel, icon }] of Object.entries(WIDGET_STYLES)) {
    const backgrounds = [...gradientStops(surface), ...gradientStops(panel)];
    assert.equal(backgrounds.length, 4, id);
    for (const background of backgrounds) {
      for (const text of ['slate-950', 'slate-700', 'slate-600']) {
        assert.ok(contrast(text, background) >= 4.5, `${id} : ${text} sur ${background} = ${contrast(text, background).toFixed(2)}`);
      }
      assert.ok(luminance(background) > 0.75, `${id} : ${background} n’est pas un pastel léger`);
    }
    assert.ok(contrast(icon.replace('text-', ''), 'white') >= 4.5, `${id} : icône`);
  }
});
