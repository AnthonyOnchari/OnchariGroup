import test from 'node:test';
import assert from 'node:assert/strict';
import { getNewYearGreetingYear } from '../lib/christmas-poster.js';
import { createNewYearMemoryPosterSvg, createNewYearPosterSvg } from '../lib/new-year-poster.js';

test('chooses the next New Year in December and the current year in January', () => {
  assert.equal(getNewYearGreetingYear(new Date('2026-12-29T12:00:00.000Z')), 2027);
  assert.equal(getNewYearGreetingYear(new Date('2027-01-01T00:00:00.000Z')), 2027);
  assert.throws(() => getNewYearGreetingYear(new Date('invalid')), RangeError);
});

test('creates polished New Year photo posters in both palettes with safely escaped details', () => {
  const posterOptions = {
    recipientName: 'A <Friend>',
    senderName: 'A & B',
    message: 'Wishing you warmth, laughter and a bright New Year.',
    year: 2027,
    photos: ['data:image/jpeg;base64,family-photo', 'data:image/jpeg;base64,second-photo'],
    photoDimensions: [{ width: 900, height: 1200 }, { width: 1200, height: 900 }],
    template: 'evergreen',
    logoDataUrl: 'data:image/png;base64,logo',
    backgroundImageDataUrl: 'data:image/png;base64,christmas-background'
  };
  const midnight = createNewYearMemoryPosterSvg(posterOptions);
  const ivory = createNewYearMemoryPosterSvg({ ...posterOptions, template: 'scrapbook' });

  assert.match(midnight, /Happy New Year/);
  assert.match(midnight, />2027</);
  assert.match(midnight, /A &lt;Friend&gt;/);
  assert.match(midnight, /WITH LOVE, A &amp; B/);
  assert.match(midnight, /data:image\/jpeg;base64,family-photo/);
  assert.match(midnight, /data:image\/jpeg;base64,second-photo/);
  assert.match(midnight, /class="photo-collage-backdrop"/);
  assert.match(midnight, /class="photo-collage-layer"/);
  assert.match(midnight, /class="photo-collage-backdrop"[^>]+x="120" y="420" width="840" height="500"/);
  assert.doesNotMatch(midnight, /class="photo-collage-backdrop"[^>]+x="-135"/);
  assert.match(midnight, /fill="#173b30"/);
  assert.match(midnight, /data:image\/png;base64,christmas-background/);
  assert.match(midnight, /photo-mask-1/);
  assert.doesNotMatch(midnight, /rx="16" fill=/);
  assert.doesNotMatch(midnight, /Christmas|Merry/);
  assert.notEqual(midnight, ivory);
});

test('creates a New Year fallback poster for older gifts without photos', () => {
  const poster = createNewYearPosterSvg(
    'Sam',
    2027,
    'data:image/png;base64,logo',
    'data:image/png;base64,christmas-background'
  );
  assert.match(poster, /Happy New Year/);
  assert.match(poster, /A NOTE FOR/);
  assert.match(poster, />2027</);
  assert.match(poster, /data:image\/png;base64,christmas-background/);
  assert.doesNotMatch(poster, /Christmas|Merry/);
});

test('renders all six uploads in the layered borderless collage', () => {
  const photos = Array.from({ length: 6 }, (_, index) => `data:image/jpeg;base64,photo-${index}`);
  const poster = createNewYearMemoryPosterSvg({
    recipientName: 'Sam',
    senderName: 'Family',
    message: 'A new year together.',
    photos,
    photoDimensions: photos.map(() => ({ width: 900, height: 1200 })),
    template: 'evergreen'
  });
  assert.match(poster, /data:image\/jpeg;base64,photo-5/);
  assert.equal((poster.match(/class="photo-collage-layer"/g) || []).length, 6);
});

test('rejects invalid poster details, layouts, and photo counts', () => {
  const posterOptions = {
    recipientName: 'Amina',
    senderName: 'Anthony',
    message: 'Happy New Year!',
    photos: ['data:image/jpeg;base64,photo'],
    template: 'evergreen'
  };
  assert.throws(() => createNewYearMemoryPosterSvg({ ...posterOptions, recipientName: ' ' }), RangeError);
  assert.throws(() => createNewYearMemoryPosterSvg({ ...posterOptions, year: 1999 }), RangeError);
  assert.throws(() => createNewYearMemoryPosterSvg({ ...posterOptions, template: 'christmas' }), RangeError);
  assert.throws(() => createNewYearMemoryPosterSvg({
    ...posterOptions,
    photos: Array(7).fill('data:image/jpeg;base64,photo')
  }), RangeError);
  assert.throws(() => createNewYearMemoryPosterSvg({
    ...posterOptions,
    backgroundImageDataUrl: 'data:image/jpeg;base64,not-a-png'
  }), RangeError);
});
