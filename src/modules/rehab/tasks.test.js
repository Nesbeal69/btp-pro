import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let server;
let assignTs;
let taskRows;
let filterQuitus;
let filterTs;
let quitusContent;
let taskPhotos;
let hasTaskEvidence;
let buildQuitusPdf;
let quitusDraft;
let fieldValue;
let validateQuitusDraft;
let duplicateSectionStructure;
let quitusDocument;
let assignQuitusModel;
let sectionsFromModel;
let DEFAULT_QUITUS_MODELE;
let QUITUS_ATTESTATION;
let quitusGroups;
let recordCounts;
let moveModelField;
let copyModel;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ assignTs } = await server.ssrLoadModule('/src/modules/rehab/tasks.ts'));
  ({ taskRows, filterQuitus, filterTs } = await server.ssrLoadModule('/src/modules/rehab/taskViews.ts'));
  ({ quitusContent, taskPhotos, hasTaskEvidence, quitusDraft, fieldValue, validateQuitusDraft, duplicateSectionStructure, quitusDocument, assignQuitusModel, sectionsFromModel, DEFAULT_QUITUS_MODELE, QUITUS_ATTESTATION } = await server.ssrLoadModule('/src/modules/rehab/quitus.ts'));
  ({ buildQuitusPdf } = await server.ssrLoadModule('/src/modules/rehab/quitusPdf.ts'));
  ({ quitusGroups, recordCounts, moveModelField, copyModel } = await server.ssrLoadModule('/src/modules/rehab/quitusCatalogData.ts'));
});

after(async () => {
  await server?.close();
});

test('attribue une tâche TS indépendante à chaque logement sélectionné', () => {
  const logements = [{ id: 'a', taches: [] }, { id: 'b', taches: [] }, { id: 'c', taches: [] }];
  const result = assignTs(logements, new Set(['a', 'c']), '  Réparation  ', 'certains');
  assert.equal(result[0].taches[0].titre, 'Réparation');
  assert.equal(result[0].taches[0].type, 'ts');
  assert.equal(result[0].taches[0].porteeTs, 'certains');
  assert.equal(result[2].taches[0].porteeTs, 'certains');
  assert.equal(result[1].taches.length, 0);
  assert.notEqual(result[0].taches[0].id, result[2].taches[0].id);
  assert.notEqual(result[0].taches[0], result[2].taches[0]);
  result[0].taches[0].quitus = { signePar: 'Alice' };
  assert.equal(result[2].taches[0].quitus, undefined);
  assert.equal(logements[0].taches.length, 0);
});

test('refuse une portée vide, inconnue ou un titre vide', () => {
  const logements = [{ id: 'a', taches: [] }];
  assert.throws(() => assignTs(logements, new Set(), 'TS', 'certains'), /logement/);
  assert.throws(() => assignTs(logements, new Set(['a', 'absent']), 'TS', 'certains'), /logement/);
  assert.throws(() => assignTs(logements, new Set(['a']), '  ', 'logement'), /titre/);
  assert.throws(() => assignTs([...logements, { id: 'b', taches: [] }], new Set(['a']), 'TS', 'tous'), /portée/);
  assert.throws(() => assignTs([...logements, { id: 'b', taches: [] }], new Set(['a', 'b']), 'TS', 'logement'), /portée/);
  assert.equal(assignTs(logements, new Set(['a']), 'TS', 'tous')[0].taches[0].porteeTs, 'tous');
  assert.equal(assignTs(logements, new Set(['a']), 'TS', 'logement')[0].taches[0].porteeTs, 'logement');
});

test('filtre les quitus par logement, bâtiment, tâche Marché et statut sans exclure les anciens imprévus', () => {
  const logements = [
    { id: 'a', batiment: '70', cage: 'A', etage: 'R+1', numero: '290', locataire: 'Moussa', taches: [
      { id: 'm', titre: 'Radiateurs', type: 'standard', sousEtapes: [], faite: false },
      { id: 't', titre: 'Radiateurs', type: 'ts', sousEtapes: [], faite: false, quitus: { signePar: 'Alice' } },
      { id: 'i', titre: 'Ancien imprévu', type: 'imprevu', sousEtapes: [], faite: false },
    ] },
    { id: 'b', batiment: '69', cage: 'B', etage: 'RDC', numero: '275', locataire: 'Martin', taches: [
      { id: 'n', titre: 'Radiateurs', type: 'standard', sousEtapes: [], faite: true, quitus: { signePar: 'Bob' } },
    ] },
  ];
  const rows = taskRows(logements);
  const filters = { recherche: '', batiment: '', marche: '', statut: '' };
  assert.equal(filterQuitus(rows, filters).length, 4);
  assert.deepEqual(filterQuitus(rows, { ...filters, recherche: 'moussa', batiment: '70', marche: 'Radiateurs', statut: 'a-signer' }).map((row) => row.tache.id), ['m']);
  assert.deepEqual(filterQuitus(rows, { ...filters, marche: 'Radiateurs', statut: 'signe' }).map((row) => row.tache.id), ['n']);
  assert.deepEqual(filterQuitus(rows, { ...filters, batiment: '69' }).map((row) => row.tache.id), ['n']);
  assert.deepEqual(filterQuitus(rows, { ...filters, ts: 'Radiateurs', type: 'ts' }).map((row) => row.tache.id), ['t']);
});

test('filtre uniquement les TS selon leur avancement réel, y compris les anciennes TS sans portée', () => {
  const logements = [{ id: 'a', batiment: '70', cage: '', etage: 'RDC', numero: '10', locataire: 'Martin', taches: [
    { id: 'new', titre: 'Ajout', type: 'ts', porteeTs: 'tous', sousEtapes: [], faite: false },
    { id: 'old', titre: 'Réparation', type: 'ts', sousEtapes: [{ faite: true }, { faite: false }], faite: false },
    { id: 'done', titre: 'Finition', type: 'ts', sousEtapes: [], faite: true },
    { id: 'other', titre: 'Marché', type: 'standard', sousEtapes: [], faite: false },
  ] }];
  const rows = taskRows(logements);
  const filters = { recherche: '', batiment: '', statut: '' };
  assert.deepEqual(filterTs(rows, filters).map((row) => row.tache.id), ['new', 'old', 'done']);
  assert.deepEqual(filterTs(rows, { ...filters, statut: 'en-cours', recherche: 'martin', batiment: '70' }).map((row) => row.tache.id), ['old']);
  assert.deepEqual(filterTs(rows, { ...filters, statut: 'termine' }).map((row) => row.tache.id), ['done']);
  assert.deepEqual(filterTs(rows, { ...filters, statut: 'a-faire', batiment: '69' }), []);
  logements[0].taches[0].sousEtapes = [{ faite: false, reserve: true }];
  assert.deepEqual(filterTs(taskRows(logements), { ...filters, statut: 'en-cours' }).map((row) => row.tache.id), ['new', 'old']);
});

test('prépare un instantané de quitus indépendant avec anciennes et nouvelles photos et brouillon', () => {
  const logement = { batiment: '70', cage: 'A', etage: 'R+1', numero: '290', typologie: 'T3', locataire: 'Test', telephone: '' };
  const tache = {
    titre: 'Radiateurs', type: 'standard', faite: false,
    sousEtapes: [{ id: 'a', libelle: 'Pose', faite: true }],
    observations: 'Observation terrain', photoDataUrl: 'ancienne-photo',
    photos: [{ id: 'b', dataUrl: 'nouvelle-photo' }],
    quitusBrouillon: { lignes: [{ id: 'c', libelle: 'Contrôle', faite: false, reserve: true }], observations: 'Réserve du quitus', intervention: { adresse: '10 rue Test', allee: 'B', dateIntervention: '2026-03-05T09:30', intervenants: 'Equipe A' } },
  };
  const snapshot = quitusContent(tache, logement, { chantier: 'Chantier A' });
  assert.deepEqual(taskPhotos(tache).map((photo) => photo.dataUrl), ['ancienne-photo', 'nouvelle-photo']);
  assert.equal(snapshot.lignes[0].libelle, 'Contrôle');
  assert.equal(snapshot.observations, 'Réserve du quitus');
  tache.quitusBrouillon.lignes[0].libelle = 'Modifié';
  tache.photos[0].dataUrl = 'remplacée';
  tache.quitusBrouillon.intervention.intervenants = 'Equipe B';
  logement.numero = '999';
  assert.equal(snapshot.lignes[0].libelle, 'Contrôle');
  assert.equal(snapshot.photos[1].dataUrl, 'nouvelle-photo');
  assert.equal(snapshot.logement.numero, '290');
  assert.equal(snapshot.intervention.intervenants, 'Equipe A');
  const reprise = quitusDraft({ ...tache, quitusBrouillon: undefined, quitus: { contenu: snapshot } });
  reprise.intervention.adresse = 'Nouvelle adresse';
  assert.equal(snapshot.intervention.adresse, '10 rue Test');
});

test('préserve les champs, les photos et les réponses des sections dans le quitus signé', () => {
  const section = { id: 's', titre: 'Chambre 1', champs: [
    { id: 'a', type: 'case', libelle: 'Contrôlé', valeur: true },
    { id: 'b', type: 'texte', libelle: 'Référence', valeur: 'A1' },
    { id: 'c', type: 'commentaire', libelle: 'Réserve', valeur: 'À reprendre' },
    { id: 'd', type: 'choix', libelle: 'État', valeur: 'RAS' },
    { id: 'e', type: 'nombre', libelle: 'Quantité', valeur: 0 },
  ], photos: [{ id: 'p', dataUrl: 'photo-section' }] };
  const tache = { titre: 'Pose', type: 'standard', faite: false, sousEtapes: [], quitusBrouillon: { lignes: [], observations: '', sections: [section] } };
  const logement = { batiment: '70', cage: 'A', etage: 'RDC', numero: '1', typologie: '', locataire: '', telephone: '' };
  const contenu = quitusContent(tache, logement, { chantier: 'Test' });
  assert.deepEqual(contenu.sections[0].champs.map(fieldValue), ['Contrôlé : Coché  |  Autre option : Non coché', 'A1', 'À reprendre', 'RAS', '0']);
  section.champs[1].valeur = 'Modifié';
  section.photos[0].dataUrl = 'remplacée';
  assert.equal(contenu.sections[0].champs[1].valeur, 'A1');
  assert.equal(contenu.sections[0].photos[0].dataUrl, 'photo-section');
  assert.equal(hasTaskEvidence({ ...tache, quitusBrouillon: undefined, quitus: { contenu } }), true);
  assert.equal(hasTaskEvidence({ ...tache, quitusBrouillon: undefined }), false);
  const reprise = quitusDraft({ ...tache, quitusBrouillon: undefined, quitus: { contenu } });
  reprise.sections[0].champs[0].valeur[0] = false;
  assert.deepEqual(contenu.sections[0].champs[0].valeur, [true, false]);
  assert.deepEqual(quitusDraft({ sousEtapes: [], faite: false }).sections, []);
});

test('refuse les sections et champs sans libellé mais accepte les réponses non renseignées', () => {
  const draft = { lignes: [], observations: '', sections: [{ id: 's', titre: '', champs: [], photos: [] }] };
  assert.match(validateQuitusDraft(draft), /titre/);
  draft.sections[0].titre = 'Séjour';
  draft.sections[0].champs.push({ id: 'c', type: 'texte', libelle: '', valeur: '' });
  assert.match(validateQuitusDraft(draft), /libellé/);
  draft.sections[0].champs[0].libelle = 'Note';
  assert.equal(validateQuitusDraft(draft), '');
  assert.equal(fieldValue({ type: 'nombre', valeur: null }), 'Non renseigné');
});

test('duplique la structure des sections sans transmettre réponses, photos ni identifiants', () => {
  const source = [{ id: 'section', titre: 'Chambre', photos: [{ id: 'p', dataUrl: 'photo' }], champs: [
    { id: 'a', type: 'case', libelle: 'Contrôle', valeur: true },
    { id: 'b', type: 'texte', libelle: 'Référence', valeur: 'privé' },
    { id: 'c', type: 'commentaire', libelle: 'Réserve', valeur: 'privé' },
    { id: 'd', type: 'choix', libelle: 'État', valeur: 'Réserve' },
    { id: 'e', type: 'nombre', libelle: 'Nombre', valeur: 42 },
  ] }];
  const copie = duplicateSectionStructure(source);
  assert.equal(copie[0].titre, 'Chambre');
  assert.notEqual(copie[0].id, source[0].id);
  assert.deepEqual(copie[0].photos, []);
  assert.deepEqual(copie[0].champs.map((champ) => champ.valeur), [[false, false], '', '', '', null]);
  assert.deepEqual(copie[0].champs.map((champ) => champ.type), source[0].champs.map((champ) => champ.type));
  assert.deepEqual(copie[0].champs.map((champ) => champ.libelle), source[0].champs.map((champ) => champ.libelle));
  assert.equal(new Set(copie[0].champs.map((champ) => champ.id)).size, 5);
  assert.ok(copie[0].champs.every((champ, index) => champ.id !== source[0].champs[index].id));
  copie[0].champs[0].libelle = 'Modifié';
  assert.equal(source[0].champs[0].libelle, 'Contrôle');
});

test('prépare le PDF depuis le brouillon non signé ou l’instantané signé, y compris les anciens quitus', () => {
  const logement = { batiment: 'A', cage: '', etage: '1', numero: '12', typologie: '', locataire: '', telephone: '' };
  const ctx = { chantier: 'Test' };
  const task = { titre: 'Marché', type: 'standard', faite: false, sousEtapes: [{ id: 'a', libelle: 'Tâche actuelle', faite: false }], quitusBrouillon: { lignes: [{ id: 'b', libelle: 'Brouillon', faite: false }], observations: 'Réserve', sections: [] } };
  const unsigned = quitusDocument(task, logement, ctx);
  assert.equal(unsigned.content.lignes[0].libelle, 'Brouillon');
  assert.equal(unsigned.content.observations, 'Réserve');
  assert.equal(unsigned.legacy, false);
  const snapshot = { ...unsigned.content, titre: 'Version signée' };
  const signed = quitusDocument({ ...task, quitus: { contenu: snapshot } }, logement, ctx);
  assert.equal(signed.content, snapshot);
  assert.equal(signed.legacy, false);
  const legacy = quitusDocument({ ...task, quitus: {} }, logement, ctx);
  assert.equal(legacy.legacy, true);
  assert.equal(legacy.content.lignes[0].libelle, 'Tâche actuelle');
});

test('assigne des instances indépendantes, conserve le signé et protège les anciens brouillons', () => {
  const model = { id: 'm', nom: 'SDB', sections: [{ id: 's', titre: 'Salle de bains', champs: [
    { id: 'c', type: 'case', libelle: 'Vérifié' }, { id: 't', type: 'texte', libelle: 'Texte' },
    { id: 'o', type: 'commentaire', libelle: 'Réserve' }, { id: 'q', type: 'choix', libelle: 'Conformité' },
    { id: 'n', type: 'nombre', libelle: 'Quantité' }, { id: 'p', type: 'photo', libelle: 'Preuve' },
  ] }] };
  const signed = { signePar: 'Alice', contenu: { sections: [] } };
  const task = { type: 'standard', sousEtapes: [], faite: false, quitus: signed, quitusBrouillon: { lignes: [], observations: 'À conserver', sections: [{ id: 'old', titre: 'Ancien', champs: [], photos: [] }] } };
  const a = assignQuitusModel(task, model);
  const b = assignQuitusModel(task, model);
  assert.equal(a.quitus, signed);
  assert.equal(a.quitusBrouillon.observations, 'À conserver');
  assert.equal(task.quitusBrouillon.sections[0].titre, 'Ancien');
  assert.deepEqual(a.quitusBrouillon.sections[0].champs.map((champ) => champ.valeur), [[false, false], '', '', '', null, []]);
  assert.notEqual(a.quitusBrouillon.sections[0].id, b.quitusBrouillon.sections[0].id);
  a.quitusBrouillon.sections[0].champs[1].valeur = 'réponse';
  model.sections[0].titre = 'Modifié';
  assert.equal(b.quitusBrouillon.sections[0].titre, 'Salle de bains');
  assert.equal(b.quitusBrouillon.sections[0].champs[1].valeur, '');
  assert.throws(() => assignQuitusModel({ ...task, type: 'ts' }, model), /Marché/);
});

test('utilise le modèle standard uniquement pour une nouvelle instance Marché et conserve les données historiques', () => {
  const task = { titre: 'Pose', type: 'standard', sousEtapes: [], faite: false };
  const logement = { batiment: 'A', cage: '', etage: '', numero: '1', typologie: '', locataire: '', telephone: '' };
  assert.equal(quitusDraft(task).sections[0].titre, DEFAULT_QUITUS_MODELE.sections[0].titre);
  assert.equal(quitusDocument(task, logement, { chantier: 'Test' }).content.sections[0].titre, DEFAULT_QUITUS_MODELE.sections[0].titre);
  assert.deepEqual(quitusDraft({ ...task, quitusBrouillon: { lignes: [], observations: '', sections: [] } }).sections, []);
  assert.deepEqual(quitusDraft({ ...task, quitus: { signePar: 'Ancien' } }).sections, []);
  assert.deepEqual(quitusDraft({ ...task, type: 'ts' }).sections, []);
});

test('copie les photos de champs sans partager les données et les inclut dans les preuves et le PDF', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWL6z8DwH4SZGKAAAAAA//8qMqaOAAAABklEQVQDADYSBAFv606fAAAAAElFTkSuQmCC';
  const sections = sectionsFromModel(DEFAULT_QUITUS_MODELE);
  sections[0].champs.find((champ) => champ.type === 'photo').valeur.push({ id: 'p', dataUrl: image });
  const task = { titre: 'Pose', type: 'standard', sousEtapes: [], faite: false, quitusBrouillon: { lignes: [], observations: '', sections } };
  const logement = { batiment: 'A', cage: '', etage: '', numero: '1', typologie: '', locataire: '', telephone: '' };
  const content = quitusContent(task, logement, { chantier: 'Test' });
  assert.equal(hasTaskEvidence(task), true);
  assert.ok(buildQuitusPdf(content).output().includes('/Subtype /Image'));
  assert.deepEqual(duplicateSectionStructure(sections)[0].champs.find((champ) => champ.type === 'photo').valeur, []);
  sections[0].champs.find((champ) => champ.type === 'photo').valeur[0].dataUrl = 'modifiée';
  assert.equal(content.sections[0].champs.find((champ) => champ.type === 'photo').valeur[0].dataUrl, image);
});

test('prévoit un espace de signature manuscrite sur le PDF non signé, même après pagination', () => {
  const contenu = {
    chantier: 'Test', logement: { batiment: 'A', cage: '', etage: '1', numero: '12', typologie: '', locataire: '', telephone: '' },
    titre: 'Marché', type: 'standard', interventionFaite: false,
    lignes: Array.from({ length: 60 }, (_, i) => ({ id: String(i), libelle: `Ligne ${i}`, faite: false })),
    observations: '', photos: [],
  };
  const pdf = buildQuitusPdf(contenu);
  assert.ok(pdf.getNumberOfPages() > 1);
  const lastPage = pdf.internal.pages[pdf.getNumberOfPages()].join('\n');
  assert.match(lastPage, /Non signé : document à signer sur papier/);
  assert.match(lastPage, /Nom du signataire et date/);
  assert.match(lastPage, /Signature du locataire/);
  assert.match(lastPage, /Signature de l'intervenant/);
  assert.match(lastPage, / re\nS/);
});

test('génère un PDF multipage contenant les photos et la signature', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWL6z8DwH4SZGKAAAAAA//8qMqaOAAAABklEQVQDADYSBAFv606fAAAAAElFTkSuQmCC';
  const image2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAE0lEQVR4AWJiYPj/H4SBDAYwAAAAAP//rlr/fgAAAAZJREFUAwAyFgQB54BxFAAAAABJRU5ErkJggg==';
  const signature = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJiaGD4D8JMDFAAAAAA//8u0ZJJAAAABklEQVQDACYwAwOldHxlAAAAAElFTkSuQmCC';
  const contenu = {
    chantier: 'Chantier test', logement: { batiment: '70', cage: 'A', etage: 'RDC', numero: '290', typologie: 'T3', locataire: 'Test', telephone: '' },
    titre: 'Radiateurs', type: 'standard', interventionFaite: false,
    lignes: Array.from({ length: 60 }, (_, i) => ({ id: String(i), libelle: `Contrôle ${i}`, faite: false, reserve: i === 3 })),
    observations: 'Observation terrain', photos: [{ id: 'p', dataUrl: image }],
    sections: [{ id: 's', titre: 'Chambre 1', champs: [{ id: 'e', type: 'nombre', libelle: 'Quantité', valeur: 0 }, { id: 'c', type: 'choix', libelle: 'État', valeur: 'RAS' }], photos: [{ id: 'p2', dataUrl: image2 }] }],
  };
  const pdf = buildQuitusPdf(contenu, { signePar: 'Test', date: '2026-01-01T10:00:00Z', signatureDataUrl: signature });
  assert.ok(pdf.getNumberOfPages() > 1);
  const output = pdf.output();
  assert.ok(output.startsWith('%PDF-'));
  assert.ok((output.match(/\/Subtype \/Image/g) ?? []).length >= 3);
  const pageText = pdf.internal.pages.flat().join('\n');
  assert.match(pageText, /Chambre 1/);
  assert.match(pageText, /Quantité : 0/);
  assert.match(pageText, /État : RAS/);
});

test('distingue dates, intervenants, attestation et signatures dans les PDF signés ou non', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWL6z8DwH4SZGKAAAAAA//8qMqaOAAAABklEQVQDADYSBAFv606fAAAAAElFTkSuQmCC';
  const contenu = {
    chantier: 'Résidence Test', logement: { batiment: '70', cage: 'A', etage: 'R+1', numero: '290', typologie: 'T3', locataire: 'Alice', telephone: '' },
    titre: 'Radiateurs', type: 'standard', interventionFaite: true,
    lignes: [], observations: 'Réserve à reprendre', photos: [],
    intervention: { adresse: '10 rue Test', allee: 'B', dateIntervention: '2026-03-05T09:30', intervenants: 'Equipe A' },
  };
  const unsigned = buildQuitusPdf(contenu);
  const unsignedText = unsigned.internal.pages.flat().join('\n');
  assert.match(unsignedText, /NON SIGNÉ/);
  assert.match(unsignedText, /Adresse : 10 rue Test/);
  assert.match(unsignedText, /Allée : B/);
  assert.ok(unsignedText.includes('Intervenant\\(s\\) : Equipe A'));
  assert.ok(unsignedText.includes(`Date et heure d'intervention : ${new Date(contenu.intervention.dateIntervention).toLocaleString('fr-FR')}`));
  assert.ok(unsignedText.includes('Date de réponse / signature : Non renseignée'));
  assert.match(unsignedText, /Date d'export :/);
  assert.ok(unsignedText.includes('Signature du locataire'));
  assert.ok(unsignedText.includes("Signature de l'intervenant"));
  const signed = buildQuitusPdf({ ...contenu, attestation: QUITUS_ATTESTATION }, { signePar: 'Alice', date: '2026-03-06T10:00:00Z', signatureDataUrl: image });
  const signedText = signed.internal.pages.flat().join('\n');
  assert.match(signedText, /SIGNÉ/);
  assert.match(signedText, /Signé par : Alice/);
  assert.ok(signedText.includes(`Date de réponse / signature : ${new Date('2026-03-06T10:00:00Z').toLocaleString('fr-FR')}`));
  assert.match(signedText, /Je confirme avoir pris connaissance/);
  assert.match(signedText, /Signature de l'intervenant : à recueillir sur papier/);
  const oldSigned = buildQuitusPdf({ ...contenu, intervention: undefined }, { signePar: 'Alice', date: '2026-03-06T10:00:00Z', signatureDataUrl: image }, true);
  const oldText = oldSigned.internal.pages.flat().join('\n');
  assert.match(oldText, /Adresse : Non renseignée/);
  assert.match(oldText, /Date et heure d'intervention : Non renseignée/);
  assert.ok(oldText.includes('Intervenant\\(s\\) : Non renseignés'));
  assert.match(oldText, /Attestation non recueillie/);
  assert.doesNotMatch(oldText, /Je confirme avoir pris connaissance/);
  assert.match(oldText, /Ancien quitus/);
});

test('pagine de longs textes et répète un pied de page numéroté sur chaque page', () => {
  const contenu = {
    chantier: 'Test', logement: { batiment: 'A', cage: '', etage: '', numero: '1', typologie: '', locataire: '', telephone: '' },
    titre: 'Pose', type: 'ts', interventionFaite: false,
    lignes: [{ id: 'l', libelle: 'Prestation '.repeat(1000), faite: false }],
    observations: 'Observation '.repeat(1000), photos: [],
    sections: [{ id: 's', titre: 'Chambre', champs: [{ id: 't', type: 'texte', libelle: 'Réponse', valeur: 'Texte '.repeat(1000) }], photos: [] }],
  };
  const pdf = buildQuitusPdf(contenu);
  const count = pdf.getNumberOfPages();
  assert.ok(count > 3);
  for (let page = 1; page <= count; page++) {
    const text = pdf.internal.pages[page].join('\n');
    assert.ok(text.includes(`(${page} / ${count})`));
    assert.ok(text.includes('BÂTIR+ PRO  |  Quitus de travaux'));
  }
});

test('répartit les brouillons, signés, vierges et anciens quitus sans attribuer une signature à un nouveau modèle', () => {
  const model = { id: 'm', nom: 'SDB', sections: [] };
  const oldModel = { id: 'old', nom: 'Ancien' };
  const logements = [{ id: 'l', batiment: 'A', taches: [
    { id: 'a', titre: 'Pose', type: 'standard', sousEtapes: [], faite: false, quitusModele: { id: 'm', nom: 'SDB' }, quitusBrouillon: { lignes: [], observations: '' }, quitus: { contenu: { modele: oldModel } } },
    { id: 'b', titre: 'Ancien', type: 'standard', sousEtapes: [], faite: false, quitusModele: { id: 'm', nom: 'SDB' }, quitus: { signePar: 'Test' } },
    { id: 'c', titre: 'Vierge', type: 'standard', sousEtapes: [], faite: false },
    { id: 'd', titre: 'TS', type: 'ts', sousEtapes: [], faite: false, quitusBrouillon: { lignes: [], observations: '' } },
  ] }];
  const groups = quitusGroups(logements, [model]);
  assert.deepEqual(recordCounts(groups.find((group) => group.id === 'm').records), { enregistrés: 1, signés: 0, vierges: 0 });
  assert.deepEqual(recordCounts(groups.find((group) => group.id === 'old').records), { enregistrés: 1, signés: 1, vierges: 0 });
  assert.match(groups.find((group) => group.id === 'old').name, /supprimé/);
  assert.deepEqual(recordCounts(groups.find((group) => group.id === null).records), { enregistrés: 2, signés: 1, vierges: 0 });
  assert.deepEqual(recordCounts(groups.find((group) => group.id === 'default').records), { enregistrés: 0, signés: 0, vierges: 1 });
});

test('duplique et déplace les champs du modèle sans modifier les sections originales', () => {
  const model = { id: 'm', nom: 'Test', sections: [
    { id: 's1', titre: 'A', champs: [{ id: 'a', type: 'choix', libelle: 'Etat', options: ['Oui', 'Non'] }, { id: 'b', type: 'texte', libelle: 'Texte' }] },
    { id: 's2', titre: 'B', champs: [{ id: 'c', type: 'signature', libelle: 'Visa' }] },
  ] };
  const copy = copyModel(model);
  copy.sections[0].champs[0].options[0] = 'Modifié';
  assert.equal(model.sections[0].champs[0].options[0], 'Oui');
  assert.notEqual(copy.sections[0].id, model.sections[0].id);
  const moved = moveModelField(model.sections, 0, 1, 1);
  assert.deepEqual(moved.map((section) => section.champs.map((champ) => champ.id)), [['a'], ['b', 'c']]);
  assert.deepEqual(model.sections[0].champs.map((champ) => champ.id), ['a', 'b']);
  assert.deepEqual(moveModelField(moved, 1, 0, -1).map((section) => section.champs.map((champ) => champ.id)), [['a', 'b'], ['c']]);
});

test('conserve les choix personnalisés, la date et la signature de champ dans les instances et le PDF', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWL6z8DwH4SZGKAAAAAA//8qMqaOAAAABklEQVQDADYSBAFv606fAAAAAElFTkSuQmCC';
  const model = { id: 'm', nom: 'Formulaire', sections: [{ id: 's', titre: 'Contrôle', champs: [
    { id: 'c', type: 'choix', libelle: 'Avis', options: ['Oui', 'Non'] },
    { id: 'd', type: 'datetime', libelle: 'Passage' },
    { id: 's', type: 'signature', libelle: 'Visa intervenant' },
  ] }] };
  const sections = sectionsFromModel(model);
  sections[0].champs[0].valeur = 'Oui';
  sections[0].champs[1].valeur = '2026-03-05T09:30';
  sections[0].champs[2].valeur = image;
  const task = { titre: 'Pose', type: 'standard', sousEtapes: [], faite: false, quitusModele: { id: 'm', nom: 'Formulaire' }, quitusBrouillon: { lignes: [], observations: '', sections } };
  const logement = { batiment: 'A', cage: '', etage: '', numero: '1', typologie: '', locataire: '', telephone: '' };
  const content = quitusContent(task, logement, { chantier: 'Test' });
  sections[0].champs[0].options[0] = 'Modifié';
  assert.deepEqual(content.sections[0].champs[0].options, ['Oui', 'Non']);
  assert.equal(content.modele.id, 'm');
  assert.equal(fieldValue(content.sections[0].champs[2]), 'Renseignée');
  const duplicate = duplicateSectionStructure(content.sections);
  assert.deepEqual(duplicate[0].champs.map((field) => field.valeur), ['', '', '']);
  assert.deepEqual(duplicate[0].champs[0].options, ['Oui', 'Non']);
  const pdf = buildQuitusPdf(content);
  assert.ok(pdf.output().includes('/Subtype /Image'));
  assert.ok(pdf.internal.pages.flat().join('\n').includes('Signature - Visa intervenant'));
});

test('préserve les deux cases indépendantes, leurs libellés et les instantanés', () => {
  const model = { id: 'm', nom: 'Contrôle', sections: [{ id: 's', titre: 'Séjour', champs: [
    { id: 'c', type: 'case', libelle: 'Travaux', caseLabels: ['Réalisé', 'À revoir'] },
    { id: 'default', type: 'case', libelle: 'Contrôle' },
  ] }] };
  const sections = sectionsFromModel(model);
  assert.deepEqual(sections[0].champs.map((field) => field.valeur), [[false, false], [false, false]]);
  assert.deepEqual(sections[0].champs[1].caseLabels, ['Fait', 'Pas fait']);
  const invalid = { lignes: [], observations: '', sections: [{ id: 's', titre: 'Test', photos: [], champs: [{ ...sections[0].champs[0], caseLabels: ['Même', '  même  '] }] }] };
  assert.match(validateQuitusDraft(invalid), /deux libellés de case distincts/);
  invalid.sections[0].champs[0].caseLabels = ['Fait', '  '];
  assert.match(validateQuitusDraft(invalid), /deux libellés de case distincts/);
  const champ = sections[0].champs[0];
  for (const [values, expected] of [
    [[false, false], 'Réalisé : Non coché  |  À revoir : Non coché'],
    [[true, false], 'Réalisé : Coché  |  À revoir : Non coché'],
    [[false, true], 'Réalisé : Non coché  |  À revoir : Coché'],
    [[true, true], 'Réalisé : Coché  |  À revoir : Coché'],
  ]) {
    champ.valeur = values;
    assert.equal(fieldValue(champ), expected);
  }
  const logement = { batiment: 'A', cage: '', etage: '', numero: '1', typologie: '', locataire: '', telephone: '' };
  const task = { titre: 'Pose', type: 'standard', sousEtapes: [], faite: false, quitusBrouillon: { lignes: [], observations: '', sections } };
  const snapshot = quitusContent(task, logement, { chantier: 'Test' });
  champ.valeur[0] = false;
  champ.caseLabels[0] = 'Modifié';
  model.sections[0].champs[0].caseLabels[1] = 'Modifié';
  assert.deepEqual(snapshot.sections[0].champs[0].valeur, [true, true]);
  assert.deepEqual(snapshot.sections[0].champs[0].caseLabels, ['Réalisé', 'À revoir']);
  const duplicate = duplicateSectionStructure(snapshot.sections)[0].champs[0];
  assert.deepEqual(duplicate.valeur, [false, false]);
  assert.deepEqual(duplicate.caseLabels, ['Réalisé', 'À revoir']);
  duplicate.caseLabels[0] = 'Copie';
  assert.equal(snapshot.sections[0].champs[0].caseLabels[0], 'Réalisé');
  const pdfText = buildQuitusPdf(snapshot).internal.pages.flat().join('\n');
  assert.ok(pdfText.includes('Réalisé : Coché  |  À revoir : Coché'));
  const copied = copyModel(model);
  copied.sections[0].champs[0].caseLabels[0] = 'Copie';
  assert.equal(model.sections[0].champs[0].caseLabels[0], 'Réalisé');
});

test('conserve les anciennes cases signées et permet de les reprendre sans inventer une réponse', () => {
  const legacyField = { id: 'c', type: 'case', libelle: 'Présence confirmée', valeur: true };
  const logement = { batiment: 'A', cage: '', etage: '', numero: '1', typologie: '', locataire: '', telephone: '' };
  const signedContent = { chantier: 'Test', logement, titre: 'Pose', type: 'standard', interventionFaite: false, lignes: [], observations: '', photos: [], sections: [{ id: 's', titre: 'Séjour', champs: [legacyField], photos: [] }] };
  const task = { titre: 'Pose', type: 'standard', sousEtapes: [], faite: false, quitus: { contenu: signedContent } };
  const draft = quitusDraft(task);
  assert.deepEqual(draft.sections[0].champs[0].valeur, [true, false]);
  assert.deepEqual(draft.sections[0].champs[0].caseLabels, ['Présence confirmée', 'Autre option']);
  assert.equal(signedContent.sections[0].champs[0].valeur, true);
  assert.equal(fieldValue(legacyField), 'Coché');
  assert.equal(quitusDocument(task, logement, { chantier: 'Test' }).content, signedContent);
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWL6z8DwH4SZGKAAAAAA//8qMqaOAAAABklEQVQDADYSBAFv606fAAAAAElFTkSuQmCC';
  const signedText = buildQuitusPdf(signedContent, { signePar: 'Test', date: '2026-03-06T10:00:00Z', signatureDataUrl: image }).internal.pages.flat().join('\n');
  assert.ok(signedText.includes('Présence confirmée : Coché'));
  assert.ok(!signedText.includes('Autre option'));
});

test('allège le PDF sans supprimer les réponses ou répéter une signature de champ', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWL6z8DwH4SZGKAAAAAA//8qMqaOAAAABklEQVQDADYSBAFv606fAAAAAElFTkSuQmCC';
  const contenu = {
    chantier: 'Test', logement: { batiment: 'A', cage: '', etage: '', numero: '1', typologie: '', locataire: '', telephone: '' },
    titre: 'Pose', type: 'standard', interventionFaite: false, lignes: [], observations: '   ', photos: [],
    sections: [{ id: 'empty', titre: 'Section vide', champs: [], photos: [] }, { id: 'photo', titre: 'Photos vides', champs: [{ id: 'p', type: 'photo', libelle: 'Preuve absente', valeur: [] }], photos: [] }],
  };
  const empty = buildQuitusPdf(contenu);
  const emptyText = empty.internal.pages.flat().join('\n');
  assert.equal(empty.getNumberOfPages(), 1);
  for (const label of ['Prestations et points de contrôle', 'Aucune ligne renseignée', 'Observations et réserves', 'Aucune observation renseignée', 'Réponses du quitus', 'Section vide', 'Photos vides', 'Preuve absente']) assert.ok(!emptyText.includes(label), label);
  const populated = buildQuitusPdf({ ...contenu, lignes: [{ id: 'l', libelle: 'Pose', faite: true }], observations: 'Réserve', sections: [{ id: 's', titre: 'Séjour', champs: [{ id: 'c', type: 'case', libelle: 'Contrôle', valeur: [false, true], caseLabels: ['Fait', 'Pas fait'] }, { id: 'v', type: 'signature', libelle: 'Visa', valeur: image }], photos: [] }] });
  const text = populated.internal.pages.flat().join('\n');
  for (const label of ['Prestations et points de contrôle', 'Observations et réserves', 'Réserve', 'Réponses du quitus', 'Fait : Non coché  |  Pas fait : Coché', 'Signature - Visa']) assert.ok(text.includes(label), label);
  assert.ok(!text.includes('Visa : Renseignée'));
  assert.ok(populated.output().includes('/Subtype /Image'));
});
