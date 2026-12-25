import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  PROFILE_FIELDS, PROFILE_LIMITS, STORED_KEYS, companyInitials, companyProfileFromCompany, exportHeader,
  IDENTITY_FIELDS, canOpenCompanyPage, companyProjectList, exportHeaderLines, identityChanges, identityIsFallback, identityLocked, formatSiret, parseCompanyProfile,
} from './companyProfile.js';

const require = createRequire(import.meta.url);
const server = require('../../functions/companyProfile.js');

const LOGO = 'data:image/png;base64,iVBORw0KGgo=';
const samples = [
  {},
  { name: '  Entreprise   Démo ' },
  { name: 'Démo', phone: '+33 (0)1 23 45 67 89', email: ' Contact@Exemple.FR ', siret: '123 456 789 00012', logo: LOGO },
  { name: 'Démo', phone: 'abc', email: 'pas-un-email', siret: '12345', logo: 'javascript:alert(1)' },
  { name: 'x'.repeat(121), address: 'a'.repeat(201), phone: '1'.repeat(31), email: `${'e'.repeat(120)}@x.fr` },
  { name: 'Démo', siret: '123.456.789', logo: `data:image/png;base64,${'A'.repeat(200001)}` },
];

test('la copie navigateur valide exactement comme le serveur', () => {
  assert.deepEqual({ ...PROFILE_LIMITS }, { ...server.PROFILE_LIMITS });
  assert.deepEqual([...PROFILE_FIELDS], [...server.PROFILE_FIELDS]);
  assert.deepEqual({ ...STORED_KEYS }, { ...server.STORED_KEYS });
  for (const sample of samples) {
    assert.deepEqual(parseCompanyProfile(sample), server.parseCompanyProfile(sample), JSON.stringify(sample).slice(0, 80));
  }
});

test('profil : nom requis, contact et SIRET facultatifs mais vérifiés', () => {
  assert.deepEqual(parseCompanyProfile({}).errors, ['name:required']);
  const ok = parseCompanyProfile(samples[2]);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.values.email, 'contact@exemple.fr');
  assert.equal(ok.values.siret, '12345678900012');
  assert.deepEqual(parseCompanyProfile(samples[3]).errors, ['phone:invalid', 'email:invalid', 'siret:invalid', 'logo:invalid']);
  assert.deepEqual(parseCompanyProfile(samples[4]).errors, ['name:tooLong', 'phone:tooLong', 'email:tooLong', 'address:tooLong']);
  assert.deepEqual(parseCompanyProfile(samples[5]).errors, ['logo:tooLarge']);
  assert.equal(parseCompanyProfile({ name: 'A', siret: '123456789' }).errors.length, 0, 'SIREN accepté');
});

test('lecture du document entreprise (champs existants name / siret réutilisés)', () => {
  assert.deepEqual(companyProfileFromCompany(null), { name: '', phone: '', email: '', address: '', siret: '', logo: '' });
  assert.deepEqual(companyProfileFromCompany({
    name: 'Démo BTP', siret: '12345678900012', contactPhone: '01 02 03 04 05', contactEmail: 'a@b.fr', address: '1 rue X', logoDataUrl: LOGO,
    subscription: { status: 'active' },
  }), { name: 'Démo BTP', phone: '01 02 03 04 05', email: 'a@b.fr', address: '1 rue X', siret: '12345678900012', logo: LOGO });
});

test('initiales et SIRET lisibles', () => {
  assert.equal(companyInitials('Démo  Bâtiment Services'), 'DS');
  assert.equal(companyInitials(''), '?');
  assert.equal(formatSiret('12345678900012'), '123 456 789 00012');
  assert.equal(formatSiret('123456789'), '123 456 789');
});

test('en-tête d’export : nom d’opération prioritaire seulement s’il est renseigné', () => {
  const company = { name: 'Démo BTP', address: '1 rue X, Lyon', contactPhone: '01 02 03 04 05', contactEmail: 'a@b.fr', siret: '12345678900012' };
  const project = { name: 'Résidence Test', address: '2 av. Y', city: 'Paris' };
  const base = exportHeader({ company, project });
  assert.equal(base.title, 'Démo BTP');
  assert.equal(base.subtitle, 'Résidence Test');
  assert.deepEqual(base.companyLines, ['1 rue X, Lyon', '01 02 03 04 05 · a@b.fr', 'SIRET 123 456 789 00012']);
  assert.equal(base.projectLine, '2 av. Y, Paris');
  assert.equal(base.initials, 'DB');

  const override = exportHeader({ company, project: { ...project, exportName: 'Groupement Opération Test' } });
  assert.equal(override.title, 'Groupement Opération Test');
  assert.equal(override.subtitle, 'Démo BTP · Résidence Test');

  // Sans profil entreprise : le chantier sert de titre, rien d'inventé.
  const bare = exportHeader({ project });
  assert.equal(bare.title, 'Résidence Test');
  assert.equal(bare.subtitle, '');
  assert.deepEqual(bare.companyLines, []);
  assert.deepEqual(exportHeaderLines(bare), ['Résidence Test', '2 av. Y, Paris']);
  assert.deepEqual(exportHeaderLines(null), []);
});

test('onglet Entreprise : administrateur d’entreprise ou créateur, jamais un simple administrateur de chantier', () => {
  assert.equal(canOpenCompanyPage({ isAdmin: true }), false);
  assert.equal(canOpenCompanyPage({ isCompanyAdmin: true, companyId: 'c1' }), true);
  assert.equal(canOpenCompanyPage({ isCompanyAdmin: true, companyId: ' ' }), false);
  assert.equal(canOpenCompanyPage({ isCreatorWorkspace: true }), true);
  assert.equal(canOpenCompanyPage({}), false);
  assert.equal(canOpenCompanyPage(), false);
});

test('liste des projets : actif d’abord, puis actifs, puis archivés, par nom', () => {
  const list = companyProjectList([
    { code: 'ARCH1', name: 'Ancien', status: 'archived' },
    { code: 'B2', name: 'bravo', status: 'active', exportName: ' Groupement B ' },
    { code: 'A1', name: 'Alpha', status: 'active', city: 'Lyon' },
    { code: 'CUR', name: 'Zulu', status: 'active' },
    { name: 'sans code' },
  ], 'cur');
  assert.deepEqual(list.map(item => item.code), ['CUR', 'A1', 'B2', 'ARCH1']);
  assert.equal(list[0].current, true);
  assert.equal(list[2].exportName, 'Groupement B');
  assert.equal(list[3].archived, true);
  assert.deepEqual(companyProjectList(null), []);
});

test('identité verrouillée : mêmes règles que le serveur', () => {
  assert.deepEqual([...IDENTITY_FIELDS], [...server.IDENTITY_FIELDS]);
  const company = { name: 'Démo BTP', siret: '123 456 789 00012' };
  const cases = [
    [company, { name: 'Démo BTP', siret: '12345678900012' }],
    [company, { name: 'Démo', siret: '12345678900012' }],
    [company, { name: 'Démo BTP', siret: '' }],
    [{ name: '' }, { name: 'Nouveau', siret: '123456789' }],
    [null, { name: 'X' }],
  ];
  for (const [stored, values] of cases) {
    assert.equal(identityLocked(stored), server.identityLocked(stored));
    assert.deepEqual(identityChanges(stored, values), server.identityChanges(stored, values));
  }
  assert.equal(identityLocked(company), true);
  assert.equal(identityLocked({ name: ' ' }), false, 'avant l’accueil : identité libre');
  assert.deepEqual(identityChanges(company, { name: 'Démo BTP', siret: '12345678900012' }), []);
});

test('reprise des anciens comptes : nom repris du profil signalé, raison sociale en secours', () => {
  // Accueil sans raison sociale : nom = nom de la personne, verrouillé mais signalé « à vérifier ».
  assert.equal(identityIsFallback({ name: 'Prénom Nom' }), true);
  assert.equal(identityIsFallback({ name: 'Démo BTP', legalName: 'Démo BTP' }), false);
  assert.equal(identityIsFallback({}), false);
  // Ancien document sans `name` : la raison sociale sert de nom, identité libre (non verrouillée).
  assert.equal(companyProfileFromCompany({ legalName: 'Démo BTP SAS' }).name, 'Démo BTP SAS');
  assert.equal(identityLocked({ legalName: 'Démo BTP SAS' }), false);
  assert.equal(companyProfileFromCompany({ name: 'Démo', legalName: 'Autre' }).name, 'Démo');
});
