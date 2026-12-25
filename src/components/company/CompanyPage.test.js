import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let CompanyPage;
let CompanyProfileForm;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: CompanyPage } = await server.ssrLoadModule('/src/components/company/CompanyPage.jsx'));
  ({ default: CompanyProfileForm } = await server.ssrLoadModule('/src/components/company/CompanyProfileForm.jsx'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const company = { name: 'Démo BTP', contactPhone: '01 02 03 04 05', siret: '12345678900012' };
const site = (code, extra = {}) => ({ code, name: `Site ${code}`, city: 'Paris', status: 'active', memberCount: 4, pendingCount: 0, admins: [{ uid: 'own', name: 'Dana Owner' }], ...extra });
const data = {
  company: { name: 'Démo BTP' }, me: { uid: 'own', isOwner: true }, accounts: { used: 12, limit: 20 },
  chantiers: [site('A', { pendingCount: 2 }), site('B', { plannedStartDate: '2027-01-04' }), site('C', { status: 'archived' })],
  people: [{ uid: 'own', name: 'Dana Owner', owner: true, companyAdmin: true, access: [] }, { uid: 'adm', name: 'Lou Admin', companyAdmin: true, access: [] }],
  pendingRequests: [],
};
const workspace = extra => ({ data, error: '', loading: false, reload() {}, ...extra });
const render = props => renderToStaticMarkup(React.createElement(CompanyPage, {
  t, locale: 'fr-FR', today: '2026-12-25', company, canEditCompany: true, onSaveCompany() {}, workspace: workspace(), planId: 'pro',
  plan: { used: 2, limit: null, locked: false, canCreate: true }, callFunction() {}, onOpenChantier() {}, onCreateChantier() {},
  onOpenBilling() {}, onUpgrade() {}, onNotify() {}, ...props,
}));

test('créateur : synthèse, chantiers, comptes de la formule, identité et administrateurs', () => {
  const html = render({ depotCount: 7 });
  for (const kpi of ['sites', 'people', 'pending', 'depot']) assert.match(html, new RegExp(`data-kpi="${kpi}"`));
  assert.match(html, /data-site="A"/);
  assert.doesNotMatch(html, /data-site="C"/, 'archivé : derrière le filtre');
  assert.match(html, /companyPage\.startsOn:\{&quot;date&quot;:&quot;4 janv\. 2027&quot;\}/);
  assert.match(html, /companyPage\.seats\.used:\{&quot;used&quot;:12,&quot;limit&quot;:20\}/);
  assert.match(html, /role="progressbar"[^>]*aria-valuenow="12"/);
  assert.match(html, /123 456 789 00012/);
  assert.match(html, /Lou Admin/);
  assert.doesNotMatch(html, /companySite\.plan\.quota|companySite\.plan\.locked/, 'Pro : sans quota');
  // Identité en lecture seule tant que « Modifier » n'est pas choisi.
  assert.doesNotMatch(html, /<form/);
});

test('ni devis, ni facture, ni comptabilité', () => {
  assert.doesNotMatch(render(), /billing\.subscription\.invoices|quote|devis|invoice/i);
});

test('serveur pas encore à jour (sans comptes ni dates) : page complète, sans le bloc des comptes', () => {
  const { accounts: _accounts, ...older } = data;
  const html = render({ workspace: workspace({ data: { ...older, chantiers: [site('A')] } }) });
  assert.match(html, /data-site="A"/);
  assert.doesNotMatch(html, /companyPage\.seats/);
});

test('administrateur délégué : ses chantiers, sans comptes, effectifs ni administrateurs', () => {
  const html = render({ workspace: null, plan: null, projects: [{ code: 'A', name: 'Site A', city: 'Paris', archived: false }] });
  assert.match(html, /data-site="A"/);
  assert.doesNotMatch(html, /companyPage\.seats|companyView\.accounts|company-admins|companyPage\.columns\.members|companySite\.plan\.newChantier|companyView\.manageAdmins/);
  assert.match(html, /companySite\.company\.title/);
});

test('Essentiel au quota : limite expliquée et accès à l’abonnement', () => {
  const html = render({ planId: 'essentiel', plan: { used: 1, limit: 1, locked: true, canCreate: true } });
  for (const key of ['quota', 'locked', 'upgrade']) assert.match(html, new RegExp(`companySite\\.plan\\.${key}`));
});

test('chargement et erreur : aucune valeur inventée, nouvel essai proposé', () => {
  assert.match(render({ workspace: workspace({ data: null, loading: true }) }), /animate-pulse/);
  const failed = render({ workspace: workspace({ data: null, error: 'companyView.errors.failed' }) });
  assert.match(failed, /role="alert"[^>]*>companyView\.errors\.failed/);
  assert.match(failed, /companyView\.retry/);
  assert.doesNotMatch(failed, /data-kpi/);
});

test('profil : lecture seule sans droit ; identité verrouillée après l’accueil, libre avant', () => {
  assert.doesNotMatch(render({ canEditCompany: false }), />\s*common\.edit</);
  const form = value => renderToStaticMarkup(React.createElement(CompanyProfileForm, { t, company: value, onSave() {}, onClose() {} }));
  const locked = form(company);
  assert.match(locked, /companySite\.identity\.unlock/);
  assert.doesNotMatch(locked, /value="Démo BTP"/);
  assert.match(locked, /value="01 02 03 04 05"/);
  const first = form({ contactPhone: '01' });
  assert.doesNotMatch(first, /companySite\.identity\.unlock/);
  assert.match(first, /autocomplete="organization"/i);
  assert.match(form({ name: 'Prénom Nom' }), /companySite\.identity\.fallbackHint/);
});

test('fin d’abonnement : choix du chantier à garder actif, lecture seule visible, stockage de la formule', () => {
  const sites = [site('A'), site('B', { status: 'readonly' }), site('C', { status: 'archived' })];
  const locked = { ...data, chantiers: sites, projectChoice: { limit: 1, lockAt: null, kept: ['A'], readOnly: 1 }, storage: { used: 1024 ** 3, limit: 1024 ** 3 } };
  const html = render({ workspace: workspace({ data: locked }) });
  assert.match(html, /companyPage\.choice\.locked:\{&quot;limit&quot;:1,&quot;count&quot;:1\}/);
  assert.equal((html.match(/type="radio"/g) || []).length, 2, 'chantier archivé non proposé');
  assert.match(html, /data-site="B"/, 'lecture seule : visible avec les actifs');
  assert.match(html, /billing\.readOnly\.badge/);
  assert.match(html, /companyPage\.storage\.full/);
  const pending = render({ workspace: workspace({ data: { ...locked, projectChoice: { limit: 3, lockAt: Date.UTC(2027, 0, 9, 12), kept: [], readOnly: 0 } } }) });
  assert.match(pending, /companyPage\.choice\.pending:.*9 janvier 2027/);
  assert.match(pending, /type="checkbox"[^>]*name="active-chantier"|name="active-chantier"[^>]*type="checkbox"/);
  assert.match(pending, /companyPage\.choice\.auto/);
  assert.doesNotMatch(pending, /name="active-chantier"[^>]*checked|checked=""[^>]*name="active-chantier"/, 'aucun choix supposé');
  assert.doesNotMatch(render(), /companyPage\.choice/, 'formule suffisante : pas de panneau');
});
