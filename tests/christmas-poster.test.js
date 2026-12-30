import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseChristmasTemplate,
  getChristmasReturnPath,
  normalizeChristmasMessage,
  normalizeChristmasRecipient
} from '../lib/christmas-poster.js';

test('trims recipient names and enforces the supported length', () => {
  assert.equal(normalizeChristmasRecipient('  Amina  '), 'Amina');
  assert.equal(normalizeChristmasRecipient('   '), null);
  assert.equal(normalizeChristmasRecipient('x'.repeat(81)), null);
});

test('validates New Year message length and chooses either saved collage layout', () => {
  assert.equal(normalizeChristmasMessage('  Wishing you a bright New Year  '), 'Wishing you a bright New Year');
  assert.equal(normalizeChristmasMessage('x'.repeat(161)), null);
  assert.equal(chooseChristmasTemplate(() => 0.2), 'scrapbook');
  assert.equal(chooseChristmasTemplate(() => 0.8), 'evergreen');
});

test('allows only safe Christmas create, poster-download, and report return paths', () => {
  const giftId = 'c3f78e6a-5b58-4df1-8e3f-7c14b6cb9959';
  assert.equal(getChristmasReturnPath('christmas.html?create=1'), '/christmas.html?create=1');
  assert.equal(getChristmasReturnPath(`christmas.html?gift=${giftId}&download=1`), `/christmas.html?gift=${giftId}&download=1`);
  assert.equal(getChristmasReturnPath(`christmas.html?gift=${giftId}&report=1`), `/christmas.html?gift=${giftId}&report=1`);
  assert.equal(getChristmasReturnPath('https://example.com/'), null);
  assert.equal(getChristmasReturnPath(`christmas.html?gift=${giftId}&next=https://example.com`), null);
  assert.equal(getChristmasReturnPath(`christmas.html?gift=${giftId}&report=1&next=https://example.com`), null);
});
