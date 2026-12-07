import assert from 'node:assert/strict';
import test from 'node:test';
import { createDocumentSubscriptionSet, privateEmailListenerIds } from './documentSubscriptions.js';

test('private emails are only subscribed for admins in the views that display them', () => {
  const ids = ['a', 'b'];
  assert.deepEqual(privateEmailListenerIds(ids, { authenticatedUserId: 'admin', isAdmin: true, activeTab: 'dashboard' }), []);
  assert.deepEqual(privateEmailListenerIds(ids, { authenticatedUserId: 'admin', isAdmin: true, activeTab: 'accounts' }), ids);
  assert.deepEqual(privateEmailListenerIds(ids, { authenticatedUserId: 'admin', isAdmin: true, activeTab: 'security' }), ids);
  assert.deepEqual(privateEmailListenerIds(ids, { authenticatedUserId: 'worker', isAdmin: false, activeTab: 'accounts' }), []);
});

test('incrementally reconciles document listeners and ignores callbacks after removal', () => {
  const callbacks = new Map();
  const opened = [];
  const closed = [];
  const published = [];
  const manager = createDocumentSubscriptionSet((id, next) => {
    opened.push(id);
    callbacks.set(id, next);
    return () => closed.push(id);
  }, value => published.push(value));

  manager.reconcile(['a']);
  callbacks.get('a')({ name: 'A' });
  manager.reconcile(['a', 'b']);
  callbacks.get('b')({ name: 'B' });
  assert.deepEqual(opened, ['a', 'b']);
  assert.deepEqual(published.at(-1), { a: { name: 'A' }, b: { name: 'B' } });
  const oldA = callbacks.get('a');
  manager.reconcile(['b']);
  oldA({ name: 'stale' });
  assert.deepEqual(published.at(-1), { b: { name: 'B' } });
  manager.reconcile(['a', 'b']);
  assert.deepEqual(opened, ['a', 'b', 'a']);
  callbacks.get('a')(undefined);
  manager.dispose();
  callbacks.get('b')({ name: 'late' });
  assert.deepEqual(published.at(-1), { b: { name: 'B' } });
  assert.deepEqual(closed.sort(), ['a', 'a', 'b']);
});

test('reports listener errors, clears stale data, and ignores errors after disposal', () => {
  const errors = [];
  const published = [];
  let next;
  let fail;
  const manager = createDocumentSubscriptionSet((id, onNext, onError) => {
    next = onNext;
    fail = onError;
    return () => {};
  }, value => published.push(value), error => errors.push(error));
  manager.reconcile(['a']);
  next({ phone: '123' });
  fail('permission-denied');
  assert.deepEqual(published.at(-1), {});
  assert.deepEqual(errors, ['permission-denied']);
  manager.dispose();
  fail('late');
  assert.deepEqual(errors, ['permission-denied']);
});
