import test from 'node:test';
import assert from 'node:assert/strict';
import { getNewYearGreetingYear } from '../lib/christmas-poster.js';
import { createNewYearMemoryPosterSvg, createNewYearPosterSvg } from '../lib/new-year-poster.js';
import { createSignaturePosterSvg } from '../lib/new-year-signature.js';

test('chooses the next New Year in December and the current year in January', () => {
  assert.equal(getNewYearGreetingYear(new Date('2026-12-29T12:00:00.000Z')), 2027);
  assert.equal(getNewYearGreetingYear(new Date('2027-01-01T00:00:00.000Z')), 2027);
  assert.throws(() => getNewYearGreetingYear(new Date('invalid')), RangeError);
});

test('creates readable New Year photo posters with safely escaped details', () => {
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
  assert.match(midnight, />From A &amp; B</);
  assert.doesNotMatch(midnight, /Onchari Group presents/);
  assert.match(midnight, /data:image\/jpeg;base64,family-photo/);
  assert.match(midnight, /data:image\/jpeg;base64,second-photo/);
  assert.match(midnight, /class="photo-collage-layer"/);
  assert.match(midnight, /fill="#143d2e" font-size="112"/);
  assert.match(midnight, /fill="#8c1f28"/);
  assert.match(midnight, /preserveAspectRatio="xMidYMid meet"/);
  assert.doesNotMatch(midnight, /photo-collage-backdrop/);
  assert.match(midnight, /data:image\/png;base64,christmas-background/);
  assert.match(midnight, /font-face/);
  assert.match(midnight, /width="64" height="64"/);
  assert.match(midnight, /<text x="40" y="1310" text-anchor="start"[^>]*>Sponsored by Onchari Group Cooperations<\/text>/);
  assert.doesNotMatch(midnight, /rx="16" fill=/);
  assert.doesNotMatch(midnight, /Christmas|Merry/);
  assert.match(ivory, /Happy New Year/);
  assert.match(ivory, /fill="#143d2e" font-size="112"/);
});

test('makes the first of three whole photos the large framed image', () => {
  const photos = [
    'data:image/jpeg;base64,group-photo',
    'data:image/jpeg;base64,portrait-photo',
    'data:image/jpeg;base64,landscape-photo'
  ];
  const poster = createNewYearMemoryPosterSvg({
    recipientName: 'Sam',
    senderName: 'Family',
    message: 'A new year together.',
    photos,
    photoDimensions: [
      { width: 1600, height: 900 },
      { width: 900, height: 1200 },
      { width: 1200, height: 900 }
    ],
    template: 'evergreen'
  });
  const frames = [...poster.matchAll(/<g class="photo-collage-layer">\s*<rect x="[\d.]+" y="[\d.]+" width="([\d.]+)" height="([\d.]+)"[^>]*>\s*<image href="([^"]+)"/g)];
  const areas = frames.map(([, width, height]) => Number(width) * Number(height));

  assert.equal(frames.length, 3);
  assert.deepEqual(frames.map(([, , , photo]) => photo), photos);
  assert.ok(areas[0] > areas[1] && areas[0] > areas[2]);
  assert.equal((poster.match(/preserveAspectRatio="xMidYMid meet"/g) || []).length, 3);
});

test('makes one portrait photo a wider, closer focal image', () => {
  const poster = createNewYearMemoryPosterSvg({
    recipientName: 'Jane',
    senderName: 'M100',
    message: 'Wishing you a bright New Year.',
    photos: ['data:image/jpeg;base64,portrait-photo'],
    photoDimensions: [{ width: 900, height: 1600 }],
    template: 'evergreen'
  });
  const frame = poster.match(/<g class="photo-collage-layer">\s*<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/);

  assert.ok(frame);
  assert.ok(Number(frame[3]) >= 490);
  assert.ok(Number(frame[3]) / Number(frame[4]) >= 0.85);
  assert.match(poster, /preserveAspectRatio="xMidYMid slice"/);
  assert.match(poster, /<text x="40" y="1310" text-anchor="start"[^>]*>Sponsored by Onchari Group Cooperations<\/text>/);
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
  assert.match(poster, /<text x="40" y="1310" text-anchor="start"[^>]*>Sponsored by Onchari Group Cooperations<\/text>/);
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

test('keeps four uploaded photos in separate non-overlapping frames', () => {
  const poster = createNewYearMemoryPosterSvg({
    recipientName: 'Sam',
    senderName: 'Family',
    message: 'A new year together.',
    photos: Array.from({ length: 4 }, (_, index) => `data:image/jpeg;base64,photo-${index}`),
    template: 'evergreen'
  });
  const frames = [...poster.matchAll(/<g class="photo-collage-layer">\s*<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
    .map(([, x, y, width, height]) => ({
      left: Number(x),
      top: Number(y),
      right: Number(x) + Number(width),
      bottom: Number(y) + Number(height)
    }));

  assert.equal(frames.length, 4);
  for (let first = 0; first < frames.length; first += 1) {
    for (let second = first + 1; second < frames.length; second += 1) {
      const a = frames[first];
      const b = frames[second];
      assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    }
  }
});

test('centers extra saved photos within the signature poster', () => {
  const poster = createSignaturePosterSvg({
    background: 'data:image/png;base64,background',
    cutout: 'data:image/png;base64,cutout',
    backCutout: 'data:image/png;base64,back-cutout',
    insetPhotos: Array.from({ length: 4 }, (_, index) => `data:image/jpeg;base64,photo-${index}`),
    recipientName: 'Sam',
    senderName: 'Family',
    year: 2027
  });
  const frames = [...poster.matchAll(/<rect x="([\d.]+)" y="812" width="238" height="166"/g)]
    .map(([, x]) => Number(x));

  assert.equal(frames.length, 4);
  assert.equal(frames[0], 37);
  assert.ok(frames[3] + 238 <= 1080);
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
