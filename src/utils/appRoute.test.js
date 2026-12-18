import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMPANY_PATH,
  HOME_PATH,
  LOGIN_PATH,
  ONBOARDING_PATH,
  authenticatedPath,
  isCompanyPath,
  expectedPath,
  initialShowVitrine,
  isLoginPath,
  pathUrl,
  showVitrineForPath,
} from './appRoute.js';

test('unknown visitors see the landing page on /, known accounts go to the login page', () => {
  assert.equal(initialShowVitrine({ pathname: '/', knownAccount: false }), true);
  assert.equal(initialShowVitrine({ pathname: '/', knownAccount: true }), false);
  assert.equal(initialShowVitrine({ pathname: '/login', knownAccount: false }), false);
  assert.equal(initialShowVitrine({ pathname: '/login/', knownAccount: false }), false);
  assert.equal(initialShowVitrine({ pathname: '/', knownAccount: false, landingEnabled: false }), false);
});

test('the expected path follows the displayed screen', () => {
  assert.equal(expectedPath({ authenticated: true, showVitrine: false }), HOME_PATH);
  assert.equal(expectedPath({ authenticated: true, showVitrine: true }), HOME_PATH);
  assert.equal(expectedPath({ authenticated: false, showVitrine: true }), HOME_PATH);
  assert.equal(expectedPath({ authenticated: false, showVitrine: false }), LOGIN_PATH);
});

test('history navigation trusts the URL so going back to / never bounces to /login', () => {
  assert.equal(showVitrineForPath('/'), true);
  assert.equal(showVitrineForPath('/login'), false);
  assert.equal(showVitrineForPath('/', false), false);
});

test('signed-in users: onboarding first, then the company view if opened, else the dashboard', () => {
  assert.equal(authenticatedPath({}), HOME_PATH);
  assert.equal(authenticatedPath({ companyView: true }), COMPANY_PATH);
  assert.equal(authenticatedPath({ onboarding: true, companyView: true }), ONBOARDING_PATH);
  assert.equal(expectedPath({ authenticated: true, showVitrine: false, onboarding: true }), ONBOARDING_PATH);
  assert.equal(expectedPath({ authenticated: true, showVitrine: false, companyView: true }), COMPANY_PATH);
  // Déconnecté : l'accueil et la vue Entreprise ne s'appliquent pas.
  assert.equal(expectedPath({ authenticated: false, showVitrine: false, onboarding: true }), LOGIN_PATH);
  assert.equal(isCompanyPath('/entreprise/'), true);
  assert.equal(isCompanyPath('/entreprises'), false);
});

test('login path detection and URL building keep query and hash', () => {
  assert.equal(isLoginPath('/login'), true);
  assert.equal(isLoginPath('/login/'), true);
  assert.equal(isLoginPath('/'), false);
  assert.equal(pathUrl('/login', { search: '?pushTab=planning', hash: '#x' }), '/login?pushTab=planning#x');
});
