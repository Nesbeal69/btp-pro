import assert from 'node:assert/strict';
import test from 'node:test';
import { SESSION_IDLE_MS, SESSION_ONLY_MS, renewedTimestamp, sessionExpired } from './sessionAge.js';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse('2026-12-26T08:00:00Z');
const ago = days => String(now - days * DAY);

test('P1-02 : « Rester connecté » garde la session 30 jours après la dernière utilisation', () => {
  assert.equal(SESSION_IDLE_MS, 30 * DAY);
  for (const days of [0, 1.1, 7, 29.9]) assert.equal(sessionExpired({ timestamp: ago(days), now }), false, `${days} j`);
  assert.equal(sessionExpired({ timestamp: ago(30.1), now }), true);
});

test('P1-02 : chaque utilisation prolonge la session', () => {
  let timestamp = ago(29);
  timestamp = renewedTimestamp({ timestamp, now });
  assert.equal(timestamp, String(now));
  assert.equal(sessionExpired({ timestamp, now: now + 29 * DAY }), false);
});

test('P1-02 : case décochée, 24 h au plus depuis la connexion, sans prolongation', () => {
  assert.equal(SESSION_ONLY_MS, DAY);
  assert.equal(sessionExpired({ timestamp: ago(0.9), sessionOnly: true, now }), false);
  assert.equal(sessionExpired({ timestamp: ago(1.1), sessionOnly: true, now }), true);
  assert.equal(renewedTimestamp({ timestamp: ago(0.9), sessionOnly: true, now }), null);
});

test('P1-02 : repère absent ou illisible, session gardée et repère posé ; horloge reculée sans effet', () => {
  for (const timestamp of [null, '', 'abc']) {
    assert.equal(sessionExpired({ timestamp, now }), false);
    assert.equal(renewedTimestamp({ timestamp, now }), String(now));
  }
  assert.equal(sessionExpired({ timestamp: String(now + DAY), now }), false);
  assert.equal(renewedTimestamp({ timestamp: String(now - 60_000), now }), null, 'pas d’écriture à chaque retour');
});
