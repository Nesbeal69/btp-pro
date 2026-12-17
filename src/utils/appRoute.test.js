import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOME_PATH,
  LOGIN_PATH,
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

test('login path detection and URL building keep query and hash', () => {
  assert.equal(isLoginPath('/login'), true);
  assert.equal(isLoginPath('/login/'), true);
  assert.equal(isLoginPath('/'), false);
  assert.equal(pathUrl('/login', { search: '?pushTab=planning', hash: '#x' }), '/login?pushTab=planning#x');
});
