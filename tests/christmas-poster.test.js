import test from 'node:test';
import assert from 'node:assert/strict';
import { createChristmasPosterSvg, normalizeChristmasRecipient } from '../lib/christmas-poster.js';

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
