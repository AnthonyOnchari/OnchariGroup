import {
  getNewYearGreetingYear,
  normalizeChristmasMessage,
  normalizeChristmasRecipient
} from './christmas-poster.js';

const escapeXml = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

const wrapMessage = (message, lineLength = 44) => {
  const words = message.trim().split(/\s+/).flatMap((word) => {
    const characters = Array.from(word);
    const chunks = [];
    while (characters.length > lineLength) chunks.push(characters.splice(0, lineLength).join(''));
    if (characters.length) chunks.push(characters.join(''));
    return chunks;
  });
  const lines = [];
  let line = '';
  words.forEach((word) => {
    if (line && `${line} ${word}`.length > lineLength) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  });
  if (line) lines.push(line);
  return lines.slice(0, 5);
};

const fireworks = (x, y, radius, color) => `<g transform="translate(${x} ${y})" fill="none" stroke="${color}" stroke-linecap="round">
  ${Array.from({ length: 10 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 10;
    const inner = radius * 0.3;
    const outer = radius * (index % 2 ? 0.82 : 1);
    return `<path d="M${(Math.cos(angle) * inner).toFixed(1)} ${(Math.sin(angle) * inner).toFixed(1)}L${(Math.cos(angle) * outer).toFixed(1)} ${(Math.sin(angle) * outer).toFixed(1)}" stroke-width="2"/>`;
  }).join('')}
  <circle r="4" fill="${color}" stroke="none"/>
</g>`;

const getTheme = (template) => (template === 'evergreen'
  ? {
    background: 'url(#midnight-background)',
    border: '#d8b96d',
    gold: '#e4c57c',
    headline: '#fff8e9',
    name: '#fff8e9',
    body: '#e9e4d8',
    label: '#d9bf83',
    overlay: '#071326',
    overlayOpacity: 0.82,
    photoVignette: 'photo-vignette-midnight',
    fireworks: ['#d7b765', '#8dc9c2']
  }
  : {
    background: 'url(#ivory-background)',
    border: '#9e7840',
    gold: '#b58a4a',
    headline: '#17233a',
    name: '#17233a',
    body: '#45485a',
    label: '#815c2f',
    overlay: '#fffaf0',
    overlayOpacity: 0.6,
    photoVignette: 'photo-vignette-ivory',
    fireworks: ['#b58a4a', '#849b92']
  });

const collageSlots = {
  1: [{ photoIndex: 0, x: 260, y: 455, width: 560, height: 435, shape: 'portrait' }],
  2: [
    { photoIndex: 0, x: 260, y: 455, width: 560, height: 435, shape: 'portrait' },
    { photoIndex: 1, x: 55, y: 680, width: 225, height: 225, shape: 'oval' }
  ],
  3: [
    { photoIndex: 0, x: 260, y: 455, width: 560, height: 435, shape: 'portrait' },
    { photoIndex: 1, x: 55, y: 680, width: 225, height: 225, shape: 'oval' },
    { photoIndex: 2, x: 800, y: 680, width: 225, height: 225, shape: 'oval' }
  ],
  4: [
    { photoIndex: 0, x: 260, y: 455, width: 560, height: 435, shape: 'portrait' },
    { photoIndex: 1, x: 25, y: 690, width: 190, height: 190, shape: 'oval' },
    { photoIndex: 2, x: 445, y: 700, width: 190, height: 190, shape: 'oval' },
    { photoIndex: 3, x: 865, y: 690, width: 190, height: 190, shape: 'oval' }
  ],
  5: [
    { photoIndex: 0, x: 260, y: 455, width: 560, height: 435, shape: 'portrait' },
    { photoIndex: 1, x: 15, y: 700, width: 175, height: 175, shape: 'oval' },
    { photoIndex: 2, x: 250, y: 710, width: 175, height: 175, shape: 'oval' },
    { photoIndex: 3, x: 655, y: 710, width: 175, height: 175, shape: 'oval' },
    { photoIndex: 4, x: 890, y: 700, width: 175, height: 175, shape: 'oval' }
  ],
  6: [
    { photoIndex: 0, x: 260, y: 455, width: 560, height: 435, shape: 'portrait' },
    { photoIndex: 1, x: 0, y: 705, width: 165, height: 165, shape: 'oval' },
    { photoIndex: 2, x: 205, y: 715, width: 165, height: 165, shape: 'oval' },
    { photoIndex: 3, x: 415, y: 715, width: 165, height: 165, shape: 'oval' },
    { photoIndex: 4, x: 625, y: 715, width: 165, height: 165, shape: 'oval' },
    { photoIndex: 5, x: 835, y: 705, width: 165, height: 165, shape: 'oval' }
  ]
};

const collageClip = ({ width, height, shape }) => {
  if (shape === 'oval') return `<ellipse cx="${width / 2}" cy="${height / 2}" rx="${width * 0.49}" ry="${height * 0.49}"/>`;
  if (shape === 'portrait') return `<path d="M${width * 0.5} 0C${width * 0.77} 0 ${width * 0.98} ${height * 0.18} ${width * 0.98} ${height * 0.43}S${width * 0.81} ${height * 0.96} ${width * 0.52} ${height}S${width * 0.02} ${height * 0.78} ${width * 0.02} ${height * 0.48}S${width * 0.23} 0 ${width * 0.5} 0Z"/>`;
  return `<path d="M${width * 0.08} ${height * 0.22}C${width * 0.23} ${height * 0.01} ${width * 0.4} ${height * 0.12} ${width * 0.59} ${height * 0.03}S${width * 1.04} ${height * 0.18} ${width * 0.97} ${height * 0.48}S${width * 0.83} ${height * 0.87} ${width * 0.67} ${height * 0.97}S${width * 0.28} ${height * 0.91} ${width * 0.11} ${height * 0.82}S-${width * 0.03} ${height * 0.43} ${width * 0.08} ${height * 0.22}Z"/>`;
};

const photoMarkup = (photos) => {
  const slots = collageSlots[photos.length] ?? [];
  return slots.map((slot) => {
    const photoIndex = slot.photoIndex;
    return `<svg class="photo-collage-layer" x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" viewBox="0 0 ${slot.width} ${slot.height}" overflow="visible">
      <defs><mask id="photo-mask-${photoIndex}" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="${slot.width}" height="${slot.height}">${collageClip(slot).replace('/>', ' filter="url(#soft-photo-mask)"/>')}</mask></defs>
      <image href="${escapeXml(photos[photoIndex])}" x="0" y="0" width="${slot.width}" height="${slot.height}" preserveAspectRatio="xMidYMid slice" mask="url(#photo-mask-${photoIndex})" filter="url(#photo-shadow)"/>
    </svg>`;
  }).join('');
};

const backgroundMarkup = (colors, backgroundImageDataUrl, heroPhoto) => `${backgroundImageDataUrl
  ? `<image href="${escapeXml(backgroundImageDataUrl)}" x="0" y="0" width="1080" height="1350" preserveAspectRatio="xMidYMid slice"/>`
  : `<rect width="1080" height="1350" fill="${colors.background}"/><circle cx="540" cy="320" r="360" fill="url(#ambient-glow)"/>`}
  ${heroPhoto
    ? `<image class="photo-collage-backdrop" href="${escapeXml(heroPhoto)}" x="-135" y="-170" width="1350" height="1690" preserveAspectRatio="xMidYMid slice" filter="url(#photo-backdrop-soften)"/>
      ${backgroundImageDataUrl ? `<image href="${escapeXml(backgroundImageDataUrl)}" x="0" y="0" width="1080" height="1350" opacity="0.2" mask="url(#seasonal-image-mask)" preserveAspectRatio="xMidYMid slice"/>` : ''}
      <rect width="1080" height="1350" fill="url(#${colors.photoVignette})"/>`
    : `<rect width="1080" height="1350" fill="${colors.overlay}" fill-opacity="${colors.overlayOpacity}"/>`}
  ${heroPhoto ? '' : `<path d="M45 450C215 360 325 468 540 410s338-42 495 34" fill="none" stroke="${colors.gold}" stroke-opacity="0.18" stroke-width="2"/>`}`;

const definitions = `<defs>
  <linearGradient id="midnight-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b1730"/><stop offset="0.55" stop-color="#172946"/><stop offset="1" stop-color="#271d3a"/></linearGradient>
  <linearGradient id="ivory-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffaf0"/><stop offset="0.58" stop-color="#f3ecdd"/><stop offset="1" stop-color="#e8e0ce"/></linearGradient>
  <radialGradient id="ambient-glow"><stop stop-color="#70839f" stop-opacity="0.3"/><stop offset="1" stop-color="#172946" stop-opacity="0"/></radialGradient>
  <linearGradient id="gold-foil" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#fff0bd"/><stop offset="0.48" stop-color="#d5aa5e"/><stop offset="1" stop-color="#98723b"/></linearGradient>
  <linearGradient id="photo-vignette-midnight" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#071326" stop-opacity="0.86"/><stop offset="0.28" stop-color="#071326" stop-opacity="0.72"/><stop offset="0.48" stop-color="#071326" stop-opacity="0.35"/><stop offset="0.68" stop-color="#071326" stop-opacity="0.45"/><stop offset="1" stop-color="#071326" stop-opacity="0.88"/></linearGradient>
  <linearGradient id="photo-vignette-ivory" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fffaf0" stop-opacity="0.82"/><stop offset="0.28" stop-color="#fffaf0" stop-opacity="0.7"/><stop offset="0.48" stop-color="#fffaf0" stop-opacity="0.45"/><stop offset="0.68" stop-color="#fffaf0" stop-opacity="0.55"/><stop offset="1" stop-color="#fffaf0" stop-opacity="0.88"/></linearGradient>
  <linearGradient id="seasonal-image-fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="white" stop-opacity="0.82"/><stop offset="0.28" stop-color="white" stop-opacity="0.22"/><stop offset="0.48" stop-color="white" stop-opacity="0.04"/><stop offset="0.7" stop-color="white" stop-opacity="0.08"/><stop offset="1" stop-color="white" stop-opacity="0.42"/></linearGradient>
  <mask id="seasonal-image-mask" mask-type="alpha"><rect width="1080" height="1350" fill="url(#seasonal-image-fade)"/></mask>
  <filter id="photo-backdrop-soften" x="-8%" y="-8%" width="116%" height="116%"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="soft-photo-mask" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="12"/></filter>
  <filter id="photo-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#080d1a" flood-opacity="0.16"/></filter>
</defs>`;

const fireworkMarkup = (colors) => `${fireworks(108, 310, 52, colors.fireworks[0])}<g opacity="0.75">${fireworks(972, 390, 66, colors.fireworks[1])}</g>`;

const brandFooter = (logoDataUrl, colors) => `${logoDataUrl
  ? `<image href="${escapeXml(logoDataUrl)}" x="514" y="1245" width="52" height="52" preserveAspectRatio="xMidYMid meet"/>`
  : ''}
  <text x="540" y="1310" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="3">A NEW YEAR TO REMEMBER</text>`;

const posterShell = (colors, content, backgroundImageDataUrl = '', photos = []) => `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="2700" viewBox="0 0 1080 1350">
  ${definitions}
  ${backgroundMarkup(colors, backgroundImageDataUrl, photos[0])}
  <rect x="28" y="28" width="1024" height="1294" rx="22" fill="none" stroke="${colors.border}" stroke-opacity="0.75" stroke-width="2"/>
  ${fireworkMarkup(colors)}
  ${content}
</svg>`;

export const createNewYearMemoryPosterSvg = ({
  recipientName,
  senderName,
  message,
  year = getNewYearGreetingYear(),
  photos,
  photoDimensions = [],
  template,
  logoDataUrl = '',
  backgroundImageDataUrl = ''
}) => {
  const recipient = normalizeChristmasRecipient(recipientName);
  const sender = normalizeChristmasRecipient(senderName);
  const greeting = normalizeChristmasMessage(message);
  if (!recipient) throw new RangeError('Recipient name must be between 1 and 80 characters.');
  if (!sender) throw new RangeError('Sender name must be between 1 and 80 characters.');
  if (!greeting) throw new RangeError('The message must be between 1 and 160 characters.');
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new RangeError('Poster year is invalid.');
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > 6) {
    throw new RangeError('Add between 1 and 6 family photos.');
  }
  if (photos.some((photo) => typeof photo !== 'string' || !/^data:image\/jpeg;base64,/i.test(photo))) {
    throw new RangeError('Family photos must be compressed JPEG data.');
  }
  if (!Array.isArray(photoDimensions) || (photoDimensions.length > 0 && photoDimensions.length !== photos.length)
    || photoDimensions.some((dimensions) => !dimensions
      || !Number.isFinite(dimensions.width) || !Number.isFinite(dimensions.height)
      || dimensions.width < 1 || dimensions.height < 1)) {
    throw new RangeError('Family photo dimensions could not be read.');
  }
  if (!['scrapbook', 'evergreen'].includes(template)) throw new RangeError('Poster template is invalid.');
  if (logoDataUrl && !/^data:image\/png;base64,/i.test(logoDataUrl)) {
    throw new RangeError('The Onchari Group logo must be a PNG data URL.');
  }
  if (backgroundImageDataUrl && !/^data:image\/png;base64,/i.test(backgroundImageDataUrl)) {
    throw new RangeError('The New Year poster background must be a PNG data URL.');
  }

  const colors = getTheme(template);
  const safeRecipient = escapeXml(recipient);
  const safeSender = escapeXml(sender.toUpperCase());
  const nameFontSize = recipient.length > 28 ? 38 : recipient.length > 18 ? 46 : 56;
  const fitRecipient = recipient.length > 18 ? ' textLength="880" lengthAdjust="spacingAndGlyphs"' : '';
  const fitSender = sender.length > 30 ? ' textLength="820" lengthAdjust="spacingAndGlyphs"' : '';
  const messages = wrapMessage(greeting).map((line, index) => (
    `<text x="540" y="${1080 + index * 30}" text-anchor="middle" fill="${colors.body}" font-family="Arial, sans-serif" font-size="23">${escapeXml(line)}</text>`
  )).join('');
  const content = `<text x="540" y="108" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="5">ONCHARI GROUP PRESENTS</text>
  <text x="540" y="194" text-anchor="middle" fill="${colors.headline}" font-family="Georgia, 'Times New Roman', serif" font-size="60">Happy New Year</text>
  <text x="540" y="365" text-anchor="middle" fill="url(#gold-foil)" font-family="Georgia, 'Times New Roman', serif" font-size="142" font-weight="700" letter-spacing="3">${year}</text>
  <path d="M410 405h260" stroke="${colors.gold}" stroke-width="2"/><circle cx="540" cy="405" r="5" fill="${colors.gold}"/>
  <text x="540" y="440" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="3">MOMENTS WORTH KEEPING</text>
  ${photoMarkup(photos)}
  <text x="540" y="932" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="4">THIS YEAR IS FOR</text>
  <text x="540" y="1000" text-anchor="middle" fill="${colors.name}" font-family="Georgia, 'Times New Roman', serif" font-size="${nameFontSize}" font-style="italic"${fitRecipient}>${safeRecipient}</text>
  ${messages}
  <text x="540" y="1210" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="3"${fitSender}>WITH LOVE, ${safeSender}</text>
  ${brandFooter(logoDataUrl, colors)}`;
  return posterShell(colors, content, backgroundImageDataUrl, photos);
};

export const createNewYearPosterSvg = (
  recipientName,
  year = getNewYearGreetingYear(),
  logoDataUrl = '',
  backgroundImageDataUrl = ''
) => {
  const recipient = normalizeChristmasRecipient(recipientName);
  if (!recipient) throw new RangeError('Recipient name must be between 1 and 80 characters.');
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new RangeError('Poster year is invalid.');
  if (logoDataUrl && !/^data:image\/png;base64,/i.test(logoDataUrl)) {
    throw new RangeError('The Onchari Group logo must be a PNG data URL.');
  }
  if (backgroundImageDataUrl && !/^data:image\/png;base64,/i.test(backgroundImageDataUrl)) {
    throw new RangeError('The New Year poster background must be a PNG data URL.');
  }
  const colors = getTheme('evergreen');
  const safeRecipient = escapeXml(recipient);
  const nameFontSize = recipient.length > 28 ? 38 : recipient.length > 18 ? 46 : 56;
  const fitRecipient = recipient.length > 18 ? ' textLength="880" lengthAdjust="spacingAndGlyphs"' : '';
  return posterShell(colors, `<text x="540" y="150" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="5">ONCHARI GROUP PRESENTS</text>
  <text x="540" y="275" text-anchor="middle" fill="${colors.headline}" font-family="Georgia, 'Times New Roman', serif" font-size="68">Happy New Year</text>
  <text x="540" y="450" text-anchor="middle" fill="url(#gold-foil)" font-family="Georgia, 'Times New Roman', serif" font-size="150" font-weight="700">${year}</text>
  <rect x="128" y="530" width="824" height="440" rx="24" fill="#ffffff" fill-opacity="0.07" stroke="${colors.border}" stroke-opacity="0.65"/>
  <text x="540" y="650" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="4">A NOTE FOR</text>
  <text x="540" y="742" text-anchor="middle" fill="${colors.name}" font-family="Georgia, 'Times New Roman', serif" font-size="${nameFontSize}" font-style="italic"${fitRecipient}>${safeRecipient}</text>
  <text x="540" y="825" text-anchor="middle" fill="${colors.body}" font-family="Arial, sans-serif" font-size="24">May the year ahead bring you laughter,</text>
  <text x="540" y="865" text-anchor="middle" fill="${colors.body}" font-family="Arial, sans-serif" font-size="24">good health and moments worth keeping.</text>
  ${brandFooter(logoDataUrl, colors)}`, backgroundImageDataUrl);
};
