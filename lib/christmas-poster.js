const escapeXml = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

export const normalizeChristmasRecipient = (value) => {
  const name = value.trim();
  return name.length >= 1 && name.length <= 80 && !/[\u0000-\u001f\u007f]/u.test(name) ? name : null;
};

export const normalizeChristmasMessage = (value) => {
  const message = value.trim();
  return message.length >= 1 && message.length <= 160 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(message) ? message : null;
};

export const chooseChristmasTemplate = (random = Math.random) => (
  random() < 0.5 ? 'scrapbook' : 'evergreen'
);

export const getChristmasReturnPath = (candidate) => {
  if (typeof candidate !== 'string') return null;
  try {
    const url = new URL(candidate, 'https://onchari.invalid/');
    if (url.origin !== 'https://onchari.invalid' || !url.pathname.endsWith('/christmas.html') || url.hash) return null;
    if (url.search === '?create=1') return `${url.pathname}${url.search}`;
    const giftId = url.searchParams.get('gift') || '';
    const isGiftDownload = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(giftId)
      && url.searchParams.get('download') === '1'
      && [...url.searchParams.keys()].length === 2;
    return isGiftDownload ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
};

const wrapMessage = (message, maxLineLength = 42) => {
  const words = message.trim().split(/\s+/).flatMap((word) => {
    const characters = Array.from(word);
    const chunks = [];
    while (characters.length > maxLineLength) chunks.push(characters.splice(0, maxLineLength).join(''));
    if (characters.length) chunks.push(characters.join(''));
    return chunks;
  });
  const lines = [];
  let line = '';
  words.forEach((word) => {
    if (line && `${line} ${word}`.length > maxLineLength) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  });
  if (line) lines.push(line);
  return lines;
};

const photoSlots = (dimensions) => {
  const portrait = dimensions.map(({ width, height }) => height > width * 1.08);
  const count = dimensions.length;
  if (count === 1) return [portrait[0]
    ? { x: 370, y: 650, width: 340, height: 420, fit: 'meet' }
    : { x: 100, y: 680, width: 880, height: 430, fit: 'slice' }];
  if (count === 2) {
    if (portrait.every(Boolean)) return [
      { x: 105, y: 650, width: 400, height: 430, fit: 'meet' },
      { x: 575, y: 650, width: 400, height: 430, fit: 'meet' }
    ];
    if (portrait.some(Boolean)) return portrait.map((isPortrait, index) => isPortrait
      ? { x: index === 0 ? 65 : 695, y: 655, width: 320, height: 420, fit: 'meet' }
      : { x: index === 0 ? 65 : 415, y: 695, width: 600, height: 340, fit: 'slice' });
    return [
      { x: 65, y: 690, width: 455, height: 360, fit: 'slice' },
      { x: 560, y: 690, width: 455, height: 360, fit: 'slice' }
    ];
  }
  if (count === 3) return dimensions.map((_, index) => portrait[index]
    ? { x: 70 + index * 330, y: 655, width: 275, height: 400, fit: 'meet' }
    : { x: 55 + index * 340, y: 700, width: 310, height: 300, fit: 'slice' });
  if (count === 4) return dimensions.map((_, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    return portrait[index]
      ? { x: 65 + column * 495 + 145, y: 640 + row * 220, width: 205, height: 225, fit: 'meet' }
      : { x: 65 + column * 495, y: 655 + row * 220, width: 445, height: 205, fit: 'slice' };
  });
  return dimensions.map((_, index) => {
    const column = count === 5 && index >= 3 ? index - 3 : index % 3;
    const row = count === 5 && index >= 3 ? 1 : Math.floor(index / 3);
    const cellX = count === 5 && row === 1 ? 225 + column * 330 : 55 + column * 340;
    const cellWidth = count === 5 && row === 1 ? 300 : 310;
    const y = 665 + row * 200;
    return portrait[index]
      ? { x: cellX + (cellWidth - 135) / 2, y, width: 135, height: 180, fit: 'meet' }
      : { x: cellX, y: y + 5, width: cellWidth, height: 170, fit: 'slice' };
  });
};

const framedPhoto = (photo, slot) => `<svg x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" viewBox="0 0 ${slot.width} ${slot.height}" preserveAspectRatio="none">
  <rect width="${slot.width}" height="${slot.height}" fill="#f4f0e8"/>
  <image href="${escapeXml(photo)}" width="${slot.width}" height="${slot.height}" preserveAspectRatio="xMidYMid ${slot.fit}"/>
</svg>`;

const scrapbookPhotos = (photos, slots) => photos.map((photo, index) => {
  const slot = slots[index];
  const x = slot.x + 10;
  const y = slot.y + 10;
  const frame = { ...slot, x, y, width: slot.width - 20, height: slot.height - 40 };
  return `<g transform="rotate(${slot.rotation || 0} ${slot.x + slot.width / 2} ${slot.y + slot.height / 2})">
    <rect x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" fill="#fff" stroke="#ded4c6" stroke-width="2" filter="url(#photo-shadow)"/>
    ${framedPhoto(photo, frame)}
  </g>`;
}).join('');

const gridPhotos = (photos, slots) => photos.map((photo, index) => {
  const slot = slots[index];
  return `<g>
    <rect x="${slot.x - 8}" y="${slot.y - 8}" width="${slot.width + 16}" height="${slot.height + 16}" fill="#fff" stroke="#d3bc8b" stroke-width="2" filter="url(#photo-shadow)"/>
    ${framedPhoto(photo, slot)}
  </g>`;
}).join('');

const pineSprig = (x, y, scale, rotation, color) => {
  const needles = Array.from({ length: 15 }, (_, index) => {
    const stemX = 8 + index * 13;
    const stemY = index * 1.5;
    const length = 21 + (index % 4) * 4;
    const shade = index % 3 === 0 ? '#58794a' : index % 2 ? color : '#173d2a';
    return `<path d="M${stemX} ${stemY} C${stemX - 8} ${stemY - 8} ${stemX - 15} ${stemY - length * 0.65} ${stemX - 24} ${stemY - length} M${stemX - 2} ${stemY + 1} C${stemX - 13} ${stemY - 1} ${stemX - 23} ${stemY - length * 0.34} ${stemX - 34} ${stemY - length * 0.72} M${stemX} ${stemY} C${stemX + 7} ${stemY + 9} ${stemX + 14} ${stemY + length * 0.62} ${stemX + 22} ${stemY + length} M${stemX + 2} ${stemY} C${stemX + 13} ${stemY + 2} ${stemX + 24} ${stemY + length * 0.34} ${stemX + 34} ${stemY + length * 0.68}" fill="none" stroke="${shade}" stroke-width="3.4" stroke-linecap="round" opacity="0.96"/>`;
  }).join('');
  return `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})">
    <path d="M0 0 C55 -5 121 11 190 22" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/>
    ${needles}
  </g>`;
};

const christmasCanopy = () => `<g>
  <path d="M0 0h1080v104c-108 27-177 1-280 20-127 24-210 2-315 14-143 17-273-11-485 17z" fill="url(#canopy-green)"/>
  ${pineSprig(-48, 63, 1.22, -24, '#315c36')}
  ${pineSprig(128, 8, 1.28, 13, '#20492d')}
  ${pineSprig(336, 42, 1.22, -14, '#38663b')}
  ${pineSprig(546, 4, 1.38, 18, '#244e30')}
  ${pineSprig(764, 50, 1.2, -17, '#3b6b3f')}
  ${pineSprig(916, 0, 1.2, 15, '#244e30')}
  <g fill="#a81f2a">
    <circle cx="78" cy="76" r="10"/><circle cx="96" cy="87" r="8"/><circle cx="113" cy="72" r="7"/>
    <circle cx="348" cy="94" r="9"/><circle cx="365" cy="83" r="7"/><circle cx="379" cy="98" r="8"/>
    <circle cx="700" cy="81" r="10"/><circle cx="717" cy="93" r="7"/><circle cx="735" cy="80" r="8"/>
    <circle cx="922" cy="95" r="9"/><circle cx="940" cy="83" r="8"/><circle cx="956" cy="98" r="7"/>
  </g>
  <g fill="#765039" stroke="#4c3424" stroke-width="2">
    <path d="M250 84c-18 7-20 29-3 39 17-8 19-31 3-39z"/><path d="M541 70c-16 8-18 28-2 37 15-8 17-29 2-37z"/><path d="M858 78c-17 8-19 30-2 39 16-9 18-31 2-39z"/>
  </g>
  <rect width="1080" height="250" fill="url(#canopy-fade)"/>
  ${christmasBauble(165, 122, 20, 'ornament-red')}
  ${christmasBauble(474, 132, 17, 'ornament-silver')}
  ${christmasBauble(798, 119, 21, 'ornament-gold')}
  ${christmasBauble(980, 132, 16, 'ornament-red')}
</g>`;

const christmasBauble = (x, y, radius, gradient) => `<g>
  <path d="M${x} 0v${y - radius}" stroke="#c8a35f" stroke-width="2"/>
  <rect x="${x - radius * 0.24}" y="${y - radius - 4}" width="${radius * 0.48}" height="8" rx="2" fill="#c8a35f"/>
  <circle cx="${x}" cy="${y}" r="${radius}" fill="url(#${gradient})" stroke="#8c7041" stroke-width="1"/>
  <ellipse cx="${x - radius * 0.28}" cy="${y - radius * 0.34}" rx="${radius * 0.2}" ry="${radius * 0.31}" fill="#fff" opacity="0.48"/>
</g>`;

const messageLines = (message, startY, lineHeight, color) => wrapMessage(message)
  .map((line, index) => `<text x="540" y="${startY + index * lineHeight}" text-anchor="middle" fill="${color}" font-family="Arial, sans-serif" font-size="24">${escapeXml(line)}</text>`)
  .join('');

export const createChristmasMemoryPosterSvg = ({
  recipientName,
  senderName,
  message,
  year = new Date().getFullYear(),
  photos,
  photoDimensions = [],
  template,
  backgroundImageDataUrl = '',
  logoDataUrl = ''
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
  if (backgroundImageDataUrl && !/^data:image\/png;base64,/i.test(backgroundImageDataUrl)) {
    throw new RangeError('The Christmas poster background must be a PNG data URL.');
  }
  if (logoDataUrl && !/^data:image\/png;base64,/i.test(logoDataUrl)) {
    throw new RangeError('The Onchari Group logo must be a PNG data URL.');
  }
  if (!['scrapbook', 'evergreen'].includes(template)) throw new RangeError('Poster template is invalid.');

  const safeRecipient = escapeXml(recipient);
  const safeSender = escapeXml(sender);
  const safeSenderUpper = escapeXml(sender.toUpperCase());
  const fitRecipient = recipient.length > 36 ? ' textLength="900" lengthAdjust="spacingAndGlyphs"' : '';
  const fitSender = sender.length > 32 ? ' textLength="900" lengthAdjust="spacingAndGlyphs"' : '';
  const resolvedDimensions = photoDimensions.length
    ? photoDimensions
    : photos.map(() => ({ width: 4, height: 3 }));
  const slots = photoSlots(resolvedDimensions);
  const photoMarkup = template === 'scrapbook' ? scrapbookPhotos(photos, slots) : gridPhotos(photos, slots);
  const logoMarkup = logoDataUrl
    ? `<circle cx="540" cy="395" r="42" fill="#fffefa" fill-opacity="0.92" stroke="#c5a15f" stroke-width="2"/>
      <image href="${escapeXml(logoDataUrl)}" x="508" y="363" width="64" height="64" preserveAspectRatio="xMidYMid meet"/>`
    : '';
  const copyMarkup = `<text x="540" y="515" text-anchor="middle" fill="#173d2d" font-family="Georgia, 'Times New Roman', serif" font-size="28" letter-spacing="7">MERRY</text>
    <text x="540" y="585" text-anchor="middle" fill="#a82127" font-family="Georgia, 'Times New Roman', serif" font-size="76" font-style="italic">Christmas</text>
    <text x="540" y="630" text-anchor="middle" fill="#3c372c" font-family="Georgia, 'Times New Roman', serif" font-size="25"${fitRecipient}>For ${safeRecipient}</text>
    ${messageLines(greeting, 1090, 30, '#3c372c')}
    <text x="540" y="1265" text-anchor="middle" fill="#a82127" font-family="Arial, sans-serif" font-size="19" font-weight="700" letter-spacing="3"${fitSender}>A WISH FROM ${safeSenderUpper} · ${year}</text>`;

  const background = backgroundImageDataUrl
    ? `<image href="${escapeXml(backgroundImageDataUrl)}" x="0" y="0" width="1080" height="1350" preserveAspectRatio="xMidYMin slice"/>`
    : `<rect width="1080" height="1350" fill="#f6f1e8"/>${christmasCanopy()}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="2700" viewBox="0 0 1080 1350">
  <defs>
    <radialGradient id="ornament-red" cx="30%" cy="24%" r="80%"><stop offset="0" stop-color="#f8c3a3"/><stop offset="0.34" stop-color="#c84a35"/><stop offset="1" stop-color="#671324"/></radialGradient>
    <radialGradient id="ornament-gold" cx="30%" cy="24%" r="80%"><stop offset="0" stop-color="#fff0bd"/><stop offset="0.35" stop-color="#d5ad5f"/><stop offset="1" stop-color="#86602d"/></radialGradient>
    <radialGradient id="ornament-silver" cx="30%" cy="24%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset="0.42" stop-color="#d5d0c4"/><stop offset="1" stop-color="#7e8379"/></radialGradient>
    <linearGradient id="canopy-green" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0e3424"/><stop offset="0.48" stop-color="#245333"/><stop offset="1" stop-color="#102f22"/></linearGradient>
    <linearGradient id="canopy-fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f6f1e8" stop-opacity="0"/><stop offset="0.43" stop-color="#f6f1e8" stop-opacity="0.1"/><stop offset="0.8" stop-color="#f6f1e8" stop-opacity="0.93"/><stop offset="1" stop-color="#f6f1e8"/></linearGradient>
    <filter id="photo-shadow" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#302018" flood-opacity="0.22"/></filter>
    <filter id="photo-soft-fill" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="24"/></filter>
  </defs>
  ${background}
  ${logoMarkup}
  <text x="540" y="465" text-anchor="middle" fill="#173d2d" font-family="Arial, sans-serif" font-size="18" font-weight="700" letter-spacing="5">ONCHARI GROUP · CHRISTMAS ${year}</text>
  ${photoMarkup}
  ${copyMarkup}
</svg>`;
};

export const createChristmasPosterSvg = (
  recipientName,
  year = new Date().getFullYear(),
  logoDataUrl = 'assets/logo/logo-sil-160.png'
) => {
  const name = normalizeChristmasRecipient(recipientName);
  if (!name) throw new RangeError('Recipient name must be between 1 and 80 characters.');
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new RangeError('Poster year is invalid.');

  const nameFontSize = name.length > 28 ? 44 : name.length > 18 ? 56 : 72;
  const fitName = name.length > 14
    ? ` textLength="860" lengthAdjust="spacingAndGlyphs"`
    : '';
  const safeName = escapeXml(name);
  const safeLogoDataUrl = escapeXml(logoDataUrl);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="2700" viewBox="0 0 1080 1350">
  <rect width="1080" height="1350" fill="#213e36"/>
  <rect x="59" y="61" width="968" height="1234" rx="3" fill="#122d27"/>
  <rect x="47" y="49" width="968" height="1234" rx="3" fill="#f3eddf"/>
  <rect x="64" y="66" width="934" height="1200" fill="none" stroke="#b99b62" stroke-width="2"/>
  <rect x="74" y="76" width="914" height="1180" fill="none" stroke="#d7cbb2" stroke-width="1"/>
  <text x="540" y="157" text-anchor="middle" fill="#355342" font-family="Arial, sans-serif" font-size="24" font-weight="700" letter-spacing="6">ONCHARI GROUP</text>
  <path d="M462 204h156" stroke="#b99b62" stroke-width="3"/>
  <text x="540" y="294" text-anchor="middle" fill="#9d4038" font-family="Arial, sans-serif" font-size="21" font-weight="700" letter-spacing="5">A CHRISTMAS GREETING</text>
  <text x="540" y="452" text-anchor="middle" fill="#294637" font-family="Georgia, 'Times New Roman', serif" font-size="82" font-style="italic">Merry Christmas,</text>
  <text x="540" y="580" text-anchor="middle" fill="#963d36" font-family="Georgia, 'Times New Roman', serif" font-size="${nameFontSize}" font-weight="700"${fitName}>${safeName}</text>
  <path d="M423 640h234" stroke="#c7b99d" stroke-width="2"/>
  <circle cx="540" cy="640" r="5" fill="#b99b62"/>
  <text x="540" y="742" text-anchor="middle" fill="#39433b" font-family="Arial, sans-serif" font-size="30">Wishing you a lovely day,</text>
  <text x="540" y="790" text-anchor="middle" fill="#39433b" font-family="Arial, sans-serif" font-size="30">full of good company and warm moments.</text>
  <circle cx="540" cy="963" r="78" fill="#e8ddc8" stroke="#b99b62" stroke-width="2"/>
  <circle cx="540" cy="963" r="68" fill="#faf6ec" stroke="#d7cbb2" stroke-width="1"/>
  <image href="${safeLogoDataUrl}" x="465" y="888" width="150" height="150" preserveAspectRatio="xMidYMid meet"/>
  <text x="540" y="1122" text-anchor="middle" fill="#9d4038" font-family="Arial, sans-serif" font-size="19" font-weight="700" letter-spacing="4">WARM WISHES</text>
  <text x="540" y="1170" text-anchor="middle" fill="#355342" font-family="Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="4">CHRISTMAS ${year}</text>
</svg>`;
};
