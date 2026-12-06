import { DEFAULT_QUITUS_MODELE } from './quitus';
import { taskRows, type TaskRow } from './taskViews';
import type { Logement, QuitusModele } from './types';
import { newId } from './types';

type Sections = QuitusModele['sections'];

export function copyModel(modele: QuitusModele): QuitusModele {
  return {
    id: newId(), nom: `${modele.nom} (copie)`,
    sections: modele.sections.map((section) => ({ ...section, id: newId(), champs: section.champs.map((champ) => ({ ...champ, id: newId(), options: champ.options ? [...champ.options] : undefined, caseLabels: champ.caseLabels ? [...champ.caseLabels] : undefined })) })),
  };
}

export function moveModelField(sections: Sections, sectionIndex: number, fieldIndex: number, direction: -1 | 1): Sections {
  const copy = sections.map((section) => ({ ...section, champs: [...section.champs] }));
  const section = copy[sectionIndex];
  if (!section || !section.champs[fieldIndex]) return copy;
  const next = fieldIndex + direction;
  if (next >= 0 && next < section.champs.length) {
    [section.champs[fieldIndex], section.champs[next]] = [section.champs[next], section.champs[fieldIndex]];
  } else {
    const target = copy[sectionIndex + direction];
    if (!target) return copy;
    const [field] = section.champs.splice(fieldIndex, 1);
    if (direction === -1) target.champs.push(field); else target.champs.unshift(field);
  }
  return copy;
}

export interface QuitusRecord extends TaskRow {
  kind: 'signe' | 'brouillon' | 'vierge';
  modelId: string | null;
  modelName: string;
}

export interface QuitusGroup {
  id: string | null;
  name: string;
  model?: QuitusModele;
  records: QuitusRecord[];
}

export function quitusGroups(logements: Logement[], models: QuitusModele[]): QuitusGroup[] {
  const groups: QuitusGroup[] = [DEFAULT_QUITUS_MODELE, ...models].map((model) => ({ id: model.id, name: model.nom, model, records: [] }));
  const add = (row: TaskRow, kind: QuitusRecord['kind'], model?: { id: string; nom: string }) => {
    const id = model?.id ?? null;
    let group = groups.find((item) => item.id === id);
    if (!group) {
      group = { id, name: model ? `${model.nom} (modèle supprimé)` : 'Quitus historiques et sans modèle identifié', records: [] };
      groups.push(group);
    }
    group.records.push({ ...row, kind, modelId: id, modelName: model?.nom ?? 'Modèle non identifié' });
  };
  for (const row of taskRows(logements)) {
    const { tache } = row;
    if (tache.quitus) add(row, 'signe', tache.quitus.contenu?.modele);
    if (tache.quitusBrouillon) add(row, 'brouillon', tache.quitusModele);
    else if (!tache.quitus) add(row, 'vierge', tache.quitusModele ?? (tache.type === 'standard' ? DEFAULT_QUITUS_MODELE : undefined));
  }
  return groups;
}

export function recordCounts(records: QuitusRecord[]) {
  return {
    enregistrés: records.filter((record) => record.kind !== 'vierge').length,
    signés: records.filter((record) => record.kind === 'signe').length,
    vierges: records.filter((record) => record.kind === 'vierge').length,
  };
}
