import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { contrast } from '../../utils/wcagContrast.js';
import { NO_TEAM_TONE, ROLE_BADGES, TEAM_TONES, initials, roleBadge, teamTones } from './workerStyle.js';

let server;
let WorkerCard;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  ({ default: WorkerCard } = await server.ssrLoadModule('/src/components/workers/WorkerCard.jsx'));
});
after(() => server?.close());

const readable = (text, background) => {
  const value = contrast(text, background);
  assert.ok(value >= 4.5, `${text} sur ${background} = ${value.toFixed(2)}`);
};

test('WCAG AA : barre latérale, statuts et étiquettes du thème', () => {
  for (const text of ['slate-950', 'slate-700', 'slate-600', 'blue-600']) for (const surface of ['white', 'slate-50', 'slate-100']) readable(text, surface);
  readable('amber-900', 'amber-200');
  readable('slate-950', 'slate-200');
  for (const status of ['emerald', 'red', 'amber', 'orange']) readable(`${status}-800`, `${status}-50`);
  readable('orange-800', 'orange-100');
  readable('amber-900', 'amber-100');
  readable('slate-600', 'app-surface');
  // Survol des boutons secondaires et des actions de ligne ; appui.
  for (const text of ['slate-950', 'slate-800', 'slate-600', 'blue-700', 'red-700']) for (const tint of ['app-tint', 'blue-100']) readable(text, tint);
  readable('emerald-800', 'white');
});

test('WCAG AA : initiales sur la couleur d’équipe, rôles et missions', () => {
  for (const tone of [...TEAM_TONES, NO_TEAM_TONE]) readable('white', tone.replace('bg-', ''));
  for (const badge of Object.values(ROLE_BADGES)) {
    const [, background, text] = /bg-(\S+) text-(\S+)/.exec(badge);
    readable(text, background);
  }
  readable('amber-900', 'amber-50');
  readable('red-700', 'red-50');
  readable('blue-700', 'amber-50');
  readable('blue-700', 'red-50');
});

test('une nouvelle équipe ne change pas la couleur des autres', () => {
  const one = { firestoreId: 'z', createdAt: '2026-01-01' };
  const two = { firestoreId: 'a', teamId: 'legacy-a', createdAt: '2026-02-01' };
  const before = teamTones([two, one]);
  const later = teamTones([{ firestoreId: 'b', createdAt: '2026-03-01' }, one, two]);
  for (const id of ['z', 'a', 'legacy-a']) assert.equal(later.get(id), before.get(id));
  assert.notEqual(before.get('z'), before.get('a'));
  assert.equal(before.get('a'), before.get('legacy-a'));
});

test('initiales et rôle inconnu', () => {
  assert.equal(initials({ firstName: 'Inès', name: 'marchand' }), 'IM');
  assert.equal(initials({}), '?');
  assert.equal(roleBadge('inconnu'), ROLE_BADGES.compagnon);
});

const render = props => renderToStaticMarkup(React.createElement(WorkerCard, {
  t: key => key, user: { firstName: 'Karim', name: 'Benali' }, roleKey: 'chef_equipe', roleLabel: 'Chef', expanded: false,
  onToggle: () => {}, detailsId: 'd', ...props,
}));

test('carte : appel direct si le numéro est visible, demande d’accès s’il est masqué', () => {
  const visible = render({ phone: '06 12 34 56 78', phoneLabel: '06 12 34 56 78' });
  assert.match(visible, /href="tel:0612345678"/);
  assert.doesNotMatch(visible, /workers\.requestPhone/);

  const hidden = render({ onRequestPhone: () => {} });
  assert.doesNotMatch(hidden, /tel:/);
  assert.match(hidden, /workers\.hiddenNumber/);
  assert.match(hidden, /workers\.requestPhone/);

  const missing = render({});
  assert.match(missing, /workers\.noPhone/);
  assert.doesNotMatch(missing, /workers\.requestPhone/);
});

test('carte : « Modifier » visible sans déplier, seulement si c’est autorisé', () => {
  assert.doesNotMatch(render({}), /common\.edit/);
  assert.match(render({ onEdit: () => {} }), /common\.edit/);
});

test('carte : gestion de mission seulement si elle est autorisée', () => {
  const mission = { type: 'interim', endAt: '2027-01-22', overdue: false };
  assert.doesNotMatch(render({ mission }), /access\.manageMission/);
  assert.match(render({ mission, onManageMission: () => {} }), /access\.manageMission/);
});
