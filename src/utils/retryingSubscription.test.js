import test from 'node:test';
import assert from 'node:assert/strict';
import { subscribeWithRetry, isPermissionDenied, PERMISSION_RETRY_DELAYS_MS } from './retryingSubscription.js';

// Faux Firestore : chaque abonnement est enregistré et piloté par le test.
function fakeListeners() {
  const listeners = [];
  const subscribe = (onNext, onError) => {
    const listener = { onNext, onError, active: true };
    listeners.push(listener);
    return () => { listener.active = false; };
  };
  return { listeners, subscribe };
}

function fakeClock() {
  const timers = [];
  return {
    timers,
    schedule: (fn, ms) => { const timer = { fn, ms, cancelled: false }; timers.push(timer); return timer; },
    cancel: timer => { timer.cancelled = true; },
    runNext() { const timer = timers.find(entry => !entry.cancelled && !entry.ran); timer.ran = true; timer.fn(); return timer; },
  };
}

const denied = { code: 'permission-denied' };

test('isPermissionDenied ne retient que permission-denied', () => {
  assert.equal(isPermissionDenied(denied), true);
  assert.equal(isPermissionDenied({ code: 'unavailable' }), false);
  assert.equal(isPermissionDenied(undefined), false);
});

test('un refus passager est relancé sans être signalé', () => {
  const { listeners, subscribe } = fakeListeners();
  const clock = fakeClock();
  const snapshots = [];
  const errors = [];
  subscribeWithRetry(subscribe, { onNext: s => snapshots.push(s), onError: e => errors.push(e), ...clock });

  listeners[0].onError(denied);
  assert.equal(clock.timers[0].ms, PERMISSION_RETRY_DELAYS_MS[0]);
  clock.runNext();
  assert.equal(listeners.length, 2);
  listeners[1].onNext('profils');
  assert.deepEqual(snapshots, ['profils']);
  assert.deepEqual(errors, []);
});

test('un refus durable est signalé après le dernier essai, délais croissants', () => {
  const { listeners, subscribe } = fakeListeners();
  const clock = fakeClock();
  const errors = [];
  subscribeWithRetry(subscribe, { onError: e => errors.push(e), delays: [10, 20], ...clock });

  listeners[0].onError(denied);
  clock.runNext();
  listeners[1].onError(denied);
  clock.runNext();
  listeners[2].onError(denied);
  assert.deepEqual(clock.timers.map(timer => timer.ms), [10, 20]);
  assert.deepEqual(errors, [denied]);
});

test('une autre erreur est signalée tout de suite', () => {
  const { listeners, subscribe } = fakeListeners();
  const clock = fakeClock();
  const errors = [];
  const other = { code: 'unavailable' };
  subscribeWithRetry(subscribe, { onError: e => errors.push(e), ...clock });
  listeners[0].onError(other);
  assert.deepEqual(errors, [other]);
  assert.equal(clock.timers.length, 0);
});

test('un instantané reçu remet le compteur d’essais à zéro', () => {
  const { listeners, subscribe } = fakeListeners();
  const clock = fakeClock();
  const errors = [];
  subscribeWithRetry(subscribe, { onError: e => errors.push(e), delays: [10], ...clock });
  listeners[0].onError(denied);
  clock.runNext();
  listeners[1].onNext('ok');
  listeners[1].onError(denied);
  assert.deepEqual(errors, []);
  assert.equal(clock.timers.length, 2);
});

test('l’arrêt annule la relance prévue et désabonne l’écoute active', () => {
  const { listeners, subscribe } = fakeListeners();
  const clock = fakeClock();
  const stop = subscribeWithRetry(subscribe, { ...clock });
  listeners[0].onError(denied);
  stop();
  assert.equal(clock.timers[0].cancelled, true);

  const second = fakeListeners();
  const stopActive = subscribeWithRetry(second.subscribe, { ...fakeClock() });
  stopActive();
  assert.equal(second.listeners[0].active, false);
});
