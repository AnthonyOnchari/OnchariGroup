import {
  getNewYearGreetingYear,
  normalizeChristmasMessage,
  normalizeChristmasRecipient
} from './christmas-poster.js';
import { posterFontCss } from './new-year-fonts.js';

const escapeXml = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

const wrapMessage = (message, lineLength = 60) => {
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
const AREA = { x: 45, y: 478, width: 990, height: 552 };
const GAP = 18;
const BORDER = 8;

// A single portrait gets a wider focal crop. Multi-photo frames preserve their original proportions.
// Tries each way of splitting multiple photos into rows and keeps the largest layout.
// Three photos: the first one large, the other two stacked beside it.
const getFeatureSlots = ([main, top, bottom]) => {
  const pad = 2 * BORDER;
  let mainHeight = AREA.height - pad;
  // Column width at which the two small frames are exactly as tall as the large one.
  let side = (AREA.height - GAP - 2 * pad) / (1 / top + 1 / bottom);
  const scale = Math.min(1, (AREA.width - GAP - 2 * pad) / (main * mainHeight + side));
  mainHeight *= scale;
  side = (mainHeight - GAP - pad) / (1 / top + 1 / bottom);
  const mainWidth = main * mainHeight + pad;
  const x = (1080 - mainWidth - GAP - side - pad) / 2;
  const y = AREA.y + (AREA.height - mainHeight - pad) / 2;
  const right = x + mainWidth + GAP;
  return [
    { x, y, width: mainWidth, height: mainHeight + pad },
    { x: right, y, width: side + pad, height: side / top + pad },
    { x: right, y: y + side / top + pad + GAP, width: side + pad, height: side / bottom + pad }
  ];
};

const getPhotoSlots = (aspects) => {
  const count = aspects.length;
  if (count === 1) {
    const aspect = Math.max(aspects[0], 0.9);
    const scale = Math.min(1, (AREA.width - 2 * BORDER) / (aspect * (AREA.height - 2 * BORDER)));
    const height = (AREA.height - 2 * BORDER) * scale + 2 * BORDER;
    const width = aspect * (height - 2 * BORDER) + 2 * BORDER;
    return [{
      x: (1080 - width) / 2,
      y: AREA.y + (AREA.height - height) / 2,
      width,
      height
    }];
  }
  if (count === 3) return getFeatureSlots(aspects);
  let best;
  for (let breaks = 0; breaks < 2 ** (count - 1); breaks += 1) {
    const rows = [[]];
    aspects.forEach((aspect, index) => {
      rows[rows.length - 1].push(aspect);
      if (index < count - 1 && (breaks & (1 << index))) rows.push([]);
    });
    const heights = rows.map((row) => (AREA.width - GAP * (row.length - 1) - 2 * BORDER * row.length)
      / row.reduce((sum, aspect) => sum + aspect, 0));
    const fixed = GAP * (rows.length - 1) + 2 * BORDER * rows.length;
    const scale = Math.min(1, (AREA.height - fixed) / heights.reduce((sum, h) => sum + h, 0));
    const areas = rows.flatMap((row, i) => row.map((aspect) => aspect * (heights[i] * scale) ** 2));
    const score = Math.min(...areas) * count + areas.reduce((sum, v) => sum + v, 0);
    if (!best || score > best.score) {
      best = { score, rows, heights: heights.map((h) => h * scale) };
    }
  }

  const totalHeight = best.heights.reduce((sum, h) => sum + h + 2 * BORDER, 0) + GAP * (best.rows.length - 1);
  let y = AREA.y + (AREA.height - totalHeight) / 2;
  return best.rows.flatMap((row, i) => {
    const height = best.heights[i] + 2 * BORDER;
    const widths = row.map((aspect) => aspect * best.heights[i] + 2 * BORDER);
    let x = (1080 - widths.reduce((sum, w) => sum + w, 0) - GAP * (row.length - 1)) / 2;
    const slots = widths.map((width) => {
      const slot = { x, y, width, height };
      x += width + GAP;
      return slot;
    });
    y += height + GAP;
    return slots;
  });
};

// Photos in white print frames.
const photoMarkup = (photos, photoDimensions) => getPhotoSlots(photos.map((_, index) => (
  photoDimensions[index] ? photoDimensions[index].width / photoDimensions[index].height : 0.75
))).map((slot, index) => {
  const width = slot.width - 2 * BORDER;
  const height = slot.height - 2 * BORDER;
  const aspect = photoDimensions[index] ? photoDimensions[index].width / photoDimensions[index].height : 0.75;
  const preserveAspectRatio = photos.length === 1 && aspect < 0.9 ? 'xMidYMid slice' : 'xMidYMid meet';
  return `<g class="photo-collage-layer">
    <rect x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" rx="14" fill="#ffffff" stroke="#c9a45c" stroke-width="2" filter="url(#photo-shadow)"/>
    <image href="${escapeXml(photos[index])}" x="${slot.x + BORDER}" y="${slot.y + BORDER}" width="${width}" height="${height}" preserveAspectRatio="${preserveAspectRatio}"/>
  </g>`;
}).join('');

const backgroundMarkup = (colors, backgroundImageDataUrl, hasPhotos) => `${backgroundImageDataUrl
  ? `<image href="${escapeXml(backgroundImageDataUrl)}" x="0" y="0" width="1080" height="1350" preserveAspectRatio="xMidYMid slice"/>`
  : `<rect width="1080" height="1350" fill="${colors.background}"/><circle cx="540" cy="320" r="360" fill="url(#ambient-glow)"/>`}
  ${hasPhotos ? '' : `<rect width="1080" height="1350" fill="${colors.overlay}" fill-opacity="${colors.overlayOpacity}"/>
  <path d="M45 450C215 360 325 468 540 410s338-42 495 34" fill="none" stroke="${colors.gold}" stroke-opacity="0.18" stroke-width="2"/>`}`;

const definitions = `<defs>
  <style>${posterFontCss}</style>
  <linearGradient id="midnight-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b1730"/><stop offset="0.55" stop-color="#172946"/><stop offset="1" stop-color="#271d3a"/></linearGradient>
  <linearGradient id="ivory-background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffaf0"/><stop offset="0.58" stop-color="#f3ecdd"/><stop offset="1" stop-color="#e8e0ce"/></linearGradient>
  <radialGradient id="ambient-glow"><stop stop-color="#70839f" stop-opacity="0.3"/><stop offset="1" stop-color="#172946" stop-opacity="0"/></radialGradient>
  <linearGradient id="gold-foil" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#fff0bd"/><stop offset="0.48" stop-color="#d5aa5e"/><stop offset="1" stop-color="#98723b"/></linearGradient>
  <linearGradient id="deep-gold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b98d3e"/><stop offset="1" stop-color="#7d591f"/></linearGradient>
  <filter id="photo-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#10261d" flood-opacity="0.22"/></filter>
</defs>`;

const fireworkMarkup = (colors) => `${fireworks(108, 310, 52, colors.fireworks[0])}<g opacity="0.75">${fireworks(972, 390, 66, colors.fireworks[1])}</g>`;

const logoMarkup = (logoDataUrl, y, size = 52) => (logoDataUrl
  ? `<image href="${escapeXml(logoDataUrl)}" x="${(1080 - size) / 2}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/>`
  : '');

const brandFooter = (logoDataUrl, colors) => `${logoMarkup(logoDataUrl, 1232, 60)}
  <text x="540" y="1310" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700">Sponsored by Onchari Group Cooperations</text>`;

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
  const nameFontSize = recipient.length > 28 ? 56 : recipient.length > 18 ? 72 : 100;
  const fitRecipient = recipient.length > 22 ? ' textLength="880" lengthAdjust="spacingAndGlyphs"' : '';
  const fitSender = sender.length > 30 ? ' textLength="820" lengthAdjust="spacingAndGlyphs"' : '';
  const script = `font-family="'Great Vibes', cursive" text-anchor="middle"`;
  const sans = `font-family="Poppins, Arial, sans-serif" text-anchor="middle"`;
  const messages = wrapMessage(greeting).map((line, index) => (
    `<text x="540" y="${1146 + index * 29}" ${sans} fill="${colors.body}" font-size="22">${escapeXml(line)}</text>`
  )).join('');

  const content = `<text x="540" y="340" ${script} fill="${colors.headline}" font-size="112">Happy New Year</text>
  <text x="540" y="455" ${sans} fill="${yearFill}" font-size="112" font-weight="700" letter-spacing="10">${year}</text>
  ${photoMarkup(photos, photoDimensions)}
  <text x="540" y="1108" ${script} fill="${colors.name}" font-size="${nameFontSize}"${fitRecipient}>${escapeXml(recipient)}</text>
  ${messages}
  <text x="540" y="1258" ${sans} fill="${colors.label}" font-size="20" font-weight="600"${fitSender}>From ${escapeXml(sender)}</text>
  ${logoMarkup(logoDataUrl, 1265, 64)}
  <text x="540" y="1346" text-anchor="middle" fill="${colors.label}" font-family="Arial, sans-serif" font-size="16" font-weight="700">Sponsored by Onchari Group Cooperations</text>
`;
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
