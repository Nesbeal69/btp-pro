// Filtres par critère des réclamations : valeurs tirées des réclamations déjà chargées (aucune lecture), fonctions pures.
// Un filtre est gardé en mémoire seulement : il peut contenir un nom d'occupant, jamais écrit sur l'appareil.

import { URGENCIES, appointmentOf, foldText, urgencyOf } from '../../utils/reclamations.js';
import { availabilityOf } from '../../utils/reclamationText.js';

export const FACETS = Object.freeze(['zones', 'units', 'urgencies', 'rdv', 'floors', 'teams', 'reporters', 'occupants']);
export const NO_FILTERS = Object.freeze(Object.fromEntries(FACETS.map(facet => [facet, Object.freeze([])])));

// Critères à valeurs fixes : libellé traduit, toujours dans cet ordre.
const URGENCY_KEYS = { Critique: 'complaints.urgencyCritical', Urgent: 'complaints.urgencyUrgent', Normal: 'complaints.urgencyNormal' };
const FIXED = {
  urgencies: URGENCIES.map(value => [value, URGENCY_KEYS[value]]),
  rdv: [['late', 'complaints.rdvLate'], ['today', 'complaints.kpiToday'], ['upcoming', 'complaints.upcoming'], ['none', 'complaints.noRdv'], ['noted', 'complaints.availabilityNoted']],
};
// RDV en retard, du jour, à venir ou absent ; une disponibilité écrite dans le texte s'y ajoute.
function rdvValues(item, today) {
  const rdv = appointmentOf(item, today);
  const state = !rdv ? 'none' : rdv.late ? 'late' : rdv.isToday ? 'today' : 'upcoming';
  return availabilityOf(item.observation) ? [state, 'noted'] : [state];
}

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
export function displayValue(facet, value) {
  const raw = String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const key = foldText(raw);
  return raw.slice(key.length - stripPrefix(facet, key).length).trim() || raw;
}

// Valeurs d'une réclamation par critère : { value, label, zone }. Un lieu n'existe que dans sa zone.
function valuesOf(item, teamLabels, today) {
  const raw = {
    zones: [item.building], units: [item.apartment], floors: [item.floor],
    teams: teamLabels(item), reporters: [item.createdBy], occupants: [item.clientName],
  };
  const zoneKey = filterKey('zones', item.building);
  const fixed = { urgencies: [urgencyOf(item)], rdv: rdvValues(item, today) };
  return Object.fromEntries(FACETS.map(facet => [facet, fixed[facet] ? fixed[facet].map(value => ({ value })) : raw[facet]
    .map(value => ({ value: filterKey(facet, value), label: displayValue(facet, value) }))
    .filter(entry => entry.value)
    .map(entry => (facet === 'units' ? { ...entry, value: `${zoneKey}|${entry.value}`, zone: displayValue('zones', item.building) } : entry))]));
}

const accepts = (values, selected) => !selected.length || values.some(({ value }) => selected.includes(value));
const passes = (values, filters, except) => FACETS.every(facet => facet === except || accepts(values[facet], filters[facet]));

export const filterCount = filters => FACETS.reduce((total, facet) => total + filters[facet].length, 0);

// OU entre les valeurs d'un critère, ET entre les critères.
export const applyFilters = (items, filters, teamLabels, today) => (
  filterCount(filters) ? items.filter(item => passes(valuesOf(item, teamLabels, today), filters)) : items
);

const byLabel = (a, b) => (
  (a.zone || '').localeCompare(b.zone || '', 'fr', { numeric: true, sensitivity: 'base' })
  || a.label.localeCompare(b.label, 'fr', { numeric: true, sensitivity: 'base' })
);

// Choix proposés avec leur nombre de réclamations, compte tenu des autres critères. Une valeur choisie
// qui n'a plus de réclamation reste proposée, à 0, pour pouvoir être retirée.
export function filterOptions(items, filters, teamLabels, today) {
  const prepared = items.map(item => valuesOf(item, teamLabels, today));
  return Object.fromEntries(FACETS.map(facet => {
    const options = new Map(filters[facet].map(value => [value, { value, label: value.split('|').pop(), count: 0 }]));
    prepared.forEach(values => {
      const counted = passes(values, filters, facet);
      new Map(values[facet].map(entry => [entry.value, entry])).forEach((entry, value) => {
        const count = options.get(value)?.count || 0;
        options.set(value, { ...entry, ...(count ? options.get(value) : null), count: count + (counted ? 1 : 0) });
      });
    });
    const kept = [...options.values()].filter(({ value, count }) => count > 0 || filters[facet].includes(value));
    if (!FIXED[facet]) return [facet, kept.sort(byLabel)];
    return [facet, FIXED[facet].flatMap(([value, labelKey]) => kept.filter(option => option.value === value).map(({ count }) => ({ value, labelKey, count })))];
  }));
}

// Retirer une zone retire aussi ses lieux choisis.
export function toggleFilter(filters, facet, value) {
  if (!filters[facet].includes(value)) return { ...filters, [facet]: [...filters[facet], value] };
  const next = { ...filters, [facet]: filters[facet].filter(entry => entry !== value) };
  if (facet === 'zones') next.units = next.units.filter(entry => !entry.startsWith(`${value}|`));
  return next;
}
