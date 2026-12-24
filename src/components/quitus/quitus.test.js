import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let model;
let tab;
let pdf;
let translations;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  model = await server.ssrLoadModule('/src/components/quitus/quitusModel.js');
  tab = await server.ssrLoadModule('/src/components/quitus/QuitusTab.jsx');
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
  context: { uid: 'w1', canManage: false, readOnly: false, ...context }, view: 'quitus', grouping: 'unit', folderId: '', search: '', status: 'all',
  onMore: noop, onView: noop, onGrouping: noop, onFolder: noop, onSearch: noop, onStatus: noop, onNew: noop, onOpen: noop, onDelete: noop, onNewForm: noop, onEditForm: noop, onCopyForm: noop, onDeleteForm: noop, ...props,
}));

test('recherche sans accents, par statut, du plus récent au plus ancien', () => {
  assert.deepEqual(model.filterQuitus(items).map(item => item.id), ['q2', 'q1']);
  assert.deepEqual(model.filterQuitus(items, { search: 'eclair 12' }).map(item => item.id), ['q1']);
  assert.deepEqual(model.filterQuitus(items, { status: 'signed' }).map(item => item.id), ['q2']);
});

test('bâtiments et logements : mêmes lieux malgré l’écriture, lieux différents séparés', () => {
  const key = value => model.placeKey('building', value);
  for (const value of ['A', ' a ', 'Bât A', 'bat. a', 'BÂTIMENT A', 'bâtiment a', 'Ba\u0302t A', 'Building A', 'Edifício A', 'Clădirea A']) assert.equal(key(value), 'a', value);
  for (const value of ['3', 'Bât 3', 'Bat3', 'Bât n° 3', 'N°3']) assert.equal(key(value), '3', value);
  assert.notEqual(key('1-1'), key('11'));
  assert.equal(key('Batignolles'), 'batignolles');
  assert.equal(key('Bâtiment'), 'batiment');
  assert.equal(key('  '), '');
  assert.equal(key(undefined), '');
  assert.equal(model.placeKey('apartment', 'Logt n° 12'), model.placeKey('apartment', '12'));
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

test('classement : le plus récemment créé d’abord à chaque niveau, l’identifiant départage', () => {
  const folders = model.quitusByDocument(archive);
  assert.deepEqual(folders.map(folder => folder.key), ['f2', 'f1']);
  assert.deepEqual(folders[1].buildings.map(building => building.key), ['b', 'a']);
  assert.deepEqual(folders[1].buildings[1].units.map(unit => [unit.name, unit.items.map(item => item.id)]), [['12', ['a3', 'a1']], ['14', ['a2']]]);
  assert.deepEqual(model.quitusByUnit(archive).map(unit => unit.items.map(item => item.id)), [['z2'], ['b1'], ['a3', 'z1', 'a1'], ['a2']]);
  const same = ['m', 'z', 'a'].map(id => filed(id, 100, 'f', 'A', '1'));
  assert.deepEqual([...same].sort(model.byNewest).map(item => item.id), ['z', 'm', 'a']);
  assert.deepEqual([...same].reverse().sort(model.byNewest).map(item => item.id), ['z', 'm', 'a']);
  // Une retouche (updatedAt) ne déplace rien.
  const touched = archive.map(item => (item.id === 'a1' ? { ...item, updatedAt: 99999, status: 'signed' } : item));
  assert.deepEqual(model.quitusByUnit(touched).map(unit => unit.key), model.quitusByUnit(archive).map(unit => unit.key));
  assert.deepEqual(model.knownBuildings(archive), ['A', 'B']);
});

test('pages plus anciennes : ajoutées à la fin, rien ne s’insère au milieu', () => {
  const all = Array.from({ length: 120 }, (_, index) => filed(`q${index}`, 1000 - index, `f${index % 3}`, index % 2 ? 'A' : 'B', String(index % 5), { updatedAt: (index * 37) % 120 }));
  const shape = list => model.quitusByDocument(list).flatMap(folder => folder.buildings.flatMap(building => building.units.map(unit => [`${folder.key}/${building.key}/${unit.key}`, unit.items.map(item => item.id)])));
  const first = shape(all.slice(0, model.PAGE_SIZE));
  const second = new Map(shape(all.slice(0, 2 * model.PAGE_SIZE)));
  for (const [key, ids] of first) assert.deepEqual(second.get(key).slice(0, ids.length), ids, key);
  const units = list => model.quitusByUnit(list).map(unit => unit.key);
  const before = units(all.slice(0, 7));
  assert.deepEqual(units(all).slice(0, before.length), before);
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

test('vue par document : dossiers, dossier ouvert, recherche dans tous les dossiers', () => {
  const show = props => render({ items: archive, grouping: 'document', ...props });
  const folders = show();
  assert.equal(folders.match(/data-quitus-folder/g).length, 2);
  assert.doesNotMatch(folders, /data-quitus-row/);
  const opened = show({ folderId: 'f1' });
  assert.equal(opened.match(/data-quitus-row/g).length, 4);
  assert.equal(opened.match(/data-quitus-building/g).length, 2);
  assert.equal(show({ search: 'a1' }).match(/data-quitus-row/g).length, 1);
  assert.equal(show({ status: 'draft' }).match(/data-quitus-row/g).length, 5);
  assert.match(show({ folderId: 'supprimé' }), /data-quitus-folder/);
  assert.match(show({ folderId: 'f1', search: 'introuvable' }), /quitus\.groups\.allDocuments.*quitus\.noResults/);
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
  assert.match(mine, /quitus\.new</);
  assert.doesNotMatch(mine, /quitus\.newForm/);
  assert.equal(mine.match(/quitus\.deleteNamed/g).length, 1);
  assert.doesNotMatch(render({}, { uid: 'w2' }), /quitus\.deleteNamed/);
  assert.match(render({}, { canManage: true }), /quitus\.newForm/);
  assert.match(render({ view: 'forms' }, { canManage: true }), /quitus\.editNamed/);
  assert.doesNotMatch(render({ view: 'forms' }), /quitus\.editNamed/);
  const archived = render({}, { canManage: true, readOnly: true });
  assert.match(archived, /quitus\.readOnly/);
  assert.doesNotMatch(archived, /quitus\.new<|quitus\.deleteNamed/);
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
