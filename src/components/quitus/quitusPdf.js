// PDF d'un quitus (jspdf, chargé au clic). Non signé : cadre vide pour une signature sur papier.
import { pdfSafe } from '../pointage/pointageReportPdf';
import { headerLines, PLACE_FIELDS, toMillis } from './quitusModel';

const MARGIN = 15;
const INK = [15, 23, 42];
const GREY = [71, 85, 105];
const LOGO = { width: 55, height: 26 };
const SITE = 'https://batirpluspro.com';

// `header` : en-tête du dossier (brouillon) ou figé à la signature ; `logo` : data URL, ou null.
// `appLogo` : petit logo BÂTIR+ PRO du pied de page (data URL), ou null.
// `readImage(photo)` renvoie la photo en data URL. Renvoie le document jsPDF.
export async function buildQuitusPdf({ quitus, header = null, logo = null, appLogo = null, projectName, t, locale, readImage }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - 2 * MARGIN;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const footer = header?.hideFooter !== true && header?.footer?.trim() ? doc.splitTextToSize(pdfSafe(header.footer.trim()), width).slice(0, 6) : [];
  const bottom = pageHeight - 18 - footer.length * 3.5;
  const signed = quitus.status === 'signed';
  let y = MARGIN + 4;

  const ensure = height => { if (y + height > bottom) { doc.addPage(); y = MARGIN + 4; } };
  const write = (value, { size = 10, bold = false, indent = 0, color = INK, step = 5.5 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    for (const line of doc.splitTextToSize(pdfSafe(value), width - indent)) {
      ensure(step);
      doc.text(line, MARGIN + indent, y);
      y += step;
    }
  };
  const heading = value => {
    ensure(20);
    y += 3;
    doc.setFillColor(241, 245, 249);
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

  // Entreprise : logo à gauche, informations à droite (à gauche sans logo). Rien de saisi : le titre commence la page.
  const lines = headerLines(header, t);
  if (logo || lines.length) {
    let under = MARGIN;
    if (logo) {
      const { width: w, height: h, fileType } = doc.getImageProperties(logo);
      const ratio = Math.min(LOGO.width / w, LOGO.height / h);
      doc.addImage(logo, fileType, MARGIN, MARGIN, w * ratio, h * ratio);
      under += h * ratio;
    }
    let top = MARGIN + 3.5;
    for (const { text, bold } of lines) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 11 : 9);
      doc.setTextColor(...(bold ? INK : GREY));
      for (const part of doc.splitTextToSize(pdfSafe(text), logo ? width - LOGO.width - 8 : width)) {
        doc.text(part, logo ? pageWidth - MARGIN : MARGIN, top, logo ? { align: 'right' } : undefined);
        top += bold ? 5 : 4.2;
      }
    }
    y = Math.max(under, lines.length ? top - 3.5 : 0) + 4;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, y, pageWidth - MARGIN, y);
    y += 9;
  }
  write(header?.title?.trim() || quitus.formName, { size: 16, bold: true, step: 7 });
  write([
    `${t('quitus.columns.id')} : ${quitus.id}`,
    `${t(signed ? 'quitus.columns.signedAt' : 'quitus.columns.createdAt')} ${date(signed ? quitus.signedAt : quitus.createdAt || new Date())}`,
    !signed && t('quitus.pdf.unsigned'),
  ].filter(Boolean).join('  ·  '), { size: 9, color: GREY });
  if (header?.intro?.trim()) { y += 1; write(header.intro.trim()); }
  y += 2;
  if (projectName?.trim()) write(t('quitus.pdf.site', { name: projectName.trim() }));
  if (quitus.title?.trim()) write(`${t('quitus.titleLabel')} : ${quitus.title.trim()}`);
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
    write(t('quitus.pdf.touch'), { size: 9, color: GREY });
  } else {
    doc.setDrawColor(148, 163, 184);
    doc.rect(MARGIN, y, 80, 32);
    y += 38;
    write(t('quitus.pdf.paper'), { size: 9 });
  }

  if (header?.hideFooter === true) return doc;
  // Mention de l'entreprise, puis BÂTIR+ PRO à gauche et numéro de page à droite.
  const pages = doc.getNumberOfPages();
  const credit = pdfSafe(t('quitus.pdf.generatedBy'));
  const creditLeft = MARGIN + (appLogo ? 5.5 : 0);
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    footer.forEach((line, index) => doc.text(line, MARGIN, pageHeight - 8.5 - (footer.length - index) * 3.5));
    if (appLogo) doc.addImage(appLogo, 'PNG', MARGIN, pageHeight - 11, 4, 4, 'batirplus');
    doc.textWithLink(credit, creditLeft, pageHeight - 8, { url: SITE });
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
