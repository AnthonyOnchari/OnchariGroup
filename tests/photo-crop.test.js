import test from 'node:test';
import assert from 'node:assert/strict';
import { getPhotoCropRect, getPhotoOrientationDimensions } from '../lib/photo-crop.js';

test('swaps the crop dimensions for quarter-turn orientations', () => {
  assert.deepEqual(getPhotoOrientationDimensions(1200, 800, 90), {
    width: 800,
    height: 1200
  });
  assert.deepEqual(getPhotoOrientationDimensions(1200, 800, 270), {
    width: 800,
    height: 1200
  });
  assert.deepEqual(getPhotoOrientationDimensions(1200, 800, 180), {
    width: 1200,
    height: 800
  });
});

test('rejects unsupported photo rotations', () => {
  assert.throws(() => getPhotoOrientationDimensions(1200, 800, 45), RangeError);
});

test('crops using the rotated portrait or landscape dimensions', () => {
  const dimensions = getPhotoOrientationDimensions(1200, 800, 90);
  assert.deepEqual(getPhotoCropRect(dimensions.width, dimensions.height, 2), {
    x: 200,
    y: 300,
    width: 400,
    height: 600
  });
});

test('fills a landscape crop frame from a portrait photo without empty sides', () => {
  assert.deepEqual(getPhotoCropRect(600, 1200, 1, 0.5, 0.5, 16 / 9), {
    x: 0,
    y: 431.25,
    width: 600,
    height: 337.5
  });
});

test('fills a portrait crop frame from a landscape photo without empty sides', () => {
  assert.deepEqual(getPhotoCropRect(1200, 800, 1, 0.5, 0.5, 9 / 16), {
    x: 375,
    y: 0,
    width: 450,
    height: 800
  });
});

test('keeps the complete photo at the default zoom', () => {
  assert.deepEqual(getPhotoCropRect(1200, 800), {
    x: 0,
    y: 0,
    width: 1200,
    height: 800
  });
});

test('returns a centered crop at higher zoom while preserving the photo shape', () => {
  assert.deepEqual(getPhotoCropRect(1200, 800, 2), {
    x: 300,
    y: 200,
    width: 600,
    height: 400
  });
});

test('clamps a repositioned crop to the photo edges', () => {
  assert.deepEqual(getPhotoCropRect(1200, 800, 2, 0, 1), {
    x: 0,
    y: 400,
    width: 600,
    height: 400
  });
});

test('rejects invalid photo dimensions and zoom levels', () => {
  assert.throws(() => getPhotoCropRect(0, 800), RangeError);
  assert.throws(() => getPhotoCropRect(1200, 800, 3.1), RangeError);
});
