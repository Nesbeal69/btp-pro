import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { formatMobile, isValidMobile, mobileFromEvent, smsHref, typeMobile } from './phone.js';

const server = createRequire(import.meta.url)('../../functions/phone.js');
const VALID = ['0612345678', '06 12 34 56 78', '06.12.34.56.78', '07-12-34-56-78', '+33612345678', '+33 6 12 34 56 78', '+33 (0)6 12 34 56 78', '0033712345678'];
const INVALID = ['', '06 12', '061234567', '06123456789', '0112345678', '0812345678', '+33112345678', '+351 912 345 678', '612345678', '06 12 34 56 7a'];

test('mobiles français seulement : 06, 07, +33 6, +33 7, même règle sur le serveur', () => {
  for (const phone of VALID) {
    assert.ok(isValidMobile(phone), phone);
    assert.match(formatMobile(phone), /^0[67]( \d{2}){4}$/, phone);
    assert.equal(server.normalizeMobile(phone), formatMobile(phone), phone);
  }
  for (const phone of INVALID) {
    assert.equal(isValidMobile(phone), false, phone);
    assert.equal(server.normalizeMobile(phone), '', phone);
  }
  assert.equal(formatMobile('+351 912 345 678'), '+351 912 345 678');
});

test('espaces ajoutés pendant la saisie, sans couper ni gêner une correction', () => {
  assert.equal(typeMobile('0612'), '06 12');
  assert.equal(typeMobile('06 1'), '06 1');
  assert.equal(typeMobile('06 '), '06');
  assert.equal(typeMobile('+33612345678'), '+33 6 12 34 56 78');
  assert.equal(typeMobile('+3'), '+3');
  assert.equal(typeMobile(''), '');
  assert.equal(typeMobile('06123456789'), '06 12 34 56 78 9');
  assert.equal(mobileFromEvent({ target: { value: '06 912 34', selectionStart: 4 } }), '06 912 34');
  assert.equal(mobileFromEvent({ target: { value: '06123', selectionStart: 5 } }), '06 12 3');
});

test('SMS prérempli', () => {
  assert.equal(smsHref('+33 6 12 34 56 78', 'a b'), 'sms:0612345678?&body=a%20b');
  assert.equal(smsHref('', 'a'), 'sms:?&body=a');
});
