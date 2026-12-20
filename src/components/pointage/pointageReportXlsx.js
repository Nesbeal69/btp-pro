// Classeur Excel du rapport de pointage : onglet « Récapitulatif » (par membre + total) et onglet
// « Détail » (une ligne par jour). Heures et dates sont de vraies valeurs Excel (tri, filtres, sommes).
import { XLSX_STYLES as S, buildXlsx, excelDateSerial } from '../../utils/xlsxWriter.js';

// labels : comme le PDF (columns, summaryColumns, summaryTitle, detailTitle, total, dayType, state,
// teamName, brand, title, project, period, generated).
export function reportToXlsxSheets(report, labels) {
  const c = labels.columns;
  const s = labels.summaryColumns;
  const memberRows = report.members.map(member => [
    { v: member.name, s: S.TEXT },
    { v: labels.teamName(member.teamId), s: S.TEXT },
    { v: member.totals.presentDays, s: S.INTEGER },
    { v: member.totals.leaveDays, s: S.INTEGER },
    { v: member.totals.absenceDays, s: S.INTEGER },
    { v: member.totals.hours, s: S.HOURS },
    { v: member.totals.validatedHours, s: S.HOURS },
    { v: member.totals.pending, s: S.INTEGER },
  ]);
  const summaryHeaderRow = 5;
  const summary = {
    name: labels.summaryTitle,
    columns: [30, 20, 12, 12, 13, 12, 14, 12].map(width => ({ width })),
    rowHeights: { 0: 24, [summaryHeaderRow - 1]: 30 },
    freezeRows: summaryHeaderRow,
    autoFilter: { row: summaryHeaderRow, columns: 8, lastRow: summaryHeaderRow + memberRows.length },
    rows: [
      [{ v: `${labels.brand} — ${labels.title}`, s: S.TITLE }],
      [{ v: [labels.project, labels.period].filter(Boolean).join(' · '), s: S.SUBTITLE }],
      [{ v: labels.generated, s: S.SUBTITLE }],
      [],
      [s.member, s.team, s.presentDays, s.leaveDays, s.absenceDays, s.hours, s.validatedHours, s.pending].map(v => ({ v, s: S.HEADER })),
      ...memberRows,
      [
        { v: labels.total, s: S.TOTAL_TEXT },
        { v: '', s: S.TOTAL_TEXT },
        { v: report.totals.presentDays, s: S.TOTAL_INTEGER },
        { v: report.totals.leaveDays, s: S.TOTAL_INTEGER },
        { v: report.totals.absenceDays, s: S.TOTAL_INTEGER },
        { v: report.totals.hours, s: S.TOTAL_HOURS },
        { v: report.totals.validatedHours, s: S.TOTAL_HOURS },
        { v: report.totals.pending, s: S.TOTAL_INTEGER },
      ],
    ],
  };

  const detailRows = report.members.flatMap(member => member.days.map(day => [
    { v: member.name, s: S.TEXT },
    { v: labels.teamName(member.teamId), s: S.TEXT },
    { v: excelDateSerial(day.date), s: S.DATE },
    { v: labels.dayType(day.dayType), s: S.TEXT },
    { v: labels.state(day), s: S.TEXT },
    { v: day.hours, s: S.HOURS },
    { v: day.startTime, s: S.TEXT },
    { v: day.endTime, s: S.TEXT },
    { v: day.reason, s: S.TEXT },
  ]));
  const detail = {
    name: labels.detailTitle,
    columns: [28, 18, 12, 12, 22, 9, 8, 8, 42].map(width => ({ width })),
    rowHeights: { 0: 30 },
    freezeRows: 1,
    autoFilter: { row: 1, columns: 9, lastRow: 1 + detailRows.length },
    rows: [
      [c.member, c.team, c.date, c.type, c.status, c.hours, c.start, c.end, c.reason].map(v => ({ v, s: S.HEADER })),
      ...detailRows,
    ],
  };
  return [summary, detail];
}

export function reportToXlsx(report, labels, now = new Date()) {
  return buildXlsx(reportToXlsxSheets(report, labels), now);
}
