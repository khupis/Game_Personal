import test from 'node:test';
import assert from 'node:assert/strict';
import { INSCRIPTIONS, encode, decode, solved } from '../src/systems/cipher.js';

test('letters turn and wrap, everything else stays put', () => {
  assert.equal(encode('Xyz, a-b 9!', 3), 'Abc, d-e 9!');
  assert.equal(encode('Abc', -1), 'Zab');
  for (const s of [-30, 0, 7, 26, 55]) assert.equal(encode(encode(INSCRIPTIONS[0], s), -s), INSCRIPTIONS[0]);
});

test('the wall reads true at exactly the right number of lights', () => {
  for (const text of INSCRIPTIONS) for (let key = 1; key <= 8; key++) for (let lights = 0; lights <= 30; lights++) {
    assert.equal(decode(text, lights, key) === text, solved(lights, key), `${key} ${lights}`);
    assert.equal(solved(lights, key), lights % 26 === key);
  }
});

test('fourteen distinct inscriptions that fit the wall', () => {
  assert.equal(new Set(INSCRIPTIONS).size, 14);
  for (const t of INSCRIPTIONS) assert.ok(t.length < 60 && /^[A-Z ,.?]+$/.test(t), t);
});
