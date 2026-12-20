import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let EquipmentModeGate;
let rememberEquipmentSetup;
let EquipmentOnboarding;
let mode;
let translations;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: EquipmentModeGate } = await server.ssrLoadModule('/src/components/equipment/EquipmentModeGate.jsx'));
  ({ default: EquipmentOnboarding } = await server.ssrLoadModule('/src/components/equipment/EquipmentOnboarding.jsx'));
  mode = await server.ssrLoadModule('/src/components/equipment/equipmentMode.js');
  ({ rememberEquipmentSetup } = mode);
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
});
after(async () => { await server.close(); });

const t = key => key;
const call = () => new Promise(() => {});
const setup = extra => ({ projectCode: 'CHT-A', companyId: 'co-x', canSteer: true, canChooseMode: false, mode: 'project', effectiveMode: 'project', source: 'company', needsOnboarding: false, ...extra });
const gate = (projectCode, enabled = true) => renderToStaticMarkup(React.createElement(
  EquipmentModeGate, { t, projectCode, call, enabled }, React.createElement('div', { id: 'tab' }, 'tab'),
));

test('écran à afficher : onboarding, bandeaux de pilotage, rien pour le compagnon', () => {
  assert.equal(mode.setupNotice(null), null);
  assert.equal(mode.setupNotice(setup({ mode: null, source: 'pending', needsOnboarding: true, canChooseMode: true })), 'onboarding');
  assert.equal(mode.setupNotice(setup({ mode: null, source: 'pending' })), 'pending');
  assert.equal(mode.setupNotice(setup({ companyId: null, source: 'legacy' })), 'legacy');
  assert.equal(mode.setupNotice(setup({ mode: 'assignee' })), 'assigneeSaved');
  assert.equal(mode.setupNotice(setup()), null);
  for (const source of ['legacy', 'pending']) assert.equal(mode.setupNotice(setup({ canSteer: false, mode: null, source })), null);
  assert.equal(mode.modeErrorKey({ details: { reason: 'not-company-admin' } }), 'tools.mode.errors.notCompanyAdmin');
  assert.equal(mode.modeErrorKey(new Error('x')), 'tools.mode.errors.generic');
  assert.deepEqual(mode.applyChosenMode(setup({ mode: null, needsOnboarding: true }), { mode: 'assignee' }),
    setup({ mode: 'assignee', effectiveMode: 'assignee', source: 'company', needsOnboarding: false }));
  assert.equal(mode.equipmentModesEnabled({ VITE_EQUIPMENT_MODES: 'on' }), true);
  assert.equal(mode.equipmentModesEnabled({}), false);
});

test('onboarding : deux modes, « par chantier » présélectionné, valider ou décider plus tard', () => {
  const html = renderToStaticMarkup(React.createElement(EquipmentOnboarding, { t, onChoose() {}, onLater() {} }));
  assert.match(html, /tools\.mode\.onboarding\.title/);
  assert.match(html, /role="radio" aria-checked="true" data-mode="project"/);
  assert.match(html, /role="radio" aria-checked="false" data-mode="assignee"/);
  assert.match(html, /tools\.mode\.onboarding\.confirm/);
  assert.match(html, /tools\.mode\.onboarding\.later/);
});

test('passerelle : désactivée ou en chargement, l\'onglet s\'affiche comme aujourd\'hui', () => {
  rememberEquipmentSetup('CHT-OFF', setup({ mode: null, source: 'pending', needsOnboarding: true }));
  assert.equal(gate('CHT-OFF', false), '<div id="tab">tab</div>');
  assert.equal(gate('CHT-LOADING'), '<div id="tab">tab</div>');
});

test('passerelle : onboarding à la place de l\'onglet pour l\'administrateur, bandeaux sinon', () => {
  rememberEquipmentSetup('CHT-ADMIN', setup({ mode: null, source: 'pending', needsOnboarding: true, canChooseMode: true }));
  const admin = gate('CHT-ADMIN');
  assert.match(admin, /tools\.mode\.onboarding\.title/);
  assert.doesNotMatch(admin, /id="tab"/);

  rememberEquipmentSetup('CHT-PENDING', setup({ mode: null, source: 'pending' }));
  assert.match(gate('CHT-PENDING'), /data-notice="pending".*id="tab"/s);
  rememberEquipmentSetup('CHT-LEGACY', setup({ companyId: null, source: 'legacy' }));
  assert.match(gate('CHT-LEGACY'), /tools\.mode\.notice\.legacy/);
  rememberEquipmentSetup('CHT-WORKER', setup({ canSteer: false, mode: null, source: 'pending' }));
  assert.equal(gate('CHT-WORKER'), '<div id="tab">tab</div>');
  rememberEquipmentSetup('CHT-SET', setup());
  assert.equal(gate('CHT-SET'), '<div id="tab">tab</div>');
});

test('traductions tools.mode complètes en FR / EN / PT / RO', () => {
  const leaves = (node, prefix = '') => Object.entries(node).flatMap(([key, value]) => (
    value && typeof value === 'object' ? leaves(value, `${prefix}${key}.`) : [`${prefix}${key}`]
  ));
  const reference = leaves(translations.fr.tools.mode).sort();
  assert.ok(reference.length >= 15);
  for (const language of ['en', 'pt', 'ro']) {
    assert.deepEqual(leaves(translations[language].tools.mode).sort(), reference, language);
    for (const key of reference) {
      const value = key.split('.').reduce((node, part) => node[part], translations[language].tools.mode);
      assert.ok(String(value).trim(), `${language}: ${key}`);
    }
  }
});
