import type { CsvPreviewRow } from './csv';
import type { LogementDraft } from './types';

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const buildingHeader = (value: string) => plain(value).match(/\bLOGEMENTS?\s+BAT(?:IMENT)?\.?\s*(?:N[°O.]?\s*)?([A-Z0-9][A-Z0-9-]*)\b/);
const isFloor = (value: string) => /^(?:RDC|R\s*\+\s*\d+)$/i.test(value.trim());
const isFloorHeader = (value: string) => plain(value).trim() === 'ETAGE';
const position = (value: string): string => {
  const label = plain(value).replace(/\s+/g, ' ').trim();
  if (!/^(?:LGT|LOGEMENT)\b/.test(label)) return '';
  if (/\bGAUCHE\b/.test(label)) return 'Gauche';
  if (/\bCENTRE\b/.test(label)) return 'Centre';
  if (/\bDROITE\b/.test(label)) return 'Droite';
  return '';
};

const noteMarker = /(?:^|\s)(?=(?:RV|RDV|RENDEZ[- ]VOUS|CONTACT|RESTRUCTURATION|DEMOLITION|VACANT(?:E)?|VIDE|REFUS|DISPO(?:NIBLE)?|ABSEN(?:T|TE|CE)|ANNULE(?:E)?|A REPLANIFIER|TRAVAUX|INSALUBRE|SQUAT(?:TE)?|FERME(?:E)?|OCCUPE(?:E)?|A PREVOIR)\b|=>)/i;

function parseHousing(text: string, batiment: string, etage: string, cage: string): LogementDraft {
  const clean = text.replace(/\s+/g, ' ').trim();
  const number = clean.match(/^(?:(?:LGT|LOGEMENT)\s*(?:N\s*[°ºo.]?\s*)?)?(\d+[A-Za-z]?)(?=\s|$)/i);
  const rest = number ? clean.slice(number[0].length).trim() : clean;
  const type = rest.match(/^(T\s*\d+(?:\s*(?:BIS|TER))?)(?=\s|$)/i);
  const remaining = type ? rest.slice(type[0].length).trim() : rest;
  const marker = remaining.search(noteMarker);
  return {
    batiment,
    cage,
    etage,
    numero: number?.[1] ?? '',
    typologie: type ? type[1].replace(/\s+/g, '').toUpperCase() : '',
    locataire: number ? (marker < 0 ? remaining : remaining.slice(0, marker)).trim().replace(/[\s/,;]+$/, '') : '',
    telephone: '',
    consignes: number ? (marker < 0 ? '' : remaining.slice(marker).trim()) : remaining,
  };
}

export function extractSynoptic(rows: string[][]): CsvPreviewRow[] | null {
  let detected = false;
  let buildings: { column: number; name: string }[] = [];
  let labels: string[] = [];
  let floorColumns: number[] = [];
  let awaitingLabels = false;
  const preview: CsvPreviewRow[] = [];

  rows.forEach((row, rowIndex) => {
    const headers = row.flatMap((cell, column) => {
      const match = buildingHeader(cell);
      return match ? [{ column, name: match[1] }] : [];
    });
    if (headers.length) {
      buildings = headers;
      labels = [];
      floorColumns = [];
      awaitingLabels = true;
      return;
    }

    if (awaitingLabels && row.some(isFloorHeader) && row.some((cell) => position(cell))) {
      labels = row;
      floorColumns = row.flatMap((cell, column) => isFloorHeader(cell) ? [column] : []);
      detected = true;
      awaitingLabels = false;
      return;
    }
    if (awaitingLabels || !floorColumns.length) return;

    const floor = floorColumns.map((column) => row[column]?.trim() ?? '').find(isFloor);
    if (!floor) return;

    row.forEach((cell, column) => {
      const text = cell.trim();
      if (!text || /^[-–—]+$/.test(text) || isFloor(text)) return;
      const building = [...buildings].reverse().find((item) => item.column <= column);
      if (!building) return;
      const draft = parseHousing(text, building.name, floor, position(labels[column] ?? ''));
      preview.push({
        ligne: rowIndex + 1,
        colonne: column + 1,
        texteSource: text,
        draft,
        erreurs: validateDraft(draft),
        avertissements: draft.cage ? [] : ['Position sur le palier non reconnue'],
      });
    });
  });
  return detected ? preview : null;
}

export function validateDraft(draft: LogementDraft): string[] {
  const errors: string[] = [];
  if (!draft.batiment.trim()) errors.push('Bâtiment manquant');
  if (!draft.numero.trim()) errors.push('Numéro manquant');
  return errors;
}
