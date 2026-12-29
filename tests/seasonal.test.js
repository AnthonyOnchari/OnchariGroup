import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isNewYearGeneratorButtonActive,
  isChristmasHatActive
} from '../lib/seasonal.js';

test('shows the Christmas logo hat through December 28 in Nairobi time', () => {
  assert.equal(isChristmasHatActive(new Date('2026-12-23T21:00:00.000Z')), true);
  assert.equal(isChristmasHatActive(new Date('2026-12-28T20:59:59.999Z')), true);
});

test('hides the Christmas logo hat before December 24 and from December 29', () => {
  assert.equal(isChristmasHatActive(new Date('2026-12-23T20:59:59.999Z')), false);
  assert.equal(isChristmasHatActive(new Date('2026-12-28T21:00:00.000Z')), false);
});

test('shows the New Year generator button through January 3 in Nairobi time', () => {
  assert.equal(isNewYearGeneratorButtonActive(new Date('2026-12-28T20:59:59.999Z')), false);
  assert.equal(isNewYearGeneratorButtonActive(new Date('2026-12-28T21:00:00.000Z')), true);
  assert.equal(isNewYearGeneratorButtonActive(new Date('2027-01-03T20:59:59.999Z')), true);
  assert.equal(isNewYearGeneratorButtonActive(new Date('2027-01-03T21:00:00.000Z')), false);
});
