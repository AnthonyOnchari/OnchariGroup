import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getChristmasGreetingContent,
  isChristmasGreetingActive,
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

test('shows the Christmas greeting on December 24 and 25 in Nairobi time only', () => {
  assert.equal(isChristmasGreetingActive(new Date('2026-12-23T21:00:00.000Z')), true);
  assert.equal(isChristmasGreetingActive(new Date('2026-12-25T20:59:59.999Z')), true);
  assert.equal(isChristmasGreetingActive(new Date('2026-12-25T21:00:00.000Z')), false);
});

test('uses gift-creation copy without sign-in language for signed-in visitors', () => {
  const content = getChristmasGreetingContent(true);
  assert.match(content.title, /gift/i);
  assert.match(content.hint, /tap here/i);
  assert.doesNotMatch(`${content.title} ${content.message} ${content.hint} ${content.actionLabel}`, /sign.?in|sign.?up|google/i);
});
