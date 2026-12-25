import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let model;
let tab;
let pdf;
let table;
let field;
let translations;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  model = await server.ssrLoadModule('/src/components/quitus/quitusModel.js');
  tab = await server.ssrLoadModule('/src/components/quitus/QuitusTab.jsx');
  table = await server.ssrLoadModule('/src/components/quitus/QuitusTable.jsx');
  field = (await server.ssrLoadModule('/src/components/quitus/QuitusField.jsx')).default;
  pdf = await server.ssrLoadModule('/src/components/quitus/quitusPdf.js');
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const noop = () => {};
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const lookup = language => key => key.split('.').reduce((value, part) => value?.[part], translations[language]);
const sections = () => [
  { id: 's1', title: 'A', fields: ['a', 'b', 'c'].map(id => ({ id, type: 'text', label: id, required: false })) },
  { id: 's2', title: 'B', fields: [] },
];
const order = value => value.map(section => section.fields.map(item => item.id).join(''));

test('traductions : mêmes clés dans les 4 langues, modèles et types compris', () => {
  const keys = (value, prefix = '') => Object.entries(value).flatMap(([key, entry]) => (typeof entry === 'string' ? [prefix + key] : keys(entry, `${prefix}${key}.`)));
  const expected = keys(translations.fr.quitus);
  for (const language of ['fr', 'en', 'pt', 'ro']) {
    assert.deepEqual(keys(translations[language].quitus), expected, language);
    assert.ok(translations[language].nav.quitus);
    for (const id of model.TEMPLATE_IDS) {
      const form = model.formFromTemplate(id, lookup(language));
      assert.equal(model.formError(form), '', `${language} ${id}`);
      assert.ok(lookup(language)(`quitus.templateHints.${id}`));
    }
    for (const type of model.FIELD_TYPES) assert.ok(lookup(language)(`quitus.types.${type}`), type);
  }
});

test('éditeur : déplacer un champ dans sa section, vers une autre, et par les flèches', () => {
  assert.deepEqual(order(model.moveField(sections(), 'a', 's1', 3)), ['bca', '']);
  assert.deepEqual(order(model.moveField(sections(), 'c', 's1', 0)), ['cab', '']);
  assert.deepEqual(order(model.moveField(sections(), 'b', 's2', 0)), ['ac', 'b']);
  const same = sections();
  assert.equal(model.moveField(same, 'b', 's1', 1), same);
  assert.equal(model.moveField(same, 'b', 's1', 2), same, 'juste après lui-même');
  assert.deepEqual(order(model.stepField(sections(), 'a', 1)), ['bac', '']);
  assert.deepEqual(order(model.stepField(sections(), 'c', 1)), ['ab', 'c']);
  assert.deepEqual(order(model.stepField(model.stepField(sections(), 'c', 1), 'c', -1)), ['abc', '']);
  assert.equal(model.stepField(same, 'a', -1), same);
});

test('éditeur : annuler et rétablir, une frappe continue ne compte qu’une fois', () => {
  let history = model.startHistory('');
  history = model.pushHistory(history, 'a', 'name');
  history = model.pushHistory(history, 'ab', 'name');
  history = model.pushHistory(history, 'x');
  assert.equal(model.undo(history).present, 'ab');
  assert.equal(model.undo(model.undo(history)).present, '');
  assert.equal(model.redo(model.undo(history)).present, 'x');
});

test('formulaire : contrôles avant enregistrement', () => {
  const form = { id: 'f', name: 'Nom', sections: [{ id: 's', title: 'S', fields: [{ id: 'a', type: 'choice', label: 'L', options: ['Oui', ' Non ', ''] }] }] };
  assert.equal(model.formError(form), '');
  assert.deepEqual(model.cleanForm(form).sections[0].fields[0].options, ['Oui', 'Non']);
  assert.equal(model.formError({ ...form, name: ' ' }), 'formName');
  assert.equal(model.formError({ ...form, sections: [{ id: 's', title: 'S', fields: [] }] }), 'noField');
  assert.equal(model.formError({ ...form, sections: model.patchField(form.sections, 'a', { options: ['Oui', 'Oui'] }) }), 'fieldOptions');
  assert.equal(model.formError({ ...form, sections: model.patchField(form.sections, 'a', { label: '' }) }), 'fieldLabel');
});

test('quitus : champs obligatoires, réponses nettoyées sans le fichier photo', () => {
  const fields = [
    { id: 'txt', type: 'text', label: 'T', required: true }, { id: 'ok', type: 'check', label: 'C', required: true },
    { id: 'pic', type: 'photo', label: 'P', required: true }, { id: 'opt', type: 'number', label: 'N' },
  ];
  const quitus = model.createQuitus({ id: 'f', name: 'F', sections: [{ id: 's', title: 'S', fields }] });
  assert.deepEqual(model.missingFields(quitus).map(item => item.id), ['txt', 'ok', 'pic']);
  quitus.answers = { txt: ' x ', ok: true, pic: [{ id: 'p', path: 'chemin', blob: {} }], opt: '', inconnu: 'y' };
  assert.equal(model.missingFields(quitus).length, 0);
  assert.deepEqual(model.cleanAnswers(quitus.sections, quitus.answers), { txt: 'x', ok: true, pic: [{ id: 'p', path: 'chemin' }] });
});

const items = [
  { id: 'q1', title: 'Chauffe-eau', formName: 'Réception', status: 'draft', createdBy: 'w1', createdByName: 'Ali', place: { client: 'Mme Éclair', apartment: '12' }, createdAt: 1000, updatedAt: 9000, sections: [] },
  { id: 'q2', title: '', formName: 'Bon', status: 'signed', createdBy: 'w1', signerName: 'M. Roy', place: {}, createdAt: 3000, updatedAt: 3000, signedAt: 3000, sections: [] },
];
const render = (props = {}, context = {}) => renderToStaticMarkup(React.createElement(tab.QuitusView, {
  t, locale: 'fr', items, forms: [{ id: 'f1', name: 'Mon formulaire', sections: [] }], loading: false, error: '', hasMore: false, loadingMore: false,
  context: { uid: 'w1', canManage: false, readOnly: false, ...context }, folderId: '', search: '', status: 'all', columns: {}, onColumns: noop,
  onMore: noop, onFolder: noop, onSearch: noop, onStatus: noop, onNew: noop, onOpen: noop, onDelete: noop, onNewForm: noop, onEditForm: noop, onCopyForm: noop, onArchiveForm: noop, ...props,
}));

test('recherche sans accents, par statut, du plus récent au plus ancien', () => {
  assert.deepEqual(model.filterQuitus(items).map(item => item.id), ['q2', 'q1']);
  assert.deepEqual(model.filterQuitus(items, { search: 'eclair 12' }).map(item => item.id), ['q1']);
  assert.deepEqual(model.filterQuitus([{ ...items[0], answers: { a: 'Fuite réparée', s: 'data:image/png;base64,fuitex' } }], { search: 'reparee' }).length, 1);
  assert.deepEqual(model.filterQuitus([{ ...items[0], answers: { s: 'data:image/png;base64,abc' } }], { search: 'base64' }).length, 0);
  assert.deepEqual(model.filterQuitus(items, { status: 'signed' }).map(item => item.id), ['q2']);
});

test('bâtiments proposés à la saisie : une seule écriture par lieu', () => {
  const key = value => model.placeKey('building', value);
  for (const value of ['A', ' a ', 'Bât A', 'bat. a', 'BÂTIMENT A', 'bâtiment a', 'Ba\u0302t A', 'Building A', 'Edifício A', 'Clădirea A']) assert.equal(key(value), 'a', value);
  for (const value of ['3', 'Bât 3', 'Bat3', 'Bât n° 3', 'N°3']) assert.equal(key(value), '3', value);
  assert.notEqual(key('1-1'), key('11'));
  assert.equal(key('Batignolles'), 'batignolles');
  assert.equal(key('Bâtiment'), 'batiment');
  assert.equal(key('  '), '');
  assert.equal(key(undefined), '');
  assert.equal(model.shortPlace('building', 'bâtiment a'), 'A');
  assert.equal(model.shortPlace('building', 'Bât Les Lilas'), 'Les Lilas');
});

const filed = (id, createdAt, formId, building, apartment, extra = {}) => ({
  id, createdAt, updatedAt: 0, formId, formName: formId, title: id, status: 'draft', createdByName: 'Ali', place: { building, apartment }, sections: [], ...extra,
});
const archive = [
  filed('a1', 100, 'f1', 'A', '12'), filed('b1', 500, 'f1', 'B', '1'), filed('a2', 300, 'f1', 'Bât A', '14'),
  filed('a3', 400, 'f1', 'bâtiment a', 'Logt 12'), filed('z1', 200, 'f2', 'A', '12', { status: 'signed', signerName: 'M. Roy' }), filed('z2', 600, 'f2', '', ''),
];

const forms = () => [
  { id: 'f1', name: 'Réception', sections: [{ id: 's', title: 'S', fields: [{ id: 'a', type: 'text', label: 'Travaux' }, { id: 'p', type: 'photo', label: 'Photos' }] }] },
  { id: 'vide', name: 'Vide', sections: [] },
  { id: 'vieux', name: 'Ancien', sections: [], archived: true },
];

test('dossiers : un par formulaire, même vide ; quitus du plus récemment créé au plus ancien, sans bouger', () => {
  const folders = model.quitusFolders(archive, forms(), t);
  assert.deepEqual(folders.map(folder => [folder.id, folder.state, folder.items.map(item => item.id)]), [
    ['f2', 'legacy', ['z2', 'z1']], ['f1', 'active', ['b1', 'a3', 'a2', 'a1']], ['vieux', 'archived', []], ['vide', 'active', []],
  ]);
  const same = ['m', 'z', 'a'].map(id => filed(id, 100, 'f', 'A', '1'));
  assert.deepEqual([...same].reverse().sort(model.byNewest).map(item => item.id), ['z', 'm', 'a']);
  // Une retouche ou une signature (updatedAt) ne déplace rien.
  const touched = archive.map(item => (item.id === 'a1' ? { ...item, updatedAt: 99999, status: 'signed' } : item));
  assert.deepEqual(model.quitusFolders(touched, forms(), t)[1].items.map(item => item.id), ['b1', 'a3', 'a2', 'a1']);
  assert.deepEqual(model.knownBuildings(archive), ['A', 'B']);
});

test('dossiers : nom déjà pris refusé, sauf pour lui-même ou un dossier archivé', () => {
  assert.equal(model.folderNameTaken(forms(), { id: 'n', name: ' reception ' }), true);
  assert.equal(model.folderNameTaken(forms(), { id: 'f1', name: 'Réception' }), false);
  assert.equal(model.folderNameTaken(forms(), { id: 'n', name: 'Ancien' }), false);
});

test('pages plus anciennes : ajoutées à la fin de chaque dossier', () => {
  const all = Array.from({ length: 120 }, (_, index) => filed(`q${index}`, 1000 - index, `f${index % 3}`, 'A', '1', { updatedAt: (index * 37) % 120 }));
  const shape = list => model.quitusFolders(list, [], t).map(folder => [folder.id, folder.items.map(item => item.id)]);
  const second = new Map(shape(all));
  for (const [key, ids] of shape(all.slice(0, model.PAGE_SIZE))) assert.deepEqual(second.get(key).slice(0, ids.length), ids, key);
});

test('colonnes : métadonnées et champs, ID toujours affiché, champ ajouté visible, champ retiré conservé', () => {
  const removed = filed('q', 1, 'f1', 'A', '1', { sections: [{ id: 's', title: 'S', fields: [{ id: 'a', type: 'text', label: 'Vieux libellé' }, { id: 'old', type: 'number', label: 'Retiré' }] }], answers: { a: 'x', old: '4' } });
  const [folder] = model.quitusFolders([removed], forms().slice(0, 1), t);
  const columns = model.folderColumns(folder);
  const shown = toggled => columns.filter(column => model.isColumnShown(column, toggled)).map(column => column.key);
  assert.deepEqual(shown([]), ['id', 'createdBy', 'createdAt', 'status', 'f:a', 'f:p', 'f:old']);
  assert.deepEqual(shown(['id', 'createdBy', 'f:a', 'client']), ['id', 'createdAt', 'status', 'client', 'f:p', 'f:old']);
  assert.equal(columns.find(column => column.key === 'f:a').label, 'Travaux');
  assert.equal(model.columnAnswer(removed, { key: 'f:old' }).answer, '4');
  assert.equal(model.columnAnswer(removed, { key: 'f:p' }), null);
  assert.deepEqual(model.toggleColumn(model.toggleColumn([], 'x'), 'x'), []);
});

test('colonnes d’un ancien modèle : les champs de chaque quitus sont réunis malgré leurs identifiants différents', () => {
  const old = id => { const form = model.formFromTemplate('reception', lookup('fr')); return { ...model.createQuitus(form), id, createdAt: 1, answers: { [form.sections[0].fields[0].id]: id } }; };
  const list = [old('q1'), old('q2')];
  const [folder] = model.quitusFolders(list, [], lookup('fr'));
  assert.equal(folder.state, 'legacy');
  const fields = model.folderColumns(folder).filter(column => column.key.startsWith('f:'));
  assert.equal(fields.length, 6);
  assert.deepEqual(list.map(item => model.columnAnswer(item, fields[0]).answer), ['q1', 'q2']);
});

test('préférences de colonnes : par dossier, bornées, valeurs inattendues ignorées', () => {
  assert.deepEqual(model.readColumnPrefs(null), { version: 1, updatedAt: 0, folders: {} });
  assert.deepEqual(model.readColumnPrefs({ updatedAt: 'x', folders: { a: ['k', 3], b: 'non' } }).folders, { a: ['k'] });
  let prefs = model.readColumnPrefs(null);
  for (let index = 0; index < 130; index += 1) prefs = model.withFolderColumns(prefs, `f${index}`, ['client'], 5);
  assert.equal(Object.keys(prefs.folders).length, model.MAX_COLUMN_FOLDERS);
  assert.deepEqual(prefs.folders.f129, ['client']);
  assert.equal(prefs.updatedAt, 134, 'toujours croissant, même horloge figée');
  assert.equal('f129' in model.withFolderColumns(prefs, 'f129', [], 5).folders, false);
});

test('enregistrement d’un quitus hors de la première page : liste à jour, fichier photo retiré', () => {
  const fields = [{ id: 'pic', type: 'photo', label: 'P' }];
  const old = { ...filed('a1', 100, 'f1', 'A', '12'), revision: 3, sections: [{ id: 's', title: 'S', fields }], answers: {} };
  const list = new Map([['a1', old]]);
  const edited = { ...old, title: ' Neuf ', answers: { pic: [{ id: 'p', path: 'x', blob: {} }] } };
  const next = model.applySaved(list, model.savedQuitus(edited, 4, { status: 'signed' })).get('a1');
  assert.deepEqual([next.title, next.revision, next.status, next.createdAt], ['Neuf', 4, 'signed', 100]);
  assert.deepEqual(next.answers.pic, [{ id: 'p', path: 'x' }]);
  assert.equal(list.get('a1'), old, 'liste d’origine intacte');
  assert.equal(model.applySaved(list, model.savedQuitus(edited, 3)), list, 'version déjà reçue');
  assert.equal(model.applySaved(new Map(), model.savedQuitus(edited, 4)).size, 0, 'nouveau quitus : reçu par la première page');
});

test('écran : liste des dossiers, dossier ouvert, recherche dans tous les dossiers', () => {
  const show = props => render({ items: archive, forms: forms(), ...props });
  const folders = show();
  assert.equal(folders.match(/data-quitus-folder/g).length, 3);
  assert.doesNotMatch(folders, /data-quitus-row|data-quitus-building|data-quitus-unit/);
  const opened = show({ folderId: 'f1' });
  assert.deepEqual([...opened.matchAll(/data-quitus-row="(\w+)"/g)].map(match => match[1]), ['b1', 'a3', 'a2', 'a1']);
  assert.match(opened, /data-quitus-column="createdBy"/);
  assert.doesNotMatch(opened, /data-quitus-column="client"/);
  assert.match(show({ folderId: 'f1', columns: { f1: ['client', 'createdBy'] } }), /data-quitus-column="client"/);
  assert.doesNotMatch(show({ folderId: 'f1', columns: { f1: ['createdBy'] } }), /data-quitus-column="createdBy"/);
  const found = show({ search: 'a1' });
  assert.equal(found.match(/data-quitus-row/g).length, 1);
  assert.match(found, /data-quitus-column="folder"/);
  assert.equal(show({ status: 'draft' }).match(/data-quitus-row/g).length, 5);
  assert.match(show({ folderId: 'supprimé' }), /data-quitus-folder/);
  assert.match(show({ folderId: 'vide', hasMore: true }), /quitus\.folders\.empty.*data-quitus-older/);
  // Nouveau quitus : jamais dans un dossier archivé ou un ancien modèle.
  assert.match(opened, /quitus\.new</);
  for (const folderId of ['vieux', 'f2']) assert.doesNotMatch(show({ folderId }), /quitus\.new</);
});

test('archives : dossiers archivés à part, derrière un bouton', () => {
  const items = [...archive, filed('ancien', 1, 'vieux', 'A', '1')];
  const show = props => render({ items, forms: forms(), ...props }, { canManage: true });
  const main = show();
  assert.match(main, /quitus\.folders\.archives.*\(1\)/);
  assert.doesNotMatch(main, /data-quitus-folder="vieux"/);
  const list = show({ archives: true });
  assert.deepEqual([...list.matchAll(/data-quitus-folder="(\w+)"/g)].map(match => match[1]), ['vieux']);
  assert.match(list, /data-quitus-archives.*quitus\.folders\.restoreNamed/);
  assert.doesNotMatch(list, /quitus\.new(Form)?</);
  const dated = (props, status = 'draft') => render({ items: [filed('ancien', 1, 'vieux', 'A', '1', { status })], forms: [{ id: 'vieux', name: 'Ancien', sections: [], archived: true, updatedAt: '2027-03-01T10:00:00.000Z' }], archives: true, ...props });
  assert.match(dated(), /quitus\.folders\.deletedOn/);
  assert.doesNotMatch(dated({}, 'signed'), /deletedOn/, 'quitus signé : dossier conservé');
  assert.doesNotMatch(dated({ hasMore: true }), /deletedOn/, 'quitus non chargés : aucune date promise');
  const found = show({ archives: true, search: 'a' });
  assert.deepEqual([...found.matchAll(/data-quitus-row="(\w+)"/g)].map(match => match[1]), ['ancien'], 'recherche limitée aux archives');
  assert.match(show({ archives: true, folderId: 'vieux' }), /data-quitus-row="ancien"/);
  assert.match(render({ items: archive, forms: [], archives: true }), /quitus\.folders\.noArchives/);
  assert.doesNotMatch(render({ items: archive, forms: [] }), /quitus\.folders\.archives/);
});

test('tableau : photos comptées sans être lues, signature jamais affichée en clair, case et vide', () => {
  const fields = [{ id: 'p', type: 'photo', label: 'P' }, { id: 's', type: 'signature', label: 'S' }, { id: 'c', type: 'check', label: 'C' }, { id: 'v', type: 'text', label: 'V' }];
  const item = filed('q', 1, 'f', 'A', '1', { sections: [{ id: 'x', title: 'X', fields }], answers: { p: [{ id: '1', path: 'secret' }, { id: '2', path: 'secret' }], s: PNG, c: true } });
  const [folder] = model.quitusFolders([item], [], t);
  const html = renderToStaticMarkup(React.createElement(table.QuitusTable, { t, locale: 'fr', caption: 'F', items: [item], columns: model.folderColumns(folder), context: { uid: 'x' }, folderName: () => 'F', onOpen: noop, onDelete: noop }));
  assert.match(html, />2<\/span>/);
  assert.match(html, /quitus\.checked/);
  assert.doesNotMatch(html, /secret|base64/);
  assert.match(html, /—/);
});

test('nouveau quitus : dossier à choisir, création proposée aux responsables seulement', () => {
  const sheet = props => renderToStaticMarkup(React.createElement(tab.FolderSheet, { t, forms: [], onPick: noop, onCreate: null, onClose: noop, ...props }));
  assert.match(sheet({}), /quitus\.noFormsMember/);
  assert.doesNotMatch(sheet({}), /quitus\.pickFormTitle|quitus\.templates/);
  assert.match(sheet({ onCreate: noop }), /quitus\.pickFormTitle/);
  assert.match(sheet({ forms: forms().slice(0, 1) }), /Réception/);
});

test('vue terrain : dossiers ouverts, ses propres quitus, aucune gestion même pour un responsable', () => {
  const mine = [filed('d', 2, 'f1', 'A', '1', { createdBy: 'w1' }), filed('s', 3, 'f1', 'A', '1', { createdBy: 'w1', status: 'signed' }), filed('autre', 4, 'f1', 'A', '1', { createdBy: 'w2' })];
  const show = (props = {}, context = {}) => renderToStaticMarkup(React.createElement(field, { t, locale: 'fr', items: mine, forms: forms(), loading: false, error: '', hasMore: false, loadingMore: false, context: { uid: 'w1', canManage: false, readOnly: false, ...context }, onMore: noop, onFill: noop, onOpen: noop, onDelete: noop, ...props }));
  for (const canManage of [false, true]) {
    const html = show({}, { canManage });
    assert.deepEqual([...html.matchAll(/data-quitus-row="(\w+)"/g)].map(match => match[1]), ['d', 's']);
    assert.deepEqual([...html.matchAll(/data-quitus-folder="(\w+)"/g)].map(match => match[1]), ['f1', 'vide']);
    assert.equal(html.match(/quitus\.deleteNamed/g).length, 1);
    assert.doesNotMatch(html, /quitus\.(newForm|editNamed|columns\.action|folders\.archiveNamed)|<table/);
  }
  assert.match(show({ hasMore: true }), /quitus\.field\.scope/);
  assert.match(show({ forms: [] }), /quitus\.noFormsMember/);
  assert.doesNotMatch(show({}, { readOnly: true }), /data-quitus-folder|quitus\.deleteNamed/);
});

test('nom du dossier : modèle traduit, formulaire renommé, puis nom conservé', () => {
  assert.equal(model.documentName({ formId: 'template-reception', formName: 'Recepție' }, [], lookup('fr')), translations.fr.quitus.templates.reception);
  assert.equal(model.documentName({ formId: 'f1', formName: 'Ancien' }, [{ id: 'f1', name: 'Nouveau' }], t), 'Nouveau');
  assert.equal(model.documentName({ formId: 'f1', formName: 'Ancien' }, [], t), 'Ancien');
});

test('périmètre chargé : « + » s’il reste des quitus, mention avec le filtre « À signer »', () => {
  assert.match(render({ hasMore: true }), /quitus\.loadedCount:{&quot;count&quot;:&quot;2\+&quot;}/);
  assert.match(render(), /quitus\.loadedCount:{&quot;count&quot;:&quot;2&quot;}/);
  assert.match(render({ status: 'draft' }), /data-quitus-scope="true">quitus\.draftScope:/);
  assert.match(render({ status: 'draft', hasMore: true }), /quitus\.draftScopeMore:/);
  assert.doesNotMatch(render({ hasMore: true }), /data-quitus-scope/);
});

test('droits affichés : formulaires aux responsables, brouillon supprimable par son auteur, jamais un signé', () => {
  const mine = render();
  const rows = render({ status: 'draft' });
  assert.match(mine, /quitus\.new</);
  assert.doesNotMatch(mine, /quitus\.newForm/);
  assert.equal(rows.match(/quitus\.deleteNamed/g).length, 1);
  assert.doesNotMatch(render({ status: 'signed' }, { canManage: true }), /quitus\.deleteNamed/);
  assert.doesNotMatch(render({ status: 'draft' }, { uid: 'w2' }), /quitus\.deleteNamed/);
  assert.match(render({}, { canManage: true }), /quitus\.newForm/);
  assert.match(render({}, { canManage: true }), /quitus\.editNamed.*quitus\.folders\.archiveNamed/);
  assert.doesNotMatch(mine, /quitus\.editNamed|quitus\.folders\.archiveNamed/);
  const archived = render({ status: 'draft' }, { canManage: true, readOnly: true });
  assert.match(archived, /quitus\.readOnly/);
  assert.doesNotMatch(archived, /quitus\.new<|quitus\.deleteNamed/);
});

const HEADER = { logo: 'quitusLogos/X/f1/a.jpg', company: ' Martel ', address: '1 rue A\n\n84000 Ville', phone: '01', siret: '9', title: 'Titre', intro: 'Intro', footer: 'Mention', email: '  ' };

test('en-tête : valeurs utiles seulement, fichier du logo jamais enregistré, bornes respectées', () => {
  assert.equal(model.cleanHeader(undefined), null);
  assert.equal(model.cleanHeader({ company: ' ', logo: '', hideFooter: false }), null);
  assert.deepEqual(model.cleanHeader({ company: ' M ', logo: 'x', logoBlob: {}, hideFooter: true }), { company: 'M', logo: 'x', hideFooter: true });
  assert.equal(model.cleanHeader({ footer: 'a'.repeat(999) }).footer.length, model.HEADER_LIMITS.footer);
  assert.deepEqual(model.headerLines(HEADER, t).map(line => line.text), ['Martel', '1 rue A', '84000 Ville', 'quitus.header.phoneLine:{"value":"01"}', 'quitus.header.siretLine:{"value":"9"}']);
  const form = { id: 'f', name: 'N', sections: [], header: { ...HEADER, logoBlob: {} } };
  assert.equal('logoBlob' in model.cleanForm(form).header, false);
  assert.equal('header' in model.cleanForm({ ...form, header: {} }), false);
  assert.deepEqual(model.duplicateForm(form, 'Copie').header, form.header);
});

test('en-tête : nouveau dossier prérempli depuis le plus récent, sans son titre ni son introduction', () => {
  const list = [{ id: 'a', updatedAt: 1, header: { company: 'Vieux' } }, { id: 'b', updatedAt: 5, header: HEADER }, { id: 'c', updatedAt: 9, header: { title: 'Seul' } }];
  const header = model.companyHeader(list);
  assert.equal(header.company, 'Martel');
  assert.equal(header.logo, HEADER.logo);
  assert.equal('title' in header || 'intro' in header, false);
  assert.equal(model.companyHeader(list, 'b').company, 'Vieux');
  assert.equal(model.companyHeader([]), null);
});

test('modèles personnels : copie sans logo, nouveaux identifiants, logo du chantier repris', () => {
  const form = { ...model.formFromTemplate('reception', t), id: 'x', name: ' Mon modèle ', header: { ...HEADER, logoBlob: {} } };
  const template = model.ownTemplate(form);
  assert.equal(template.name, 'Mon modèle');
  assert.equal('logo' in template.header || 'logoBlob' in template.header || 'id' in template, false);
  assert.equal('header' in model.ownTemplate({ ...form, header: { logo: 'x' } }), false);
  const [saved, ...rest] = model.ownTemplates({ m1: template, bad: { name: 1 }, worse: null });
  assert.equal(rest.length, 0);
  assert.equal(saved.id, 'm1');
  assert.deepEqual(model.ownTemplates(undefined), []);
  assert.equal(model.templateNamed([saved], 'mon MODÈLE '), saved);
  const created = model.formFromOwnTemplate(saved, [{ id: 'a', updatedAt: 1, header: HEADER }]);
  assert.notEqual(created.id, 'm1');
  assert.notEqual(created.sections[0].fields[0].id, saved.sections[0].fields[0].id);
  assert.equal(created.header.logo, HEADER.logo);
  assert.equal(model.formFromOwnTemplate({ ...saved, header: undefined }, [{ id: 'a', header: HEADER }]).header, undefined);
  assert.equal(model.formError(created), '');
});

test('en-tête figé : un quitus signé garde le sien, un brouillon suit le dossier', () => {
  const list = [{ id: 'f', header: { company: 'Nouvelle adresse' } }];
  assert.equal(model.quitusHeader({ formId: 'f', status: 'draft' }, list).company, 'Nouvelle adresse');
  assert.equal(model.quitusHeader({ formId: 'f', status: 'signed', header: { company: 'Ancienne' } }, list).company, 'Ancienne');
  assert.equal(model.quitusHeader({ formId: 'f', status: 'signed' }, list), null, 'signé avant les en-têtes : rien n’est ajouté');
});

test('PDF : en-tête de l’entreprise, pied de page masquable avec la mention BÂTIR+ PRO', async () => {
  const quitus = { ...model.createQuitus({ id: 'f', name: 'Dossier', sections: [] }), createdAt: 1 };
  const text = async options => {
    const doc = await pdf.buildQuitusPdf({ quitus, projectName: 'Chantier', t, locale: 'fr', readImage: async () => PNG, ...options });
    return { pages: doc.internal.pages.flat().join('\n'), images: Object.keys(doc.internal.collections.addImage_images || {}).length };
  };
  const plain = await text({});
  assert.match(plain.pages, /\(Dossier\) Tj/);
  assert.match(plain.pages, /1 \/ 1/);
  assert.match(plain.pages, /quitus\.pdf\.generatedBy/);
  assert.equal(plain.images, 0);
  const full = await text({ header: HEADER, logo: PNG, appLogo: PNG });
  for (const part of ['Martel', '84000 Ville', 'Titre', 'Intro', 'Mention']) assert.match(full.pages, new RegExp(`\\(${part}\\) Tj`), part);
  assert.doesNotMatch(full.pages, /\(Dossier\) Tj/);
  assert.equal(full.images, 2, 'logo de l’entreprise et petit logo BÂTIR+ PRO');
  const hidden = await text({ header: { ...HEADER, hideFooter: true } });
  assert.doesNotMatch(hidden.pages, /Mention|generatedBy|1 \/ 1/);
});

test('PDF : signé et non signé, avec photo, signature et texte long', async () => {
  const form = model.formFromTemplate('reception', lookup('ro'));
  const quitus = { ...model.createQuitus(form), title: 'Înlocuire', place: { client: 'Ștefan', building: 'A', floor: '', apartment: '1' } };
  const [text, state, , photos] = form.sections[0].fields;
  quitus.answers = { [text.id]: 'mot '.repeat(3000), [state.id]: state.options[0], [photos.id]: [{ id: 'p', path: 'x' }] };
  const build = value => pdf.buildQuitusPdf({ quitus: value, projectName: 'Chantier', t: lookup('ro'), locale: 'ro-RO', readImage: async () => PNG });
  assert.ok((await build(quitus)).getNumberOfPages() > 2);
  assert.ok((await build({ ...quitus, status: 'signed', signerName: 'Ștefan', signature: PNG, signedAt: new Date() })).output('arraybuffer').byteLength > 1000);
});

test('quitus depuis une réclamation : dossier prévu, contenu pré-rempli et modifiable', () => {
  const form = (id, extra = {}) => ({ id, name: id, sections: [{ id: 's', title: 'S', fields: [{ id: 'n', type: 'text', label: 'N' }, { id: 'd', type: 'textarea', label: 'D' }, { id: 'p', type: 'photo', label: 'P' }] }], ...extra });
  const [a, b, c] = [form('a'), form('b', { forReclamations: true }), form('c', { archived: true })];
  assert.equal(model.reclamationForm([a, b, c], 'a').id, 'a');
  assert.equal(model.reclamationForm([a, b, c], 'c').id, 'b', 'dossier archivé : celui du chantier');
  assert.equal(model.reclamationForm([a, c], ''), null, 'jamais un autre dossier, même seul');
  const all = model.withReclamationForm([a, c], t);
  assert.equal(model.reclamationForm(all, '').id, model.RECLAMATION_FORM_ID, 'présent d’office');
  assert.equal(model.reclamationForm(model.withReclamationForm([b], t), '').id, 'b', 'dossier désigné prioritaire');
  const quitus = model.createQuitus(a, { id: 'r', title: 'T'.repeat(200), observation: 'Fuite', place: { client: ' Mme L ', building: 'B' } });
  assert.equal(quitus.reclamationId, 'r');
  assert.equal(quitus.title.length, model.LIMITS.title);
  assert.deepEqual(quitus.place, { client: 'Mme L', building: 'B', floor: '', apartment: '' });
  assert.deepEqual(quitus.answers, { d: 'Fuite' });
  assert.equal(model.photoField(quitus).id, 'p');
  assert.ok(!('reclamationId' in model.createQuitus(a)));
});

test('dossier « Réclamations » : présent d’office, champs stables, en-tête de l’entreprise, remplacé une fois personnalisé', () => {
  const fr = lookup('fr');
  const [preset] = model.withReclamationForm([], fr);
  assert.deepEqual([preset.name, preset.header], ['Réclamations', { title: 'Levée de réclamation' }]);
  assert.doesNotMatch(JSON.stringify(preset), /réserve/i);
  assert.equal(model.formError(preset), '');
  assert.deepEqual(preset, model.withReclamationForm([], fr)[0], 'mêmes identifiants à chaque appel');
  const other = { id: 'f', name: 'F', sections: [], updatedAt: 1, header: { company: 'Martel', title: 'Autre' } };
  assert.deepEqual(model.withReclamationForm([other], fr)[0].header, { company: 'Martel', title: 'Levée de réclamation' });
  const custom = [{ id: model.RECLAMATION_FORM_ID, name: 'Perso', sections: [] }];
  assert.equal(model.withReclamationForm(custom, fr), custom);
  const quitus = model.createQuitus(preset, { id: 'r', title: 'T', observation: 'Fuite', place: {} });
  const label = id => model.allFields(quitus.sections).find(item => item.id === id).label;
  assert.equal(label(Object.keys(quitus.answers)[0]), 'Réclamation à lever');
  assert.deepEqual([false, true].map(after => model.photoField(quitus, after).label), ['Photos avant', 'Photos après']);
});

test('dossier des réclamations : signalé, non archivable, un autre peut être désigné par un responsable', () => {
  const list = model.withReclamationForm(forms(), t);
  const show = (props, context) => render({ forms: list, onReclamationForm: noop, ...props }, context);
  const rows = show({ items: [] }, { canManage: true }).split('<li').filter(row => row.includes('data-quitus-folder'));
  const preset = rows.find(row => row.includes('data-quitus-folder="reclamations"'));
  assert.match(preset, /data-quitus-complaints/);
  assert.doesNotMatch(preset, /folders\.archiveNamed/);
  assert.equal(rows.filter(row => row.includes('data-quitus-complaints')).length, 1);
  assert.match(show({ folderId: 'f1' }, { canManage: true }), /quitus\.forComplaintsUse/);
  assert.doesNotMatch(show({ folderId: 'reclamations' }, { canManage: true }), /quitus\.forComplaintsUse/);
  assert.doesNotMatch(show({ folderId: 'f1' }), /quitus\.forComplaintsUse/);
});
