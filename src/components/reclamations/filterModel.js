// Filtres par critère des réclamations : valeurs tirées des réclamations déjà chargées (aucune lecture), fonctions pures.
// Un filtre est gardé en mémoire seulement : il peut contenir un nom d'occupant, jamais écrit sur l'appareil.

import { foldText } from '../../utils/reclamations.js';

export const FACETS = Object.freeze(['zones', 'units', 'floors', 'teams', 'reporters', 'occupants']);
export const NO_FILTERS = Object.freeze(Object.fromEntries(FACETS.map(facet => [facet, Object.freeze([])])));

// Mots recopiés avec la valeur : « Bâtiment 13 », « BAT. 13 » et « 13 » désignent la même zone.
const PREFIXES = {
  zones: /^(batiments?|bat|bt|zone|bldg|building)\b\.?\s*/,
  units: /^(logements?|lgts?|appartements?|appts?|apts?|lieu|unit)\b\.?\s*/,
  floors: /^(etages?|niveau|niv|floor)\b\.?\s*/,
};
const stripPrefix = (facet, value) => (PREFIXES[facet] && value.replace(PREFIXES[facet], '')) || value;

// Clé de comparaison : casse, accents, espaces et mot d'introduction ignorés ; « 2ème » vaut « 2 », « RDC » vaut « 0 ».
export function filterKey(facet, value) {
  const key = stripPrefix(facet, foldText(value));
  if (facet !== 'floors') return key;
  if (/^(rdc|rez[- ]de[- ]chaussee)$/.test(key)) return '0';
  return key.replace(/^(\d+)\s*(eme|er|ere|e|nd|rd|th|st)$/, '$1');
}

// Libellé : la saisie d'origine, sans le mot d'introduction.
function displayValue(facet, value) {
  const raw = String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const key = foldText(raw);
  return raw.slice(key.length - stripPrefix(facet, key).length).trim() || raw;
}

// Valeurs d'une réclamation par critère : { value, label, zone }. Un lieu n'existe que dans sa zone.
function valuesOf(item, teamLabels) {
  const raw = {
    zones: [item.building], units: [item.apartment], floors: [item.floor],
    teams: teamLabels(item), reporters: [item.createdBy], occupants: [item.clientName],
  };
  const zoneKey = filterKey('zones', item.building);
  return Object.fromEntries(FACETS.map(facet => [facet, raw[facet]
    .map(value => ({ value: filterKey(facet, value), label: displayValue(facet, value) }))
    .filter(entry => entry.value)
    .map(entry => (facet === 'units' ? { ...entry, value: `${zoneKey}|${entry.value}`, zone: displayValue('zones', item.building) } : entry))]));
}

const accepts = (values, selected) => !selected.length || values.some(({ value }) => selected.includes(value));
const passes = (values, filters, except) => FACETS.every(facet => facet === except || accepts(values[facet], filters[facet]));

export const filterCount = filters => FACETS.reduce((total, facet) => total + filters[facet].length, 0);

// OU entre les valeurs d'un critère, ET entre les critères.
export const applyFilters = (items, filters, teamLabels) => (
  filterCount(filters) ? items.filter(item => passes(valuesOf(item, teamLabels), filters)) : items
);

const byLabel = (a, b) => (
  (a.zone || '').localeCompare(b.zone || '', 'fr', { numeric: true, sensitivity: 'base' })
  || a.label.localeCompare(b.label, 'fr', { numeric: true, sensitivity: 'base' })
);

// Choix proposés avec leur nombre de réclamations, compte tenu des autres critères. Une valeur choisie
// qui n'a plus de réclamation reste proposée, à 0, pour pouvoir être retirée.
export function filterOptions(items, filters, teamLabels) {
  const prepared = items.map(item => valuesOf(item, teamLabels));
  return Object.fromEntries(FACETS.map(facet => {
    const options = new Map(filters[facet].map(value => [value, { value, label: value.split('|').pop(), count: 0 }]));
    prepared.forEach(values => {
      const counted = passes(values, filters, facet);
      new Map(values[facet].map(entry => [entry.value, entry])).forEach((entry, value) => {
        const count = options.get(value)?.count || 0;
        options.set(value, { ...entry, ...(count ? options.get(value) : null), count: count + (counted ? 1 : 0) });
      });
    });
    return [facet, [...options.values()].filter(({ value, count }) => count > 0 || filters[facet].includes(value)).sort(byLabel)];
  }));
}

// Retirer une zone retire aussi ses lieux choisis.
export function toggleFilter(filters, facet, value) {
  if (!filters[facet].includes(value)) return { ...filters, [facet]: [...filters[facet], value] };
  const next = { ...filters, [facet]: filters[facet].filter(entry => entry !== value) };
  if (facet === 'zones') next.units = next.units.filter(entry => !entry.startsWith(`${value}|`));
  return next;
}
