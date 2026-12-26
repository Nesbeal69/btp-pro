import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchByName } from './searchPeople.js';

const people = ['Karim Ali', 'Samir Idir', 'Ilyes Petit', 'Émile Roy'].map(name => ({ uid: name, name }));
const names = search => searchByName(people, search).map(person => person.name);

test('recherche d’une personne : accents, majuscules et ordre des mots ignorés, débuts de nom d’abord', () => {
  assert.deepEqual(names('EMILE'), ['Émile Roy']);
  assert.deepEqual(names('petit ily'), ['Ilyes Petit']);
  assert.deepEqual(names('i'), ['Samir Idir', 'Ilyes Petit', 'Karim Ali', 'Émile Roy']);
  assert.deepEqual(names(' '), people.map(person => person.name));
  assert.deepEqual(names('zzz'), []);
});
