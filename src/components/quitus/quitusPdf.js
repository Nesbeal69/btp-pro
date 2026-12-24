// PDF d'un quitus (jspdf, chargé au clic). Non signé : cadre vide pour une signature sur papier.
import { pdfSafe } from '../pointage/pointageReportPdf';
import { PLACE_FIELDS, quitusTitle, toMillis } from './quitusModel';

const MARGIN = 15;
const NAVY = [23, 37, 84];
const INK = [15, 23, 42];

// `readImage(photo)` renvoie la photo en data URL. Renvoie le document jsPDF.
export async function buildQuitusPdf({ quitus, projectName, t, locale, readImage }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - 2 * MARGIN;
  const bottom = pageHeight - 18;
  const signed = quitus.status === 'signed';
  let y = 40;

  const ensure = height => { if (y + height > bottom) { doc.addPage(); y = MARGIN + 4; } };
  const write = (value, { size = 10, bold = false, indent = 0 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...INK);
    for (const line of doc.splitTextToSize(pdfSafe(value), width - indent)) {
      ensure(5.5);
      doc.text(line, MARGIN + indent, y);
      y += 5.5;
    }
  };
  const heading = value => {
    ensure(20);
    y += 3;
    doc.setFillColor(232, 240, 249);
    doc.rect(MARGIN, y - 5, width, 8, 'F');
    write(value, { size: 11, bold: true, indent: 2 });
    y += 2.5;
  };
  const image = (dataUrl, maxWidth, maxHeight) => {
    const { width: w, height: h, fileType } = doc.getImageProperties(dataUrl);
    const ratio = Math.min(maxWidth / w, maxHeight / h);
    ensure(h * ratio + 4);
    doc.addImage(dataUrl, fileType, MARGIN, y - 3, w * ratio, h * ratio);
    y += h * ratio + 4;
  };
  const date = value => (toMillis(value) ? new Date(toMillis(value)).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' }) : '-');

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('BÂTIR+ PRO', MARGIN, 12);
  doc.setFontSize(10);
  doc.text(pdfSafe(t(signed ? 'quitus.status.signed' : 'quitus.pdf.unsigned')), pageWidth - MARGIN, 12, { align: 'right' });
  doc.setFontSize(11);
  doc.text(doc.splitTextToSize(pdfSafe(quitus.formName), width)[0] || '', MARGIN, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(doc.splitTextToSize(pdfSafe(projectName), width)[0] || '', MARGIN, 25);

  write(quitusTitle(quitus), { size: 13, bold: true });
  y += 1;
  write(`${t('quitus.columns.id')} : ${quitus.id}`, { size: 9 });
  for (const key of PLACE_FIELDS) if (quitus.place?.[key]?.trim()) write(`${t(`quitus.place.${key}`)} : ${quitus.place[key]}`);

  for (const section of quitus.sections) {
    heading(section.title);
    for (const item of section.fields) {
      const answer = quitus.answers?.[item.id];
      if (item.type === 'photo') {
        write(`${item.label} : ${answer?.length ? '' : t('quitus.noAnswer')}`, { bold: true });
        for (const photo of answer || []) image(await readImage(photo), 120, 90);
      } else if (item.type === 'signature') {
        write(`${item.label} : ${answer ? '' : t('quitus.noAnswer')}`, { bold: true });
        if (answer) image(answer, 70, 28);
      } else {
        write(item.label, { bold: true });
        write(answerText(item, answer, t, locale), { indent: 3 });
        y += 1;
      }
    }
  }

  ensure(75);
  heading(t('quitus.sign.title'));
  write(t('quitus.sign.attestation'));
  y += 2;
  if (signed) {
    image(quitus.signature, 80, 32);
    write(t('quitus.signedBy', { name: quitus.signerName, date: date(quitus.signedAt) }), { bold: true });
  } else {
    doc.setDrawColor(148, 163, 184);
    doc.rect(MARGIN, y, 80, 32);
    y += 38;
    write(t('quitus.pdf.paper'), { size: 9 });
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text(`${page} / ${pages}`, pageWidth - MARGIN, pageHeight - 8, { align: 'right' });
  }
  return doc;
}

export function answerText(item, answer, t, locale) {
  if (item.type === 'check') return t(answer ? 'quitus.checked' : 'quitus.unchecked');
  if (answer === undefined || answer === '') return t('quitus.noAnswer');
  if (item.type === 'datetime') return new Date(answer).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' });
  return String(answer);
}
