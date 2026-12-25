import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseChristmasTemplate,
  createChristmasMemoryPosterSvg,
  createChristmasPosterSvg,
  getChristmasReturnPath,
  normalizeChristmasMessage,
  normalizeChristmasRecipient
} from '../lib/christmas-poster.js';

test('trims recipient names and enforces the supported length', () => {
  assert.equal(normalizeChristmasRecipient('  Amina  '), 'Amina');
  assert.equal(normalizeChristmasRecipient('   '), null);
  assert.equal(normalizeChristmasRecipient('x'.repeat(81)), null);
});

test('creates a poster SVG and safely escapes a recipient name', () => {
  const svg = createChristmasPosterSvg('A <Friend> & "You"', 2026, 'data:image/png;base64,logo');
  assert.match(svg, /Merry Christmas,/);
  assert.match(svg, /A &lt;Friend&gt; &amp; &quot;You&quot;/);
  assert.match(svg, /CHRISTMAS 2026/);
  assert.match(svg, /<image href="data:image\/png;base64,logo"/);
  assert.doesNotMatch(svg, /Gradient|gradient|opacity=/);
});

test('rejects invalid poster names and years', () => {
  assert.throws(() => createChristmasPosterSvg(' '), RangeError);
  assert.throws(() => createChristmasPosterSvg('Amina', 1999), RangeError);
});

test('validates message length and chooses either family-card layout', () => {
  assert.equal(normalizeChristmasMessage('  Merry Christmas  '), 'Merry Christmas');
  assert.equal(normalizeChristmasMessage('x'.repeat(161)), null);
  assert.equal(chooseChristmasTemplate(() => 0.2), 'scrapbook');
  assert.equal(chooseChristmasTemplate(() => 0.8), 'evergreen');
});

test('creates both photo collage layouts with escaped personal details', () => {
  const posterOptions = {
    recipientName: 'A <Friend>',
    senderName: 'A & B',
    message: 'Wishing you a lovely Christmas.',
    year: 2026,
    photos: ['data:image/jpeg;base64,photo-one'],
    template: 'scrapbook'
  };
  const scrapbook = createChristmasMemoryPosterSvg(posterOptions);
  const evergreen = createChristmasMemoryPosterSvg({ ...posterOptions, template: 'evergreen' });
  assert.match(scrapbook, /A &lt;Friend&gt;/);
  assert.match(scrapbook, /A &amp; B/);
  assert.match(scrapbook, /data:image\/jpeg;base64,photo-one/);
  assert.match(evergreen, /Wishing you a lovely Christmas/);
  assert.notEqual(scrapbook, evergreen);
  assert.throws(() => createChristmasMemoryPosterSvg({
    ...posterOptions,
    photos: Array(7).fill('data:image/jpeg;base64,photo')
  }), RangeError);
});

test('allows only safe Christmas create and poster-download return paths', () => {
  const giftId = 'c3f78e6a-5b58-4df1-8e3f-7c14b6cb9959';
  assert.equal(getChristmasReturnPath('christmas.html?create=1'), '/christmas.html?create=1');
  assert.equal(getChristmasReturnPath(`christmas.html?gift=${giftId}&download=1`), `/christmas.html?gift=${giftId}&download=1`);
  assert.equal(getChristmasReturnPath('https://example.com/'), null);
  assert.equal(getChristmasReturnPath(`christmas.html?gift=${giftId}&next=https://example.com`), null);
});
