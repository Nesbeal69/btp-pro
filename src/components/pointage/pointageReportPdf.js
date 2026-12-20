// PDF imprimable du rapport de pointage (jspdf, chargé seulement au clic).
// En-tête BÂTIR+ PRO, chantier (nom uniquement, jamais le code), période, récapitulatif par membre,
// total des heures, puis détail jour par jour avec le statut.

// Les polices standard de jsPDF couvrent le jeu Windows-1252 : les autres lettres accentuées
// (roumain ș, ț, ă…) sont ramenées à leur lettre de base pour rester lisibles.
const WINDOWS_1252_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function pdfSafe(value) {
  return Array.from(String(value ?? '')).map(char => {
    if (char.charCodeAt(0) <= 0xff || WINDOWS_1252_EXTRAS.has(char)) return char;
    const base = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return Array.from(base).map(part => (part.charCodeAt(0) <= 0xff ? part : '?')).join('');
  }).join('');
}

const PAGE = { width: 210, height: 297, margin: 14 };
const LINE = 6;

// labels : comme reportToCsv, plus { brand, title, project, period, generated, detailTitle, memberTotal(totals) }
export async function downloadPointageReportPdf(report, labels, { fileName, formatHours }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const right = PAGE.width - PAGE.margin;
  let y = PAGE.margin;

  const text = (value, x, top, options) => doc.text(pdfSafe(value), x, top, options);
  const fit = (value, width) => doc.splitTextToSize(pdfSafe(value), width)[0] || '';
  const ensure = height => {
    if (y + height <= PAGE.height - PAGE.margin - 6) return false;
    doc.addPage();
    y = PAGE.margin;
    return true;
  };

  // En-tête
  doc.setFillColor(23, 37, 84);
  doc.rect(0, 0, PAGE.width, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  text(labels.brand, PAGE.margin, 12);
  doc.setFontSize(11);
  text(labels.title, PAGE.margin, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  text([labels.project, labels.period].filter(Boolean).join('  ·  '), PAGE.margin, 25);
  text(labels.generated, right, 12, { align: 'right' });
  doc.setTextColor(15, 23, 42);
  y = 40;

  const table = (columns, rows, { header = true, boldLast = false } = {}) => {
    const drawHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.rect(PAGE.margin, y - 4.2, right - PAGE.margin, LINE, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      let x = PAGE.margin + 1.5;
      columns.forEach(column => {
        text(fit(column.label, column.width - 2), column.align === 'right' ? x + column.width - 3 : x, y, column.align === 'right' ? { align: 'right' } : undefined);
        x += column.width;
      });
      y += LINE;
    };
    if (header) drawHeader();
    rows.forEach((row, index) => {
      if (ensure(LINE) && header) drawHeader();
      const last = boldLast && index === rows.length - 1;
      doc.setFont('helvetica', last ? 'bold' : 'normal');
      doc.setFontSize(8);
      let x = PAGE.margin + 1.5;
      columns.forEach((column, columnIndex) => {
        const value = fit(row[columnIndex], column.width - 2);
        text(value, column.align === 'right' ? x + column.width - 3 : x, y, column.align === 'right' ? { align: 'right' } : undefined);
        x += column.width;
      });
      doc.setDrawColor(226, 232, 240);
      doc.line(PAGE.margin, y + 1.8, right, y + 1.8);
      y += LINE;
    });
  };

  // Récapitulatif par membre
  const s = labels.summaryColumns;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  text(labels.summaryTitle, PAGE.margin, y);
  y += 7;
  table([
    { label: s.member, width: 50 },
    { label: s.team, width: 32 },
    { label: s.presentDays, width: 17, align: 'right' },
    { label: s.leaveDays, width: 17, align: 'right' },
    { label: s.absenceDays, width: 17, align: 'right' },
    { label: s.hours, width: 19, align: 'right' },
    { label: s.validatedHours, width: 19, align: 'right' },
    { label: s.pending, width: 11, align: 'right' },
  ], [
    ...report.members.map(member => [
      member.name, labels.teamName(member.teamId), member.totals.presentDays, member.totals.leaveDays,
      member.totals.absenceDays, formatHours(member.totals.hours), formatHours(member.totals.validatedHours), member.totals.pending,
    ]),
    [labels.total, '', report.totals.presentDays, report.totals.leaveDays, report.totals.absenceDays,
      formatHours(report.totals.hours), formatHours(report.totals.validatedHours), report.totals.pending],
  ], { boldLast: true });

  // Détail par membre et par jour
  const c = labels.columns;
  const detailColumns = [
    { label: c.date, width: 40 },
    { label: c.type, width: 24 },
    { label: c.status, width: 36 },
    { label: c.hours, width: 16, align: 'right' },
    { label: `${c.start} – ${c.end}`, width: 26 },
    { label: c.reason, width: 40 },
  ];
  y += 6;
  ensure(14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  text(labels.detailTitle, PAGE.margin, y);
  y += 8;
  report.members.forEach(member => {
    ensure(LINE * 3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    text(member.name, PAGE.margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    text(labels.memberTotal(member.totals), right, y, { align: 'right' });
    y += 6;
    table(detailColumns, member.days.map(day => [
      labels.date(day.date), labels.dayType(day.dayType), labels.state(day), formatHours(day.hours),
      day.startTime && day.endTime ? `${day.startTime} – ${day.endTime}` : '', day.reason,
    ]));
    y += 4;
  });

  // Pied de page : numéros de page
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    text(`${labels.brand} · ${page} / ${pages}`, right, PAGE.height - 8, { align: 'right' });
  }
  doc.save(fileName);
}
