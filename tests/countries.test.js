import test from 'node:test';
import assert from 'node:assert/strict';
import { countryFlag, countryName, normalizeCountryCode } from '../countries.js';

test('normalizes lowercase country codes for the profile flag and name', () => {
  assert.equal(normalizeCountryCode(' ke '), 'KE');
  assert.equal(countryFlag('ke'), '🇰🇪');
  assert.equal(countryName('ke'), 'Kenya');
});

test('returns no country name or flag for an empty code', () => {
  assert.equal(countryFlag(''), '');
  assert.equal(countryName(''), '');
});
