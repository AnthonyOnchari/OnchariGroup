import { preload, removeBackground } from '@imgly/background-removal';
import { createSignaturePosterSvg } from './new-year-signature.js';
import { normalizeChristmasMessage, normalizeChristmasRecipient } from './christmas-poster.js';

const cutoutModel = 'isnet_fp16';

const backgroundRemovalConfig = (onProgress) => ({
  model: cutoutModel,
  progress: (key, current, total) => onProgress?.({ key, current, total })
});

export const preloadNewYearCutout = (onProgress) => preload(backgroundRemovalConfig(onProgress));

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

// Trims the empty space around the person so the poster can position them properly.
const trim = async (blob) => {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare a family photo for the poster.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let left = canvas.width; let top = canvas.height; let right = 0; let bottom = 0;
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (data[(y * canvas.width + x) * 4 + 3] > 30) {
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
    }
    if (right <= left || bottom <= top) throw new Error('No person was found in this photo.');
    const out = document.createElement('canvas');
    out.width = right - left + 1;
    out.height = bottom - top + 1;
    const outContext = out.getContext('2d');
    if (!outContext) throw new Error('Could not prepare a family photo for the poster.');
    outContext.drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
};

const cutOut = async (file, onProgress) => trim(await removeBackground(file, backgroundRemovalConfig(onProgress)));

const splitMessage = (message, length = 46) => message.trim().split(/\s+/).reduce((lines, word) => {
  const last = lines[lines.length - 1];
  if (last && `${last} ${word}`.length <= length) lines[lines.length - 1] = `${last} ${word}`;
  else lines.push(word);
  return lines;
}, []);

export const makeSignaturePoster = async ({
  photos,
  background,
  recipientName,
  senderName,
  message,
  year = 2027,
  onProgress
}) => {
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > 6
    || photos.some((photo) => !(photo instanceof Blob) || photo.size < 1)) {
    throw new RangeError('Add between one and six valid family photos.');
  }
  if (typeof background !== 'string' || !/^data:image\/png;base64,/i.test(background)) {
    throw new RangeError('The New Year poster background must be a PNG data URL.');
  }
  const recipient = normalizeChristmasRecipient(recipientName);
  const sender = normalizeChristmasRecipient(senderName);
  const greeting = normalizeChristmasMessage(message);
  if (!recipient || !sender || !greeting) throw new RangeError('Poster names and message are required.');
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new RangeError('Poster year is invalid.');

  const cutoutCount = Math.min(photos.length, 2);
  onProgress?.({ stage: 'cutout', current: 1, total: cutoutCount });
  const cutout = await cutOut(photos[0], (progress) => onProgress?.({
    ...progress,
    stage: 'model-download',
    photo: 1,
    photoCount: cutoutCount
  }));
  onProgress?.({ stage: 'cutout', current: 1, total: cutoutCount, complete: true });
  let backCutout;
  if (photos[1]) {
    onProgress?.({ stage: 'cutout', current: 2, total: cutoutCount });
    backCutout = await cutOut(photos[1], (progress) => onProgress?.({
      ...progress,
      stage: 'model-download',
      photo: 2,
      photoCount: cutoutCount
    }));
    onProgress?.({ stage: 'cutout', current: 2, total: cutoutCount, complete: true });
  }
  const insetPhotos = [];
  for (const photo of photos.slice(2)) insetPhotos.push(await toDataUrl(photo));
  return createSignaturePosterSvg({
    background,
    cutout,
    backCutout,
    insetPhotos,
    recipientName: recipient,
    senderName: sender,
    messageLines: splitMessage(greeting),
    year
  });
};

export const createNewYearMemoryPosterSvg = async ({
  recipientName,
  senderName,
  message,
  year,
  photos,
  backgroundImageDataUrl,
  onProgress
}) => {
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > 6
    || photos.some((photo) => (photo instanceof Blob ? photo.size < 1
      : typeof photo !== 'string' || !/^data:image\/jpeg;base64,/i.test(photo)))) {
    throw new RangeError('Add between one and six compressed family photos.');
  }
  const photoFiles = await Promise.all(photos.map(async (photo, index) => {
    if (photo instanceof Blob) return photo;
    const response = await fetch(photo);
    if (!response.ok) throw new Error(`Could not read family photo ${index + 1}.`);
    return response.blob();
  }));
  return makeSignaturePoster({
    photos: photoFiles,
    background: backgroundImageDataUrl,
    recipientName,
    senderName,
    message,
    year,
    onProgress
  });
};
