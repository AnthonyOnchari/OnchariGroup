import { removeBackground } from '@imgly/background-removal';
import { createSignaturePosterSvg } from './new-year-signature.js';
import { normalizeChristmasMessage, normalizeChristmasRecipient } from './christmas-poster.js';

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

// Trims the empty space around the person so the poster can position them properly.
const trim = async (blob) => {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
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
  out.getContext('2d').drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
};

const cutOut = async (file) => trim(await removeBackground(file, { model: 'isnet' }));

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
  year = 2027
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

  const cutout = await cutOut(photos[0]);
  const backCutout = photos[1] ? await cutOut(photos[1]) : undefined;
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
  backgroundImageDataUrl
}) => {
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > 6
    || photos.some((photo) => typeof photo !== 'string' || !/^data:image\/jpeg;base64,/i.test(photo))) {
    throw new RangeError('Add between one and six compressed family photos.');
  }
  const photoFiles = [];
  for (const [index, photo] of photos.entries()) {
    const response = await fetch(photo);
    if (!response.ok) throw new Error(`Could not read family photo ${index + 1}.`);
    photoFiles.push(new File([await response.blob()], `family-photo-${index + 1}.jpg`, { type: 'image/jpeg' }));
  }
  return makeSignaturePoster({
    photos: photoFiles,
    background: backgroundImageDataUrl,
    recipientName,
    senderName,
    message,
    year
  });
};
