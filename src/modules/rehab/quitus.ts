import { newId, type Logement, type Photo, type QuitusBrouillon, type QuitusContenu, type QuitusField, type QuitusModele, type QuitusSection, type RehabContext, type SousEtape, type Tache } from './types';

export const QUITUS_ATTESTATION = 'Je confirme avoir pris connaissance du détail des travaux et des éventuelles réserves indiquées dans ce document.';
export const DEFAULT_CHOICES = ['RAS', 'Conforme', 'Réserve'];
export const DEFAULT_CASE_LABELS: [string, string] = ['Fait', 'Pas fait'];

export function caseOptions(champ: Extract<QuitusField, { type: 'case' }>): { labels: [string, string]; values: [boolean, boolean] } {
  if (typeof champ.valeur === 'boolean') return { labels: [champ.libelle, champ.libelle.trim().toLocaleLowerCase('fr') === 'autre option' ? 'Option supplémentaire' : 'Autre option'], values: [champ.valeur, false] };
  return { labels: champ.caseLabels ?? DEFAULT_CASE_LABELS, values: champ.valeur };
}

export const DEFAULT_QUITUS_MODELE: QuitusModele = {
  id: 'default',
  nom: 'Quitus standard',
  sections: [{ id: 'default-section', titre: 'Réception des travaux', champs: [
    { id: 'default-etat', type: 'choix', libelle: 'État des travaux' },
    { id: 'default-reserve', type: 'commentaire', libelle: 'Observations / réserves' },
    { id: 'default-photo', type: 'photo', libelle: 'Photos' },
  ] }],
};

function emptyField(champ: QuitusModele['sections'][number]['champs'][number], id: string): QuitusField {
  const base = { id, libelle: champ.libelle };
  switch (champ.type) {
    case 'case': return { ...base, type: 'case', valeur: [false, false], caseLabels: [...(champ.caseLabels ?? DEFAULT_CASE_LABELS)] };
    case 'texte': return { ...base, type: 'texte', valeur: '' };
    case 'commentaire': return { ...base, type: 'commentaire', valeur: '' };
    case 'choix': return { ...base, type: 'choix', valeur: '', ...(champ.options ? { options: [...champ.options] } : {}) };
    case 'nombre': return { ...base, type: 'nombre', valeur: null };
    case 'photo': return { ...base, type: 'photo', valeur: [] };
    case 'datetime': return { ...base, type: 'datetime', valeur: '' };
    case 'signature': return { ...base, type: 'signature', valeur: '' };
  }
}

export function sectionsFromModel(modele: QuitusModele, freshIds = true): QuitusSection[] {
  return modele.sections.map((section) => ({
    id: freshIds ? newId() : section.id,
    titre: section.titre,
    champs: section.champs.map((champ) => emptyField(champ, freshIds ? newId() : champ.id)),
    photos: [],
  }));
}

export function assignQuitusModel(tache: Tache, modele: QuitusModele): Tache {
  if (tache.type !== 'standard') throw new Error('Un modèle ne peut être assigné qu’à une tâche Marché.');
  return {
    ...tache,
    quitusModele: { id: modele.id, nom: modele.nom },
    quitusBrouillon: { ...quitusDraft(tache), sections: sectionsFromModel(modele) },
  };
}

export const taskPhotos = (tache: Tache): Photo[] => [
  ...(tache.photoDataUrl ? [{ id: 'legacy', dataUrl: tache.photoDataUrl, meta: tache.photoMeta }] : []),
  ...(tache.photos ?? []),
];

const sectionHasEvidence = (section: QuitusSection): boolean =>
  section.photos.length > 0 || (section.champs ?? []).some((champ) => champ.type === 'photo' && champ.valeur.length > 0);

export const hasTaskEvidence = (tache: Tache): boolean =>
  taskPhotos(tache).length > 0
  || Boolean(tache.quitus?.contenu?.photos.length)
  || Boolean(tache.quitus?.contenu?.sections?.some(sectionHasEvidence))
  || Boolean(tache.quitusBrouillon?.sections?.some(sectionHasEvidence));

export const lineStatus = (ligne: SousEtape): 'À faire' | 'Validé' | 'Réserve' =>
  ligne.reserve ? 'Réserve' : ligne.faite ? 'Validé' : 'À faire';

export const cloneSections = (sections: QuitusSection[]): QuitusSection[] =>
  sections.map((section) => ({ ...section, champs: section.champs.map((champ): QuitusField => champ.type === 'photo' ? { ...champ, valeur: champ.valeur.map((photo) => ({ ...photo })) } : champ.type === 'case' ? { ...champ, valeur: typeof champ.valeur === 'boolean' ? champ.valeur : [...champ.valeur], caseLabels: champ.caseLabels ? [...champ.caseLabels] : undefined } : champ.type === 'choix' && champ.options ? { ...champ, options: [...champ.options] } : { ...champ }), photos: section.photos.map((photo) => ({ ...photo })) }));

export function duplicateSectionStructure(sections: QuitusSection[]): QuitusSection[] {
  return sections.map((section) => ({
    id: newId(),
    titre: section.titre,
    photos: [],
    champs: section.champs.map((champ): QuitusField => {
      const base = { id: newId(), libelle: champ.libelle };
      switch (champ.type) {
        case 'case': return { ...base, type: 'case', valeur: [false, false], caseLabels: [...caseOptions(champ).labels] };
        case 'texte': return { ...base, type: 'texte', valeur: '' };
        case 'commentaire': return { ...base, type: 'commentaire', valeur: '' };
        case 'choix': return { ...base, type: 'choix', valeur: '', ...(champ.options ? { options: [...champ.options] } : {}) };
        case 'nombre': return { ...base, type: 'nombre', valeur: null };
        case 'photo': return { ...base, type: 'photo', valeur: [] };
        case 'datetime': return { ...base, type: 'datetime', valeur: '' };
        case 'signature': return { ...base, type: 'signature', valeur: '' };
      }
    }),
  }));
}

export const quitusDraft = (tache: Tache): QuitusBrouillon => {
  const source = tache.quitusBrouillon ?? tache.quitus?.contenu;
  const sections = cloneSections(source?.sections ?? (!source && !tache.quitus && tache.type === 'standard' ? sectionsFromModel(DEFAULT_QUITUS_MODELE, false) : []));
  return {
    lignes: (source?.lignes ?? tache.sousEtapes).map((ligne) => ({ ...ligne })),
    observations: source?.observations ?? tache.observations ?? '',
    sections: sections.map((section) => ({ ...section, champs: section.champs.map((champ): QuitusField => {
      if (champ.type !== 'case' || typeof champ.valeur !== 'boolean') return champ;
      const { labels, values } = caseOptions(champ);
      return { ...champ, valeur: values, caseLabels: labels };
    }) })),
    intervention: source?.intervention ? { ...source.intervention } : undefined,
  };
};

export const fieldValue = (champ: QuitusField): string => {
  if (champ.type === 'case') {
    if (typeof champ.valeur === 'boolean') return champ.valeur ? 'Coché' : 'Non coché';
    const { labels, values } = caseOptions(champ);
    return labels.map((label, index) => `${label} : ${values[index] ? 'Coché' : 'Non coché'}`).join('  |  ');
  }
  if (champ.type === 'photo') return `${champ.valeur.length} photo${champ.valeur.length > 1 ? 's' : ''}`;
  if (champ.type === 'signature') return champ.valeur ? 'Renseignée' : 'Non renseignée';
  if (champ.type === 'datetime' && champ.valeur) {
    const date = new Date(champ.valeur);
    return Number.isNaN(date.getTime()) ? `Date invalide : ${champ.valeur}` : date.toLocaleString('fr-FR');
  }
  return champ.valeur === '' || champ.valeur === null ? 'Non renseigné' : String(champ.valeur);
};

export const validateQuitusDraft = (draft: QuitusBrouillon): string => {
  if (draft.lignes.some((ligne) => !ligne.libelle.trim())) return 'Renseignez ou supprimez chaque ligne de prestation.';
  if ((draft.sections ?? []).some((section) => !section.titre.trim())) return 'Renseignez le titre de chaque section.';
  if ((draft.sections ?? []).some((section) => section.champs.some((champ) => !champ.libelle.trim()))) return 'Renseignez le libellé de chaque champ.';
  if ((draft.sections ?? []).some((section) => section.champs.some((champ) => champ.type === 'case' && champ.caseLabels && (!champ.caseLabels[0].trim() || !champ.caseLabels[1].trim() || champ.caseLabels[0].trim().toLocaleLowerCase('fr') === champ.caseLabels[1].trim().toLocaleLowerCase('fr'))))) return 'Renseignez deux libellés de case distincts.';
  return '';
};

export function quitusContent(tache: Tache, logement: Logement, ctx: RehabContext): QuitusContenu {
  const { batiment, cage, etage, numero, typologie, locataire, telephone } = logement;
  return {
    chantier: ctx.chantier,
    logement: { batiment, cage, etage, numero, typologie, locataire, telephone },
    titre: tache.titre,
    type: tache.type,
    interventionFaite: tache.faite,
    lignes: (tache.quitusBrouillon?.lignes ?? tache.sousEtapes).map((ligne) => ({ ...ligne })),
    observations: tache.quitusBrouillon?.observations ?? tache.observations ?? '',
    photos: taskPhotos(tache).map((photo) => ({ ...photo })),
    sections: quitusDraft(tache).sections,
    intervention: tache.quitusBrouillon?.intervention ? { ...tache.quitusBrouillon.intervention } : undefined,
    modele: tache.quitusModele ? { ...tache.quitusModele } : undefined,
  };
}

export function quitusDocument(tache: Tache, logement: Logement, ctx: RehabContext): { content: QuitusContenu; legacy: boolean } {
  const legacy = Boolean(tache.quitus && !tache.quitus.contenu);
  return {
    legacy,
    content: tache.quitus?.contenu ?? quitusContent(legacy ? { ...tache, quitusBrouillon: undefined } : tache, logement, ctx),
  };
}
