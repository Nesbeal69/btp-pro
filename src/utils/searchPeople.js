const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Personnes dont le nom contient tous les mots cherchés (accents et ordre ignorés) ; un début de nom passe devant. */
export function searchByName(people, search) {
  const words = plain(search).split(/\s+/).filter(Boolean);
  if (!words.length) return people;
  const starts = person => plain(person.name).split(/\s+/).some(part => part.startsWith(words[0]));
  return people
    .filter(person => words.every(word => plain(person.name).includes(word)))
    .sort((left, right) => Number(starts(right)) - Number(starts(left)));
}
