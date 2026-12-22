// Filtres par facettes des réclamations : valeurs tirées des réclamations chargées, fonctions pures.

/**
 * @typedef {'buildings'|'housings'|'floors'|'trades'|'reporters'|'occupants'} FacetId
 * @typedef {Record<FacetId, string[]>} ClaimFilters  Valeurs normalisées sélectionnées, par facette.
 * @typedef {{ value: string, label: string, count: number, building?: string }} FacetOption
 * @typedef {Record<FacetId, FacetOption[]>} ClaimFacets
 */

/** @type {FacetId[]} */
export const FACETS = ['buildings', 'housings', 'floors', 'trades', 'reporters', 'occupants'];
export const PRIMARY_FACETS = ['buildings', 'housings'];
export const EXTRA_FACETS = ['floors', 'trades', 'reporters', 'occupants'];

/** @returns {ClaimFilters} */
export const emptyClaimFilters = () => Object.fromEntries(FACETS.map(facet => [facet, []]));

const fold = value => String(value ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ').trim().toLowerCase();

// Préfixes recopiés par le terrain : « Bâtiment 13 », « BAT. 13 » et « 13 » désignent le même bâtiment.
const PREFIXES = {
  buildings: /^(batiments?|bat|bt|bldg|building)\b\.?\s*/,
  housings: /^(logements?|lgts?|appartements?|appts?|apts?|unit)\b\.?\s*/,
  floors: /^(etages?|niveau|niv|floor)\b\.?\s*/,
};
const stripPrefix = (facet, text) => (PREFIXES[facet] ? text.replace(PREFIXES[facet], '') : text);

/**
 * Clé de comparaison d'une valeur de facette : casse, accents, espaces et préfixe usuel ignorés ;
 * pour l'étage, « 2ème », « 2e » et « 2 » sont confondus, « RDC » vaut 0.
 */
export function normalizeFacetValue(facet, value) {
  let text = stripPrefix(facet, fold(value));
  if (facet === 'floors') {
    text = text.replace(/^(\d+)\s*(eme|er|ere|e|nd|rd|th|st)$/, '$1');
    if (/^(rdc|rez[- ]de[- ]chaussee|0)$/.test(text)) text = '0';
  }
  return text;
}

// Libellé affiché : la saisie d'origine, sans le préfixe ni les espaces superflus.
export const displayValue = (facet, value) => {
  const raw = String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const prefixLength = fold(raw).length - stripPrefix(facet, fold(raw)).length;
  return raw.slice(prefixLength).trim() || raw;
};

/**
 * Valeurs d'une ligne pour chaque facette (une réclamation peut viser plusieurs corps d'état).
 * Champs structurés (building, apartment, floor), sinon champs équivalents (unit, logement, etage).
 */
export function rowFacetValues(row, teamLabels = () => []) {
  const { item = {}, group = {} } = row;
  const building = group.building ?? item.building ?? '';
  const apartment = group.apartment ?? item.apartment ?? item.unit ?? item.logement ?? '';
  const floor = group.floor ?? item.floor ?? item.etage ?? '';
  const occupant = group.clientName ?? item.clientName ?? '';
  const values = {
    buildings: [building],
    housings: [apartment],
    floors: [floor],
    trades: teamLabels(item) || [],
    reporters: [item.createdBy],
    occupants: [occupant],
  };
  const keyed = {};
  FACETS.forEach(facet => {
    keyed[facet] = values[facet]
      .map(raw => ({ raw, value: normalizeFacetValue(facet, raw) }))
      .filter(entry => entry.value);
  });
  // Un logement n'existe que dans son bâtiment : « 171 » du bâtiment 23 n'est pas « 171 » du bâtiment 64.
  const buildingValue = normalizeFacetValue('buildings', building);
  keyed.housings = keyed.housings.map(entry => ({ ...entry, value: `${buildingValue}|${entry.value}`, building: displayValue('buildings', building) }));
  return keyed;
}

const matchesFacet = (entries, selected) => (
  !selected?.length || entries.some(entry => selected.includes(entry.value))
);

/** Vrai si la ligne passe toutes les facettes (OU entre valeurs d'une facette, ET entre facettes). */
export function matchesClaimFilters(row, filters, teamLabels, except = null) {
  const values = rowFacetValues(row, teamLabels);
  return FACETS.every(facet => facet === except || matchesFacet(values[facet], filters?.[facet]));
}

const compareLabels = (a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true, sensitivity: 'base' });

/**
 * Facettes disponibles avec leur nombre de réclamations. Le compteur d'une facette tient compte
 * des autres facettes choisies (ex. logements du ou des bâtiments sélectionnés), pas d'elle-même.
 * Une valeur sélectionnée absente des données reste listée avec 0 pour pouvoir être retirée.
 * @returns {ClaimFacets}
 */
export function extractClaimFacets(rows, filters = emptyClaimFilters(), teamLabels = () => []) {
  const prepared = rows.map(row => ({ row, values: rowFacetValues(row, teamLabels) }));
  const facets = {};
  FACETS.forEach(facet => {
    const options = new Map();
    prepared.forEach(({ values }) => {
      const others = FACETS.every(other => other === facet || matchesFacet(values[other], filters[other]));
      const seen = new Set();
      values[facet].forEach(entry => {
        if (seen.has(entry.value)) return;
        seen.add(entry.value);
        const option = options.get(entry.value) || { value: entry.value, label: displayValue(facet, entry.raw), count: 0, building: entry.building };
        if (others) option.count += 1;
        options.set(entry.value, option);
      });
    });
    (filters[facet] || []).forEach(value => {
      if (!options.has(value)) options.set(value, { value, label: value.split('|').pop(), count: 0 });
    });
    // Logements : seuls ceux des bâtiments choisis, et ceux déjà sélectionnés.
    facets[facet] = [...options.values()]
      .filter(option => option.count > 0 || (filters[facet] || []).includes(option.value))
      .sort(facet === 'housings'
        ? (a, b) => (a.building || '').localeCompare(b.building || '', 'fr', { numeric: true }) || compareLabels(a, b)
        : compareLabels);
  });
  return facets;
}

export const filterRowsByClaimFilters = (rows, filters, teamLabels) => (
  activeFilterCount(filters) ? rows.filter(row => matchesClaimFilters(row, filters, teamLabels)) : rows
);

export const activeFilterCount = filters => FACETS.reduce((total, facet) => total + (filters?.[facet]?.length || 0), 0);

export const toggleFilterValue = (filters, facet, value) => {
  const current = filters[facet] || [];
  return { ...filters, [facet]: current.includes(value) ? current.filter(entry => entry !== value) : [...current, value] };
};

// Retirer un bâtiment retire aussi ses logements sélectionnés.
export const removeFilterValue = (filters, facet, value) => {
  const next = { ...filters, [facet]: (filters[facet] || []).filter(entry => entry !== value) };
  if (facet === 'buildings') next.housings = next.housings.filter(entry => !entry.startsWith(`${value}|`));
  return next;
};

// Mémorisation par chantier (localStorage), tolérante aux données absentes ou corrompues.
export const claimFiltersStorageKey = projectCode => `btp.reclamations.filters.${fold(projectCode) || 'default'}`;

export function parseClaimFilters(text) {
  const filters = emptyClaimFilters();
  try {
    const parsed = JSON.parse(text || '{}');
    FACETS.forEach(facet => {
      if (Array.isArray(parsed?.[facet])) filters[facet] = [...new Set(parsed[facet].filter(value => typeof value === 'string' && value))];
    });
  } catch {
    // Valeur illisible : aucun filtre.
  }
  return filters;
}

// Mots de liaison saisis avec la valeur (« logement 171 », « bât 23 ») : ignorés par la recherche.
const SEARCH_STOP_WORDS = new Set(['batiment', 'batiments', 'bat', 'bt', 'logement', 'logements', 'lgt', 'appartement', 'appt', 'apt', 'etage', 'niveau', 'building', 'unit', 'floor']);

/**
 * Recherche générale sur une réclamation : bâtiment, logement, étage, occupant, description,
 * signalé par, corps d'état et passages. Chaque mot doit apparaître (casse et accents ignorés).
 */
export function matchesClaimSearch(row, query, teamLabels = () => []) {
  const words = fold(query).split(' ').map(word => word.replace(/\.$/, '')).filter(word => word && !SEARCH_STOP_WORDS.has(word));
  if (!words.length) return true;
  const { item = {}, group = {} } = row;
  const text = fold([
    group.building, group.apartment, group.floor, group.clientName,
    item.observation, item.createdBy, ...(teamLabels(item) || []),
    ...(item.passages || []).flatMap(passage => [passage.details, passage.author]),
  ].filter(Boolean).join(' '));
  return words.every(word => text.includes(word));
}

export const filterRowsBySearch = (rows, query, teamLabels) => (
  fold(query) ? rows.filter(row => matchesClaimSearch(row, query, teamLabels)) : rows
);
