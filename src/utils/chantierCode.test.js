import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { CHANTIER_CODE_ALPHABET, CHANTIER_CODE_PATTERN, generateChantierCode } from './chantierCode.js';

const require = createRequire(import.meta.url);

test('generated codes follow the CHT-XXXXXX format of createChantier', () => {
  const codes = new Set();
  for (let index = 0; index < 500; index += 1) {
    const code = generateChantierCode();
    assert.match(code, CHANTIER_CODE_PATTERN);
    codes.add(code);
  }
  assert.ok(codes.size > 490, 'codes are random');
});

test('the alphabet matches the server alphabet', async () => {
  const source = require('node:fs').readFileSync(new URL('../../functions/projectAdmin.js', import.meta.url), 'utf8');
  assert.ok(source.includes(`const CODE_ALPHABET = "${CHANTIER_CODE_ALPHABET}";`));
});

test('each character comes from the random draw', () => {
  // 32 symboles : 256 en est un multiple, aucune valeur n'est rejetée.
  const code = generateChantierCode(buffer => buffer.map((_, index) => index));
  assert.equal(code, 'CHT-ABCDEF');
});
