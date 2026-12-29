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

const photoSlots = (dimensions) => {
  const portrait = dimensions.map(({ width, height }) => height > width * 1.08);
  const count = dimensions.length;
  if (count === 1) return [portrait[0]
    ? { x: 315, y: 455, width: 450, height: 390, fit: 'meet' }
    : { x: 105, y: 475, width: 870, height: 365, fit: 'slice' }];
  if (count === 2) {
    if (portrait.every(Boolean)) return [
      { x: 150, y: 450, width: 365, height: 405, fit: 'meet' },
      { x: 565, y: 450, width: 365, height: 405, fit: 'meet' }
    ];
    return [
      { x: 110, y: 480, width: 410, height: 345, fit: portrait[0] ? 'meet' : 'slice' },
      { x: 560, y: 480, width: 410, height: 345, fit: portrait[1] ? 'meet' : 'slice' }
    ];
  }
  if (count === 3) return dimensions.map((_, index) => ({
    x: 95 + index * 300,
    y: 485,
    width: 290,
    height: 330,
    fit: portrait[index] ? 'meet' : 'slice'
  }));
  if (count === 4) return dimensions.map((_, index) => ({
    x: 155 + (index % 2) * 410,
    y: 455 + Math.floor(index / 2) * 195,
    width: 360,
    height: 170,
    fit: portrait[index] ? 'meet' : 'slice'
  }));
  return dimensions.map((_, index) => ({
    x: 100 + (index % 3) * 300,
    y: 465 + Math.floor(index / 3) * 195,
    width: 280,
    height: 170,
    fit: portrait[index] ? 'meet' : 'slice'
  }));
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
    photoFill: '#ebe5d7',
    photoStroke: '#fffaf0',
    frame: '#f4ecd8',
    overlay: '#071326',
    overlayOpacity: 0.82,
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
    photoFill: '#e8e0d1',
    photoStroke: '#fffdf8',
    frame: '#fffdf8',
    overlay: '#fffaf0',
    overlayOpacity: 0.6,
    fireworks: ['#b58a4a', '#849b92']
  });

const photoMarkup = (photos, dimensions, colors) => {
  const slots = photoSlots(dimensions);
  return photos.map((photo, index) => {
    const slot = slots[index];
    const inset = 9;
    const imageWidth = slot.width - inset * 2;
    const imageHeight = slot.height - inset * 2;
    return `<g filter="url(#photo-shadow)">
      <rect x="${slot.x - 6}" y="${slot.y - 6}" width="${slot.width + 12}" height="${slot.height + 12}" rx="16" fill="${colors.frame}" stroke="${colors.gold}" stroke-width="2"/>
      <svg x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" viewBox="0 0 ${slot.width} ${slot.height}">
        <defs><clipPath id="photo-clip-${index}"><rect x="${inset}" y="${inset}" width="${imageWidth}" height="${imageHeight}" rx="10"/></clipPath></defs>
        <rect x="${inset}" y="${inset}" width="${imageWidth}" height="${imageHeight}" rx="10" fill="${colors.photoFill}"/>
        <image href="${escapeXml(photo)}" x="${inset}" y="${inset}" width="${imageWidth}" height="${imageHeight}" preserveAspectRatio="xMidYMid ${slot.fit}" clip-path="url(#photo-clip-${index})"/>
      </svg>
      <rect x="${slot.x + inset}" y="${slot.y + inset}" width="${imageWidth}" height="${imageHeight}" rx="10" fill="none" stroke="${colors.photoStroke}" stroke-opacity="0.5"/>
    </g>`;
  }).join('');
};

const backgroundMarkup = (colors, backgroundImageDataUrl) => `${backgroundImageDataUrl
  ? `<image href="${escapeXml(backgroundImageDataUrl)}" x="0" y="0" width="1080" height="1350" preserveAspectRatio="xMidYMid slice"/>`
  : `<rect width="1080" height="1350" fill="${colors.background}"/><circle cx="540" cy="320" r="360" fill="url(#ambient-glow)"/>`}
  <rect width="1080" height="1350" fill="${colors.overlay}" fill-opacity="${colors.overlayOpacity}"/>
  <path d="M45 450C215 360 325 468 540 410s338-42 495 34" fill="none" stroke="${colors.gold}" stroke-opacity="0.18" stroke-width="2"/>`;

const definitions = `<defs>
  <linearGradient id="midnight-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b1730"/><stop offset="0.55" stop-color="#172946"/><stop offset="1" stop-color="#271d3a"/></linearGradient>
  <linearGradient id="ivory-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffaf0"/><stop offset="0.58" stop-color="#f3ecdd"/><stop offset="1" stop-color="#e8e0ce"/></linearGradient>
  <radialGradient id="ambient-glow"><stop stop-color="#70839f" stop-opacity="0.3"/><stop offset="1" stop-color="#172946" stop-opacity="0"/></radialGradient>
  <linearGradient id="gold-foil" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#fff0bd"/><stop offset="0.48" stop-color="#d5aa5e"/><stop offset="1" stop-color="#98723b"/></linearGradient>
  <filter id="photo-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#080d1a" flood-opacity="0.22"/></filter>
</defs>`;

const fireworkMarkup = (colors) => `${fireworks(108, 310, 52, colors.fireworks[0])}<g opacity="0.75">${fireworks(972, 390, 66, colors.fireworks[1])}</g>`;

const brandFooter = (logoDataUrl, colors) => `${logoDataUrl
  ? `<image href="${escapeXml(logoDataUrl)}" x="514" y="1245" width="52" height="52" preserveAspectRatio="xMidYMid meet"/>`
  : ''}
  <text x="540" y="1310" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="3">A NEW YEAR TO REMEMBER</text>`;

const posterShell = (colors, content, backgroundImageDataUrl = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="2700" viewBox="0 0 1080 1350">
  ${definitions}
  ${backgroundMarkup(colors, backgroundImageDataUrl)}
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
  const resolvedDimensions = photoDimensions.length
    ? photoDimensions
    : photos.map(() => ({ width: 4, height: 3 }));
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
  ${photoMarkup(photos, resolvedDimensions, colors)}
  <text x="540" y="932" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="4">THIS YEAR IS FOR</text>
  <text x="540" y="1000" text-anchor="middle" fill="${colors.name}" font-family="Georgia, 'Times New Roman', serif" font-size="${nameFontSize}" font-style="italic"${fitRecipient}>${safeRecipient}</text>
  ${messages}
  <text x="540" y="1210" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="3"${fitSender}>WITH LOVE, ${safeSender}</text>
  ${brandFooter(logoDataUrl, colors)}`;
  return posterShell(colors, content, backgroundImageDataUrl);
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
