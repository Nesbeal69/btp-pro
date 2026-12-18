import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { translations } from '../i18n/translations.js';
import {
  HELP_LABEL_KEYS,
  HELP_QUESTIONS,
  HELP_TABS,
  HELP_TAB_LABEL_KEYS,
  helpAnswer,
  helpAudience,
  helpLabels,
  helpSuggestions,
  isSuggestedFor,
  normalizeHelpText,
  searchHelp,
} from './helpContent.js';

const LANGUAGES = ['fr', 'en', 'pt', 'ro'];
const lookup = (language, key) => key.split('.').reduce((value, part) => value?.[part], translations[language]);
const translator = language => (key, values = {}) => String(lookup(language, key) ?? key)
  .replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? ''));
const t = translator('fr');

const admin = helpAudience({ isAdmin: true });
const lead = helpAudience({ isTeamLead: true });
const member = helpAudience({});
const everything = () => true;
const ids = questions => questions.map(question => question.id);
const question = id => HELP_QUESTIONS.find(item => item.id === id);
const RESERVED = ['planningAssign', 'pointageValidate', 'schedule', 'teams'];

test('search ignores accents, case and filler words, and tolerates plurals', () => {
  assert.equal(normalizeHelpText('  Réclamation À FAIRE ! '), 'reclamation a faire');
  assert.equal(ids(searchHelp('Comment je pointe mes HEURES ?', t))[0], 'pointageEnter');
  assert.equal(ids(searchHelp('reclamation', t))[0], 'complaintAdd');
  assert.equal(ids(searchHelp('les outils', t))[0], 'tools');
  assert.equal(ids(searchHelp('mode repos', t))[0], 'restMode');
  assert.equal(ids(searchHelp('horaires du chantier', t))[0], 'schedule');
  assert.equal(ids(searchHelp('corriger une journée validée', t))[0], 'pointageCorrect');
  assert.ok(searchHelp('notification', t).length <= 3);
});

test('search works in every language and returns nothing for empty or unknown queries', () => {
  assert.equal(ids(searchHelp('log my hours', translator('en')))[0], 'pointageEnter');
  assert.equal(ids(searchHelp('pedir material', translator('pt')))[0], 'materialRequest');
  assert.equal(ids(searchHelp('semnez discutie securitate', translator('ro')))[0], 'securitySign');
  assert.deepEqual(searchHelp('', t), []);
  assert.deepEqual(searchHelp('comment le la', t), []);
  assert.deepEqual(searchHelp('xylophone banane', t), []);
});

test('a worker is never offered admin or validator actions as common questions', () => {
  const suggested = ids(helpSuggestions(member, everything));
  assert.equal(suggested.length, 6);
  RESERVED.forEach(id => assert.ok(!suggested.includes(id), id));
  RESERVED.forEach(id => assert.equal(isSuggestedFor(question(id), member), false, id));

  // Responsables : assigner et valider, mais pas les réglages réservés aux administrateurs.
  const forLead = ids(helpSuggestions(lead, everything));
  assert.ok(forLead.includes('planningAssign') && forLead.includes('pointageValidate'));
  assert.ok(!forLead.includes('schedule') && !forLead.includes('teams'));
  // Administrateurs : tout est proposable.
  assert.ok(ids(helpSuggestions(admin, everything)).includes('schedule'));
  HELP_QUESTIONS.forEach(item => assert.equal(isSuggestedFor(item, admin), true, item.id));
});

test('reserved questions stay searchable, with the answer matching the profile', () => {
  assert.ok(ids(searchHelp('horaires du chantier', t)).includes('schedule'));
  assert.ok(ids(searchHelp('valider les pointages', t)).includes('pointageValidate'));
  assert.ok(ids(searchHelp('créer une équipe', t)).includes('teams'));
  assert.ok(ids(searchHelp('assigner une journée', t)).includes('planningAssign'));

  assert.equal(helpAnswer(question('schedule'), admin, everything).answerKey, 'help.questions.schedule.answerManager');
  assert.equal(helpAnswer(question('schedule'), lead, everything).answerKey, 'help.questions.schedule.answerMember');
  assert.equal(helpAnswer(question('schedule'), member, everything).answerKey, 'help.questions.schedule.answerMember');
  assert.match(t('help.questions.schedule.answerMember'), /réservés aux administrateurs/);
  assert.equal(helpAnswer(question('planningAssign'), lead, everything).answerKey, 'help.questions.planningAssign.answerManager');
  assert.equal(helpAnswer(question('planningAssign'), member, everything).answerKey, 'help.questions.planningAssign.answerMember');
  assert.equal(helpAnswer(question('pointageValidate'), member, everything).answerKey, 'help.questions.pointageValidate.answerMember');
  assert.equal(helpAnswer(question('teams'), member, everything).answerKey, 'help.questions.teams.answerMember');
  assert.equal(helpAnswer(question('tools'), helpAudience({ canManageEquipment: true }), everything).answerKey,
    'help.questions.tools.answerManager');
  assert.equal(helpAnswer(question('tools'), member, everything).answerKey, 'help.questions.tools.answerMember');
});

test('inaccessible tabs have no open link and are left out of common questions', () => {
  const canAccess = tab => tab !== 'pointage';
  assert.deepEqual(helpAnswer(question('pointageEnter'), member, canAccess), {
    answerKey: 'help.questions.pointageEnter.answerMember', accessible: false, openTab: null,
  });
  assert.deepEqual(helpAnswer(question('restMode'), member, canAccess), {
    answerKey: 'help.questions.restMode.answer', accessible: true, openTab: null,
  });
  assert.equal(helpAnswer(question('planningView'), member, canAccess).openTab, 'planning');
  assert.ok(!ids(helpSuggestions(member, canAccess)).includes('pointageEnter'));
});

test('every link targets a real tab rendered by the application', async () => {
  const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
  for (const tab of HELP_TABS) {
    assert.ok(app.includes(`activeTab === '${tab}'`), `onglet ${tab} affiché par App.jsx`);
    assert.ok(HELP_TAB_LABEL_KEYS[tab], `libellé de l’onglet ${tab}`);
  }
  HELP_QUESTIONS.forEach(item => assert.ok(item.tab === null || HELP_TABS.includes(item.tab), item.id));
});

test('help texts exist in the four languages, with every quoted label and no missing value', () => {
  const variantKeys = item => (item.variant ? ['answerManager', 'answerMember'] : ['answer']);
  for (const language of LANGUAGES) {
    for (const key of ['button', 'title', 'subtitle', 'searchLabel', 'searchPlaceholder', 'suggestions',
      'results', 'noResult', 'openTab', 'restricted']) {
      assert.equal(typeof lookup(language, `help.${key}`), 'string', `${language}.help.${key}`);
    }
    assert.equal(lookup(language, 'help.cards'), undefined, `${language}: plus de cartes`);
    for (const item of HELP_QUESTIONS) {
      for (const field of ['q', 'keywords', ...variantKeys(item)]) {
        assert.equal(typeof lookup(language, `help.questions.${item.id}.${field}`), 'string', `${language} ${item.id}.${field}`);
      }
    }
    for (const [name, key] of Object.entries(HELP_LABEL_KEYS)) {
      assert.equal(typeof lookup(language, key), 'string', `${language} label ${name} (${key})`);
    }
    // Aucun {{nom}} sans libellé dans les réponses.
    const labels = helpLabels(translator(language));
    HELP_QUESTIONS.flatMap(item => variantKeys(item).map(field => lookup(language, `help.questions.${item.id}.${field}`)))
      .forEach(text => {
        for (const [, name] of text.matchAll(/\{\{(\w+)\}\}/g)) {
          assert.ok(Object.hasOwn(labels, name), `${language}: {{${name}}} sans libellé`);
        }
      });
  }
});
