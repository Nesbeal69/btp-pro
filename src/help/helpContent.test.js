import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { translations } from '../i18n/translations.js';
import {
  HELP_CARDS,
  HELP_LABEL_KEYS,
  HELP_QUESTIONS,
  HELP_TABS,
  HELP_TAB_LABEL_KEYS,
  helpAnswer,
  helpAudience,
  helpLabels,
  helpSuggestions,
  normalizeHelpText,
  searchHelp,
  visibleHelpCards,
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

test('answers follow the role: site hours are reserved to administrators', () => {
  const schedule = HELP_QUESTIONS.find(question => question.id === 'schedule');
  assert.equal(helpAnswer(schedule, admin, everything).answerKey, 'help.questions.schedule.answerManager');
  assert.equal(helpAnswer(schedule, lead, everything).answerKey, 'help.questions.schedule.answerMember');
  assert.equal(helpAnswer(schedule, member, everything).answerKey, 'help.questions.schedule.answerMember');
  assert.match(t('help.questions.schedule.answerMember'), /réservés aux administrateurs/);

  const assign = HELP_QUESTIONS.find(question => question.id === 'planningAssign');
  assert.equal(helpAnswer(assign, lead, everything).answerKey, 'help.questions.planningAssign.answerManager');
  assert.equal(helpAnswer(assign, member, everything).answerKey, 'help.questions.planningAssign.answerMember');

  const tools = HELP_QUESTIONS.find(question => question.id === 'tools');
  assert.equal(helpAnswer(tools, helpAudience({ canManageEquipment: true }), everything).answerKey,
    'help.questions.tools.answerManager');
  assert.equal(helpAnswer(tools, member, everything).answerKey, 'help.questions.tools.answerMember');
});

test('inaccessible tabs are greyed out, without an open link, and left out of suggestions', () => {
  const canAccess = tab => tab !== 'pointage' && tab !== 'tools';
  const cards = visibleHelpCards(member, canAccess);
  const pointage = cards.find(card => card.id === 'pointage');
  assert.equal(pointage.accessible, false);
  assert.equal(pointage.openTab, null);
  assert.equal(cards.find(card => card.id === 'planning').openTab, 'planning');
  assert.equal(cards.find(card => card.id === 'restMode').accessible, true);
  assert.equal(cards.find(card => card.id === 'restMode').openTab, null);

  const enter = HELP_QUESTIONS.find(question => question.id === 'pointageEnter');
  assert.deepEqual(helpAnswer(enter, member, canAccess), {
    answerKey: 'help.questions.pointageEnter.answerMember', accessible: false, openTab: null,
  });
  assert.ok(!ids(helpSuggestions(member, canAccess)).includes('pointageEnter'));
  assert.ok(ids(helpSuggestions(member, everything)).includes('pointageEnter'));
});

test('role extras and suggestions match the profile', () => {
  const extras = audience => visibleHelpCards(audience, everything).filter(card => card.showExtra).map(card => card.id);
  assert.deepEqual(extras(admin), ['planning', 'pointage', 'workers', 'tools']);
  assert.deepEqual(extras(lead), ['planning', 'pointage', 'tools']);
  assert.deepEqual(extras(member), []);
  assert.ok(ids(helpSuggestions(admin, everything)).includes('schedule'));
  assert.ok(!ids(helpSuggestions(member, everything)).includes('schedule'));
  assert.equal(helpSuggestions(member, everything).length, 6);
});

test('every link targets a real tab rendered by the application', async () => {
  const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
  for (const tab of HELP_TABS) {
    assert.ok(app.includes(`activeTab === '${tab}'`), `onglet ${tab} affiché par App.jsx`);
    assert.ok(HELP_TAB_LABEL_KEYS[tab], `libellé de l’onglet ${tab}`);
  }
  [...HELP_CARDS, ...HELP_QUESTIONS].forEach(item => {
    assert.ok(item.tab === null || HELP_TABS.includes(item.tab), item.id);
  });
});

test('help texts exist in the four languages, with every quoted label and no missing value', () => {
  const variantKeys = question => (question.variant ? ['answerManager', 'answerMember'] : ['answer']);
  for (const language of LANGUAGES) {
    const translate = translator(language);
    for (const key of ['button', 'title', 'subtitle', 'overview', 'questionsTab', 'searchLabel', 'searchPlaceholder',
      'suggestions', 'results', 'noResult', 'open', 'openTab', 'adminOnly', 'restricted']) {
      assert.equal(typeof lookup(language, `help.${key}`), 'string', `${language}.help.${key}`);
    }
    for (const card of HELP_CARDS) {
      for (const field of ['title', 'text', ...(card.extra ? ['extra'] : [])]) {
        assert.equal(typeof lookup(language, `help.cards.${card.id}.${field}`), 'string', `${language} ${card.id}.${field}`);
      }
    }
    for (const question of HELP_QUESTIONS) {
      for (const field of ['q', 'keywords', ...variantKeys(question)]) {
        assert.equal(typeof lookup(language, `help.questions.${question.id}.${field}`), 'string', `${language} ${question.id}.${field}`);
      }
    }
    for (const [name, key] of Object.entries(HELP_LABEL_KEYS)) {
      assert.equal(typeof lookup(language, key), 'string', `${language} label ${name} (${key})`);
    }
    // Aucun {{nom}} inconnu dans les textes une fois les libellés injectés.
    const labels = helpLabels(translate);
    const texts = [
      ...HELP_CARDS.flatMap(card => ['text', 'extra'].map(field => lookup(language, `help.cards.${card.id}.${field}`))),
      ...HELP_QUESTIONS.flatMap(question => variantKeys(question).map(field => lookup(language, `help.questions.${question.id}.${field}`))),
    ].filter(Boolean);
    texts.forEach(text => {
      for (const [, name] of text.matchAll(/\{\{(\w+)\}\}/g)) {
        assert.ok(Object.hasOwn(labels, name), `${language}: {{${name}}} sans libellé`);
      }
    });
  }
});
