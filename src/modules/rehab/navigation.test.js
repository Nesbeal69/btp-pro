import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let RehabModule;
let rehabHashId;
let QuitusCatalog;
let isRehabEnabled;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: RehabModule } = await server.ssrLoadModule('/src/modules/rehab/RehabModule.tsx'));
  ({ rehabHashId } = await server.ssrLoadModule('/src/modules/rehab/navigation.ts'));
  ({ default: QuitusCatalog } = await server.ssrLoadModule('/src/modules/rehab/QuitusCatalogView.tsx'));
  ({ isRehabEnabled } = await server.ssrLoadModule('/src/modules/rehab/featureFlag.ts'));
});

test('le catalogue affiche les formulaires sans exposer les logements et réserve leur gestion aux habilités', () => {
  const logement = { id: 'a', batiment: 'Bâtiment secret', cage: '', etage: '1', numero: '731', locataire: 'Locataire test', taches: [{ id: 't', titre: 'Pose', type: 'standard', sousEtapes: [], faite: false }] };
  const props = { models: [{ id: 'm', nom: 'Formulaire test', sections: [] }], logements: [logement], initialStatus: '', ctx: { chantier: 'test', operateur: 'Test' }, onOpen() {}, onOpenQuitus() {}, onSave() {}, onDelete() {} };
  const terrain = renderToStaticMarkup(React.createElement(QuitusCatalog, { ...props, canManage: false }));
  assert.match(terrain, /Formulaire test/);
  assert.match(terrain, /Ouvrir \/ Bâtiments/);
  assert.doesNotMatch(terrain, /Logement 731|Bâtiment secret|Locataire test|Créer un formulaire|Dupliquer|Modifier/);
  const gestionnaire = renderToStaticMarkup(React.createElement(QuitusCatalog, { ...props, canManage: true }));
  assert.match(gestionnaire, /Créer un formulaire/);
  assert.match(gestionnaire, /Dupliquer/);
  assert.match(gestionnaire, /Modifier/);
  assert.doesNotMatch(gestionnaire, /Logement 731/);
});

after(async () => { await server?.close(); });

test('Vite résout le catalogue React et expose son export par défaut', async () => {
  const transformed = await server.transformRequest('/src/modules/rehab/RehabModule.tsx');
  assert.match(transformed.code, /\/src\/modules\/rehab\/QuitusCatalogView\.tsx/);
  assert.equal(typeof QuitusCatalog, 'function');
});

test('reconnaît uniquement le paramètre QR et décode son identifiant', () => {
  assert.equal(rehabHashId('#rehab=log%2F123&autre=1'), 'log/123');
  assert.equal(rehabHashId('#autre=1&rehab=123'), '123');
  assert.equal(rehabHashId('#notrehab=123'), null);
  assert.equal(rehabHashId('#rehab='), null);
});

test('réserve Réhab au compte Firebase désigné, même pour les autres administrateurs', () => {
  assert.equal(isRehabEnabled({ uid: 'FKVFRhISFZNJ33Ohz5OIAjUWGKj2' }), true);
  assert.equal(isRehabEnabled({ uid: 'autre', role: 'admin', email: 'admin@example.test' }), false);
  assert.equal(isRehabEnabled({ role: 'admin' }), false);
  assert.equal(isRehabEnabled(null), false);
});

test('accueille sans afficher les logements et ouvre directement un QR existant', () => {
  const logements = Array.from({ length: 197 }, (_, index) => ({
    id: `id-${index}`, batiment: 'A', cage: '', etage: '1', numero: String(index),
    typologie: '', locataire: '', telephone: '', consignes: '', taches: [],
  }));
  const previousWindow = globalThis.window;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  globalThis.window = { location: { hash: '', origin: 'https://test.example', pathname: '/', search: '' } };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => key === 'rehab:test' ? JSON.stringify(logements) : null } });
  try {
    const render = () => renderToStaticMarkup(React.createElement(RehabModule, { chantier: 'test', operateur: 'Test' }));
    const accueil = render();
    assert.match(accueil, /Vue d’ensemble/);
    assert.match(accueil, /Parcourir le parc logements/);
    assert.doesNotMatch(accueil, /placeholder="N°|Logement 196/);
    globalThis.window.location.hash = '#rehab=id-196';
    const fiche = render();
    assert.match(fiche, /Logement 196/);
    assert.doesNotMatch(fiche, /Parcourir le parc logements/);
    globalThis.window.location.hash = '#rehab=absent';
    assert.match(render(), /Logement introuvable/);
  } finally {
    globalThis.window = previousWindow;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});

test('le raccourci quitus annonce le filtre à signer dans le catalogue', () => {
  const logement = { id: 'a', batiment: 'A', cage: '', etage: '1', numero: '1', locataire: '', taches: [
    { id: 'a', titre: 'Tâche à signer', type: 'standard', sousEtapes: [], faite: false },
    { id: 'b', titre: 'Tâche déjà signée', type: 'standard', sousEtapes: [], faite: false, quitus: { signePar: 'Test', date: '2026-01-01' } },
  ] };
  const html = renderToStaticMarkup(React.createElement(QuitusCatalog, { models: [], logements: [logement], canManage: false, onSave() {}, onDelete() {}, onOpen() {}, onOpenQuitus() {}, ctx: { chantier: 'test', operateur: 'Test' }, initialStatus: 'a-signer' }));
  assert.match(html, /Filtre actif dans les bâtiments : quitus à signer/);
  assert.doesNotMatch(html, /Tâche à signer|Signé le/);
});
