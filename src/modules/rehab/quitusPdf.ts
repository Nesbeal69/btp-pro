import { jsPDF } from 'jspdf';
import { fieldValue, lineStatus, QUITUS_ATTESTATION } from './quitus';
import { TYPE_LABELS, type Photo, type Quitus, type QuitusContenu } from './types';

const dateLabel = (value?: string): string => {
  if (!value) return 'Non renseignée';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? `Date invalide : ${value}` : date.toLocaleString('fr-FR');
};

export function buildQuitusPdf(contenu: QuitusContenu, quitus?: Quitus, legacy = false): jsPDF {
  const doc = new jsPDF({ compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const width = pageWidth - 2 * margin;
  const bottom = pageHeight - 20;
  let y = margin;
  const ensure = (height: number) => {
    if (y + height > bottom) {
      doc.addPage();
      y = margin;
    }
  };
  const text = (value: string, size = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(30, 41, 59);
    const lines: string[] = doc.splitTextToSize(value || 'Non renseigné', width);
    for (const line of lines) {
      ensure(6);
      doc.text(line, margin, y);
      y += 6;
    }
  };
  const heading = (value: string) => {
    ensure(17);
    y += 4;
    doc.setFillColor(232, 240, 249);
    doc.rect(margin, y - 4, width, 9, 'F');
    text(value, 11, true);
    y += 3;
  };
  const image = (photo: Photo, label: string) => {
    const properties = doc.getImageProperties(photo.dataUrl);
    const ratio = Math.min(125 / properties.width, 95 / properties.height);
    const w = properties.width * ratio;
    const h = properties.height * ratio;
    ensure(Math.min(h + 15, bottom - margin));
    text(label, 9, true);
    if (photo.meta) text(`Prise le ${dateLabel(photo.meta.prisLe)} · Opérateur : ${photo.meta.operateur || 'Non renseigné'}`, 9);
    ensure(h + 5);
    doc.addImage(photo.dataUrl, properties.fileType, margin, y, w, h);
    y += h + 5;
  };

  text('BÂTIR+ PRO  |  QUITUS DE TRAVAUX', 15, true);
  text(`Chantier / résidence : ${contenu.chantier || 'Non renseigné'}`, 11, true);
  text(`${TYPE_LABELS[contenu.type]}  |  ${quitus ? 'SIGNÉ' : 'NON SIGNÉ - prêt pour signature papier'}`, 10, true);
  text(`Date d'export : ${dateLabel(new Date().toISOString())}`, 9);
  if (legacy) text('Ancien quitus : détail reconstitué à partir de la tâche actuelle.', 9);

  heading('Identification du logement');
  const l = contenu.logement;
  const intervention = contenu.intervention;
  text(`Adresse : ${intervention?.adresse || 'Non renseignée'}`);
  text(`Bâtiment : ${l.batiment || 'Non renseigné'}  |  Allée : ${intervention?.allee || 'Non renseignée'}  |  Cage : ${l.cage || 'Non renseignée'}`);
  text(`Étage : ${l.etage || 'Non renseigné'}  |  Logement : ${l.numero || 'Non renseigné'}  |  Typologie : ${l.typologie || 'Non renseignée'}`);
  text(`Locataire : ${l.locataire || 'Non renseigné'}  |  Téléphone : ${l.telephone || 'Non renseigné'}`);

  heading('Intervention');
  text(`Tâche ${TYPE_LABELS[contenu.type]} : ${contenu.titre || 'Non renseignée'}`, 10, true);
  text(`Date et heure d'intervention : ${dateLabel(intervention?.dateIntervention)}`);
  text(`Intervenant(s) : ${intervention?.intervenants || 'Non renseignés'}`);
  text(`Date de réponse / signature : ${dateLabel(quitus?.date)}`);
  if (!contenu.lignes.length) text(`Avancement de l'intervention : ${contenu.interventionFaite ? 'Terminée' : 'À faire'}`);

  const statusWidth = 28;
  const labelWidth = width - statusWidth;
  const tableHeader = () => {
    ensure(9);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.setFillColor(242, 245, 249);
    doc.rect(margin, y - 4, width, 8, 'FD');
    doc.text('Prestation / contrôle', margin + 2, y + 1);
    doc.text('État', margin + labelWidth + 2, y + 1);
    y += 8;
  };
  if (contenu.lignes.length) {
    heading('Prestations et points de contrôle');
    tableHeader();
  }
  for (const ligne of contenu.lignes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const parts: string[] = doc.splitTextToSize(ligne.libelle || 'Non renseigné', labelWidth - 4);
    for (let i = 0; i < parts.length; i++) {
      if (y + 8 > bottom) { doc.addPage(); y = margin; tableHeader(); }
      doc.setFont('helvetica', 'normal');
      doc.rect(margin, y - 4, labelWidth, 8);
      doc.rect(margin + labelWidth, y - 4, statusWidth, 8);
      doc.text(parts[i], margin + 2, y + 1);
      if (i === 0) doc.text(lineStatus(ligne), margin + labelWidth + 2, y + 1);
      y += 8;
    }
  }
  if (contenu.observations.trim()) {
    heading('Observations et réserves');
    text(contenu.observations);
  }

  const sections = (contenu.sections ?? []).filter((section) => section.photos.length || section.champs.some((champ) => champ.type !== 'photo' || champ.valeur.length > 0));
  if (sections.length) heading('Réponses du quitus');
  for (const section of sections) {
    text(section.titre || 'Section sans titre', 11, true);
    for (const champ of section.champs) {
      if (champ.type === 'photo') {
        for (const [index, photo] of champ.valeur.entries()) image(photo, `${champ.libelle} - photo ${index + 1}`);
      } else if (champ.type === 'signature' && champ.valeur) {
        image({ id: champ.id, dataUrl: champ.valeur }, `Signature - ${champ.libelle}`);
      } else {
        text(`${champ.libelle} : ${fieldValue(champ)}`);
      }
    }
    for (const [index, photo] of section.photos.entries()) image(photo, `Photo de la section - ${index + 1}`);
    y += 3;
  }
  if (contenu.photos.length) {
    heading('Photos de la tâche / preuves');
    for (const [index, photo] of contenu.photos.entries()) image(photo, `Photo de la tâche - ${index + 1}`);
  }

  ensure(100);
  heading('Attestation et signatures');
  if (quitus && !contenu.attestation) {
    text("Attestation non recueillie lors de cette signature ; à compléter sur papier si nécessaire.");
  } else {
    text(contenu.attestation || QUITUS_ATTESTATION);
  }
  text(quitus ? 'Signature du locataire recueillie dans l’application.' : 'Non signé : document à signer sur papier.', 9);
  ensure(64);
  const gap = 6;
  const boxWidth = (width - gap) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Signature du locataire', margin, y);
  doc.text("Signature de l'intervenant", margin + boxWidth + gap, y);
  y += 3;
  doc.setDrawColor(148, 163, 184);
  doc.rect(margin, y, boxWidth, 35);
  doc.rect(margin + boxWidth + gap, y, boxWidth, 35);
  if (quitus) {
    const signature = doc.getImageProperties(quitus.signatureDataUrl);
    const ratio = Math.min((boxWidth - 4) / signature.width, 31 / signature.height);
    doc.addImage(quitus.signatureDataUrl, signature.fileType, margin + 2, y + 2, signature.width * ratio, signature.height * ratio);
  }
  y += 41;
  text(quitus ? `Signé par : ${quitus.signePar}  |  Date : ${dateLabel(quitus.date)}` : 'Nom du signataire et date : à compléter sur papier.', 9);
  text("Signature de l'intervenant : à recueillir sur papier.", 9);

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text('BÂTIR+ PRO  |  Quitus de travaux', margin, pageHeight - 8);
    doc.text(`${page} / ${pages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }
  return doc;
}

export async function downloadQuitusPdf(contenu: QuitusContenu, quitus?: Quitus, legacy = false): Promise<void> {
  const doc = buildQuitusPdf(contenu, quitus, legacy);
  const numero = contenu.logement.numero.replace(/[^a-z0-9_-]+/gi, '-') || 'logement';
  doc.save(`quitus-${numero}.pdf`);
}
