export type TacheType = 'standard' | 'imprevu' | 'ts';
export type TsScope = 'tous' | 'logement' | 'certains';

export const TS_SCOPE_LABELS: Record<TsScope, string> = {
  tous: 'Tous les logements à la création',
  logement: 'Ce logement uniquement',
  certains: 'Certains logements',
};

export interface SousEtape {
  id: string;
  libelle: string;
  faite: boolean;
  reserve?: boolean;
}

export interface PhotoMeta {
  prisLe: string; // ISO
  operateur: string;
  chantier: string;
  largeur: number;
  hauteur: number;
}

export interface Photo {
  id: string;
  dataUrl: string;
  meta?: PhotoMeta;
}

export type QuitusField = { id: string; libelle: string } & (
  | { type: 'case'; valeur: boolean | [boolean, boolean]; caseLabels?: [string, string] }
  | { type: 'texte' | 'commentaire'; valeur: string }
  | { type: 'datetime'; valeur: string }
  | { type: 'signature'; valeur: string }
  | { type: 'choix'; valeur: string; options?: string[] }
  | { type: 'nombre'; valeur: number | null }
  | { type: 'photo'; valeur: Photo[] }
);

export interface QuitusModele {
  id: string;
  nom: string;
  sections: { id: string; titre: string; champs: { id: string; libelle: string; type: QuitusField['type']; options?: string[]; caseLabels?: [string, string] }[] }[];
}

export interface QuitusSection {
  id: string;
  titre: string;
  champs: QuitusField[];
  photos: Photo[];
}

export interface QuitusIntervention {
  adresse: string;
  allee: string;
  dateIntervention: string;
  intervenants: string;
}

export interface QuitusContenu {
  chantier: string;
  logement: Pick<Logement, 'batiment' | 'cage' | 'etage' | 'numero' | 'typologie' | 'locataire' | 'telephone'>;
  titre: string;
  type: TacheType;
  interventionFaite: boolean;
  lignes: SousEtape[];
  observations: string;
  photos: Photo[];
  sections?: QuitusSection[];
  intervention?: QuitusIntervention;
  attestation?: string;
  modele?: { id: string; nom: string };
}

export interface QuitusBrouillon {
  lignes: SousEtape[];
  observations: string;
  sections?: QuitusSection[];
  intervention?: QuitusIntervention;
}

export interface Quitus {
  signePar: string;
  date: string; // ISO
  signatureDataUrl: string;
  contenu?: QuitusContenu;
}

export interface Tache {
  id: string;
  titre: string;
  type: TacheType;
  sousEtapes: SousEtape[];
  faite: boolean;
  photoDataUrl?: string;
  photoMeta?: PhotoMeta;
  photos?: Photo[];
  observations?: string;
  quitusBrouillon?: QuitusBrouillon;
  quitus?: Quitus;
  quitusModele?: { id: string; nom: string };
  presetId?: string;
  porteeTs?: TsScope;
}

export interface Logement {
  id: string;
  batiment: string;
  cage: string;
  etage: string;
  numero: string;
  typologie: string;
  locataire: string;
  telephone: string;
  consignes: string;
  taches: Tache[];
}

export type LogementDraft = Omit<Logement, 'id' | 'taches'>;

export interface PresetTache {
  id: string;
  titre: string;
  sousEtapes: string[];
}

export interface RehabContext {
  chantier: string;
  operateur: string;
}

export const TYPE_LABELS: Record<TacheType, string> = {
  standard: 'Marché',
  imprevu: 'Imprévu',
  ts: 'TS',
};

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const logementLabel = (l: Logement): string =>
  `Bât. ${l.batiment}${l.cage ? ` · Cage ${l.cage}` : ''} · Étage ${l.etage} · Log. ${l.numero}`;

export const progression = (t: Tache): number => {
  if (t.sousEtapes.length === 0) return t.faite ? 100 : 0;
  return Math.round((t.sousEtapes.filter((s) => s.faite).length / t.sousEtapes.length) * 100);
};
