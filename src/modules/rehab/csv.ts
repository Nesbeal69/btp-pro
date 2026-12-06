import type { LogementDraft } from './types';
import { extractSynoptic, validateDraft } from './synoptic';

/** Parseur CSV (guillemets, séparateur , ou ; détecté automatiquement). */
export const parseCsv = (text: string, keepBlankRows = false): string[][] => {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return keepBlankRows ? rows : rows.filter((r) => r.some((v) => v.trim() !== ''));
};

const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const ALIASES: Record<keyof LogementDraft, string[]> = {
  batiment: ['batiment', 'bat', 'immeuble'],
  cage: ['cage', 'escalier', 'entree'],
  etage: ['etage', 'niveau'],
  numero: ['numero', 'num', 'logement', 'lot', 'porte'],
  typologie: ['typologie', 'type', 'typ'],
  locataire: ['locataire', 'nom', 'occupant'],
  telephone: ['telephone', 'tel', 'phone', 'mobile'],
  consignes: ['consignes', 'consigne', 'acces', 'remarques', 'observations'],
};

export interface CsvPreviewRow {
  ligne: number;
  colonne?: number;
  texteSource?: string;
  draft: LogementDraft;
  erreurs: string[];
  avertissements?: string[];
}

export const rowsToDrafts = (rows: string[][]): { preview: CsvPreviewRow[]; colonnesInconnues: string[]; format: 'synoptique' | 'tableau' } => {
  const synoptic = extractSynoptic(rows);
  if (synoptic) return { preview: synoptic, colonnesInconnues: [], format: 'synoptique' };
  const headerRow = rows.findIndex((row) => row.some((value) => value.trim()));
  if (headerRow < 0 || headerRow === rows.length - 1) return { preview: [], colonnesInconnues: [], format: 'tableau' };
  const headers = rows[headerRow].map(norm);
  const index = {} as Record<keyof LogementDraft, number>;
  (Object.keys(ALIASES) as (keyof LogementDraft)[]).forEach((k) => {
    index[k] = headers.findIndex((h) => ALIASES[k].includes(h));
  });
  const known = new Set(Object.values(index));
  const colonnesInconnues = rows[headerRow].filter((_, i) => !known.has(i));
  const preview = rows.slice(headerRow + 1).flatMap((r, i): CsvPreviewRow[] => {
    if (!r.some((value) => value.trim())) return [];
    const get = (k: keyof LogementDraft) => (index[k] >= 0 ? (r[index[k]] ?? '').trim() : '');
    const draft: LogementDraft = {
      batiment: get('batiment'),
      cage: get('cage'),
      etage: get('etage'),
      numero: get('numero'),
      typologie: get('typologie'),
      locataire: get('locataire'),
      telephone: get('telephone'),
      consignes: get('consignes'),
    };
    return [{ ligne: headerRow + i + 2, draft, erreurs: validateDraft(draft) }];
  });
  return { preview, colonnesInconnues, format: 'tableau' };
};

export interface SpreadsheetSheet {
  name: string;
  rows: string[][];
}

export const readSpreadsheetSheets = async (file: File): Promise<SpreadsheetSheet[]> => {
  if (/\.xlsx?$/i.test(file.name)) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    if (!wb.SheetNames.length) throw new Error('Le fichier Excel ne contient aucune feuille exploitable.');
    return wb.SheetNames.map((name) => {
      const sheet = wb.Sheets[name];
      if (!sheet) throw new Error(`Impossible de lire la feuille « ${name} ».`);
      const range = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : null;
      const rows = range ? XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1, raw: false, defval: '', blankrows: true,
        range: { s: { r: 0, c: 0 }, e: range.e },
      }).map((row) => row.map((cell) => String(cell ?? ''))) : [];
      return { name, rows };
    });
  }
  return [{ name: file.name, rows: parseCsv(await file.text(), true) }];
};

export const readSpreadsheetFile = async (file: File): Promise<string[][]> =>
  (await readSpreadsheetSheets(file))[0].rows;
