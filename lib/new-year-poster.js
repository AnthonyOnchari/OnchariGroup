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

const wrapMessage = (message, lineLength = 46) => {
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
    fireworks: ['#b58a4a', '#849b92']
  });

// Photo area sits between the year and the recipient's name.
const AREA = { x: 90, y: 485, width: 900, height: 515 };
const GAP = 18;

// Splits one row of the area into equal frames.
const row = (count, y, height) => {
  const width = (AREA.width - GAP * (count - 1)) / count;
  return Array.from({ length: count }, (_, index) => ({
    x: AREA.x + index * (width + GAP), y, width, height
  }));
};

const getPhotoSlots = (photoCount, photoDimensions) => {
  const { x, y, width, height } = AREA;
  const half = (height - GAP) / 2;

  if (photoCount === 1) {
    // Match the frame to the photo's shape so less of it is cropped away.
    const aspect = photoDimensions[0]
      ? photoDimensions[0].width / photoDimensions[0].height
      : 1.2;
    const frameWidth = Math.max(460, Math.min(width, height * aspect));
    return [{ x: (1080 - frameWidth) / 2, y, width: frameWidth, height }];
  }
  if (photoCount === 2) return row(2, y, height);
  if (photoCount === 3) {
    const main = 560;
    const side = width - main - GAP;
    return [
      { x, y, width: main, height },
      { x: x + main + GAP, y, width: side, height: half },
      { x: x + main + GAP, y: y + half + GAP, width: side, height: half }
    ];
  }
  if (photoCount === 4) {
    const top = 320;
    return [{ x, y, width, height: top }, ...row(3, y + top + GAP, height - top - GAP)];
  }
  if (photoCount === 5) {
    const top = 300;
    return [...row(2, y, top), ...row(3, y + top + GAP, height - top - GAP)];
  }
  return [...row(3, y, half), ...row(3, y + half + GAP, half)];
};

// Sharp, fully visible photos in white print frames.
const photoMarkup = (photos, photoDimensions) => getPhotoSlots(photos.length, photoDimensions)
  .map((slot, index) => {
    const dimensions = photoDimensions[index];
    const slotAspect = slot.width / slot.height;
    const sourceAspect = dimensions ? dimensions.width / dimensions.height : slotAspect;
    // Tall photos in wide frames are cropped from the bottom, to keep heads.
    const alignment = sourceAspect < slotAspect ? 'xMidYMin slice' : 'xMidYMid slice';
    const inner = { width: slot.width - 16, height: slot.height - 16 };
    return `<g class="photo-collage-layer">
      <rect x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" rx="18" fill="#ffffff" stroke="#c9a45c" stroke-width="2" filter="url(#photo-shadow)"/>
      <svg x="${slot.x + 8}" y="${slot.y + 8}" width="${inner.width}" height="${inner.height}">
        <clipPath id="photo-clip-${index}"><rect width="${inner.width}" height="${inner.height}" rx="12"/></clipPath>
        <image href="${escapeXml(photos[index])}" width="${inner.width}" height="${inner.height}" preserveAspectRatio="${alignment}" clip-path="url(#photo-clip-${index})"/>
      </svg>
    </g>`;
  }).join('');

const backgroundMarkup = (colors, backgroundImageDataUrl, hasPhotos) => `${backgroundImageDataUrl
  ? `<image href="${escapeXml(backgroundImageDataUrl)}" x="0" y="0" width="1080" height="1350" preserveAspectRatio="xMidYMid slice"/>`
  : `<rect width="1080" height="1350" fill="${colors.background}"/><circle cx="540" cy="320" r="360" fill="url(#ambient-glow)"/>`}
  ${hasPhotos ? '' : `<rect width="1080" height="1350" fill="${colors.overlay}" fill-opacity="${colors.overlayOpacity}"/>
  <path d="M45 450C215 360 325 468 540 410s338-42 495 34" fill="none" stroke="${colors.gold}" stroke-opacity="0.18" stroke-width="2"/>`}`;

const definitions = `<defs>
  <linearGradient id="midnight-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b1730"/><stop offset="0.55" stop-color="#172946"/><stop offset="1" stop-color="#271d3a"/></linearGradient>
  <linearGradient id="ivory-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffaf0"/><stop offset="0.58" stop-color="#f3ecdd"/><stop offset="1" stop-color="#e8e0ce"/></linearGradient>
  <radialGradient id="ambient-glow"><stop stop-color="#70839f" stop-opacity="0.3"/><stop offset="1" stop-color="#172946" stop-opacity="0"/></radialGradient>
  <linearGradient id="gold-foil" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#fff0bd"/><stop offset="0.48" stop-color="#d5aa5e"/><stop offset="1" stop-color="#98723b"/></linearGradient>
  <linearGradient id="deep-gold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b98d3e"/><stop offset="1" stop-color="#7d591f"/></linearGradient>
  <filter id="photo-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#10261d" flood-opacity="0.22"/></filter>
</defs>`;

const fireworkMarkup = (colors) => `${fireworks(108, 310, 52, colors.fireworks[0])}<g opacity="0.75">${fireworks(972, 390, 66, colors.fireworks[1])}</g>`;

const logoMarkup = (logoDataUrl, y) => (logoDataUrl
  ? `<image href="${escapeXml(logoDataUrl)}" x="514" y="${y}" width="52" height="52" preserveAspectRatio="xMidYMid meet"/>`
  : '');

const brandFooter = (logoDataUrl, colors) => `${logoMarkup(logoDataUrl, 1245)}
  <text x="540" y="1310" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="2">A NEW YEAR TO REMEMBER</text>`;

const posterShell = (colors, content, backgroundImageDataUrl = '', photos = []) => `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="2700" viewBox="0 0 1080 1350">
  ${definitions}
  ${backgroundMarkup(colors, backgroundImageDataUrl, photos.length > 0)}
  ${photos.length ? '' : `<rect x="28" y="28" width="1024" height="1294" rx="22" fill="none" stroke="${colors.border}" stroke-opacity="0.75" stroke-width="2"/>
  ${fireworkMarkup(colors)}`}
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

  // Your background is light in the middle and bottom, so use dark green text on it.
  const theme = getTheme(template);
  const colors = backgroundImageDataUrl
    ? { ...theme, headline: '#143d2e', name: '#8c1f28', body: '#263e36', label: '#143d2e' }
    : theme;
  const yearFill = backgroundImageDataUrl || template === 'scrapbook' ? 'url(#deep-gold)' : 'url(#gold-foil)';
  const nameFontSize = recipient.length > 28 ? 44 : recipient.length > 18 ? 56 : 76;
  const fitRecipient = recipient.length > 22 ? ' textLength="880" lengthAdjust="spacingAndGlyphs"' : '';
  const fitSender = sender.length > 30 ? ' textLength="820" lengthAdjust="spacingAndGlyphs"' : '';
  const serif = `font-family="Georgia, 'Times New Roman', serif" text-anchor="middle"`;
  const sans = 'font-family="Arial, sans-serif" text-anchor="middle"';
  const messages = wrapMessage(greeting).map((line, index) => (
    `<text x="540" y="${1122 + index * 30}" ${sans} fill="${colors.body}" font-size="24">${escapeXml(line)}</text>`
  )).join('');

  // The company name sits on a solid plaque so it stays readable over the pine branches.
  const content = `<rect x="340" y="58" width="400" height="48" rx="24" fill="#143d2e" stroke="#d5aa5e" stroke-width="2"/>
  <text x="540" y="89" ${sans} fill="#fff4d6" font-size="19" font-weight="700">Onchari Group presents</text>
  <text x="540" y="340" ${serif} fill="${colors.headline}" font-size="78" font-style="italic">Happy New Year</text>
  <text x="540" y="453" ${serif} fill="${yearFill}" font-size="128" font-weight="700" letter-spacing="6">${year}</text>
  ${photoMarkup(photos, photoDimensions)}
  <text x="540" y="1075" ${serif} fill="${colors.name}" font-size="${nameFontSize}" font-style="italic" font-weight="700"${fitRecipient}>${escapeXml(recipient)}</text>
  ${messages}
  <text x="540" y="1250" ${serif} fill="${colors.label}" font-size="24" font-style="italic"${fitSender}>With love, ${escapeXml(sender)}</text>
  ${logoMarkup(logoDataUrl, 1266)}`;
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