// Export Excel du Planning : les lignes affichées à l'écran, rien de plus (aucune lecture).
import { XLSX_MIME, XLSX_STYLES as S, buildXlsx, excelDateSerial } from './xlsxWriter.js';

export function planningSheets(rows, { title, subtitle, columns, slotLabel, teamNames = new Map() }) {
  const lines = rows.flatMap(row => row.tasks.map(task => [
    row.date ? { v: excelDateSerial(row.date), s: S.DATE } : { v: '', s: S.TEXT },
    ...[
      slotLabel(task.slotType), task.time, row.people, teamNames.get(row.teamId) || '', task.category, task.place,
      [task.work, task.description].filter(Boolean).join('\n'), row.files.map(file => file.name).filter(Boolean).join(', '),
    ].map(v => ({ v: v || '', s: S.TEXT })),
  ]));
  const header = 4;
  return [{
    name: title,
    columns: [12, 14, 16, 30, 18, 18, 24, 60, 30].map(width => ({ width })),
    freezeRows: header,
    autoFilter: { row: header, columns: columns.length, lastRow: header + lines.length },
    rows: [[{ v: title, s: S.TITLE }], [{ v: subtitle, s: S.SUBTITLE }], [], columns.map(v => ({ v, s: S.HEADER })), ...lines],
  }];
}

export function downloadPlanningXlsx(rows, options, fileName) {
  const url = URL.createObjectURL(new Blob([buildXlsx(planningSheets(rows, options))], { type: XLSX_MIME }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
