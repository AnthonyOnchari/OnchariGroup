const escapeXml = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

export const normalizeChristmasRecipient = (value) => {
  const name = value.trim();
  return name.length >= 1 && name.length <= 80 ? name : null;
};

export const normalizeChristmasMessage = (value) => {
  const message = value.trim();
  return message.length >= 1 && message.length <= 160 ? message : null;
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

const collagePhotoSlots = [
  { x: 98, y: 180, width: 425, height: 300, rotation: -3 },
  { x: 535, y: 220, width: 420, height: 290, rotation: 3 },
  { x: 55, y: 490, width: 330, height: 250, rotation: -5 },
  { x: 370, y: 530, width: 320, height: 275, rotation: 2 },
  { x: 690, y: 500, width: 330, height: 255, rotation: -2 },
  { x: 280, y: 760, width: 420, height: 220, rotation: 1 }
];

const scrapbookPhotos = (photos) => photos.map((photo, index) => {
  const slot = collagePhotoSlots[index];
  const x = slot.x + 12;
  const y = slot.y + 12;
  const width = slot.width - 24;
  const height = slot.height - 42;
  return `<g transform="rotate(${slot.rotation} ${slot.x + slot.width / 2} ${slot.y + slot.height / 2})">
    <rect x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" fill="#fff" stroke="#ded4c6" stroke-width="2" filter="url(#photo-shadow)"/>
    <image href="${escapeXml(photo)}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/>
  </g>`;
}).join('');

const evergreenPhotoSlots = (photoCount) => {
  const columns = Math.min(3, photoCount);
  const rows = Math.ceil(photoCount / columns);
  const width = columns === 1 ? 650 : columns === 2 ? 440 : 290;
  const height = rows === 1 ? 410 : rows === 2 ? 235 : 180;
  const gap = columns === 1 ? 0 : 20;
  const totalWidth = columns * width + (columns - 1) * gap;
  const startX = (1080 - totalWidth) / 2;
  const startY = rows === 1 ? 470 : 430;
  return Array.from({ length: photoCount }, (_, index) => ({
    x: startX + (index % columns) * (width + gap),
    y: startY + Math.floor(index / columns) * (height + 20),
    width,
    height
  }));
};

const gridPhotos = (photos) => photos.map((photo, index) => {
  const slot = evergreenPhotoSlots(photos.length)[index];
  return `<g>
    <rect x="${slot.x - 8}" y="${slot.y - 8}" width="${slot.width + 16}" height="${slot.height + 16}" fill="#fff" stroke="#d3bc8b" stroke-width="2" filter="url(#photo-shadow)"/>
    <image href="${escapeXml(photo)}" x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" preserveAspectRatio="xMidYMid slice"/>
  </g>`;
}).join('');

const pineSprig = (x, y, scale, rotation, color) => {
  const needles = Array.from({ length: 10 }, (_, index) => {
    const stemX = 10 + index * 17;
    const stemY = index * 1.5;
    const length = 20 + (index % 3) * 3;
    return `<path d="M${stemX} ${stemY} Q${stemX - 10} ${stemY - length * 0.6} ${stemX - 22} ${stemY - length} M${stemX} ${stemY} Q${stemX + 8} ${stemY + length * 0.55} ${stemX + 20} ${stemY + length}" fill="none" stroke="${index % 2 ? color : '#426b3e'}" stroke-width="4" stroke-linecap="round"/>`;
  }).join('');
  return `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})">
    <path d="M0 0 C55 -5 121 11 190 22" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/>
    ${needles}
  </g>`;
};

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
  template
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
  if (!['scrapbook', 'evergreen'].includes(template)) throw new RangeError('Poster template is invalid.');

  const safeRecipient = escapeXml(recipient);
  const safeSender = escapeXml(sender);
  const safeSenderUpper = escapeXml(sender.toUpperCase());
  const fitRecipient = recipient.length > 36 ? ' textLength="900" lengthAdjust="spacingAndGlyphs"' : '';
  const fitSender = sender.length > 32 ? ' textLength="900" lengthAdjust="spacingAndGlyphs"' : '';
  const photoMarkup = template === 'scrapbook' ? scrapbookPhotos(photos) : gridPhotos(photos);
  const copyMarkup = template === 'scrapbook'
    ? `<text x="540" y="1065" text-anchor="middle" fill="#8f1717" font-family="Georgia, 'Times New Roman', serif" font-size="31" letter-spacing="5">MERRY</text>
      <text x="540" y="1143" text-anchor="middle" fill="#8f1717" font-family="Georgia, 'Times New Roman', serif" font-size="78" font-style="italic">Christmas</text>
      <text x="540" y="1190" text-anchor="middle" fill="#63433d" font-family="Arial, sans-serif" font-size="22"${fitRecipient}>To ${safeRecipient}</text>
      ${messageLines(greeting, 1220, 24, '#63433d')}
      <text x="540" y="1330" text-anchor="middle" fill="#8f1717" font-family="Arial, sans-serif" font-size="19" font-weight="700" letter-spacing="3"${fitSender}>WITH LOVE, ${safeSenderUpper} · ${year}</text>`
    : `<text x="540" y="302" text-anchor="middle" fill="#173d2d" font-family="Georgia, 'Times New Roman', serif" font-size="28" letter-spacing="7">MERRY</text>
      <text x="540" y="378" text-anchor="middle" fill="#a82127" font-family="Georgia, 'Times New Roman', serif" font-size="76" font-style="italic">Christmas</text>
      <text x="540" y="416" text-anchor="middle" fill="#3c372c" font-family="Georgia, 'Times New Roman', serif" font-size="25"${fitRecipient}>For ${safeRecipient}</text>
      ${messageLines(greeting, 1050, 30, '#3c372c')}
      <text x="540" y="1265" text-anchor="middle" fill="#a82127" font-family="Arial, sans-serif" font-size="19" font-weight="700" letter-spacing="3"${fitSender}>A WISH FROM ${safeSenderUpper} · ${year}</text>`;

  const background = template === 'scrapbook'
    ? `<rect width="1080" height="1350" fill="#fffefa"/>
      <path d="M0 0h1080v78c-176 34-293 3-426 3-144 0-263 38-382 24C157 95 72 105 0 94z" fill="#173923"/>
      ${pineSprig(4, 65, 1.02, 5, '#244c2f')}
      ${pineSprig(312, 59, 0.92, 1, '#244c2f')}
      ${pineSprig(668, 57, 0.98, 3, '#244c2f')}
      ${christmasBauble(155, 103, 17, 'ornament-red')}
      ${christmasBauble(505, 113, 19, 'ornament-gold')}
      ${christmasBauble(866, 101, 18, 'ornament-red')}
      <path d="M0 1270c45-36 81-38 117-16M1080 1280c-45-36-81-38-117-16" fill="none" stroke="#385a37" stroke-width="18" stroke-linecap="round"/>
      <circle cx="82" cy="1252" r="10" fill="#a82127"/><circle cx="102" cy="1265" r="8" fill="#b52d34"/>
      <circle cx="998" cy="1260" r="10" fill="#a82127"/><circle cx="978" cy="1272" r="8" fill="#b52d34"/>`
    : `<rect width="1080" height="1350" fill="#f6f1e8"/>
      <rect x="34" y="34" width="1012" height="1282" fill="none" stroke="#b89961" stroke-width="3"/>
      <path d="M0 0h1080v174c-141 40-251 16-363 1-142-20-254 31-370 15C209 173 101 179 0 204z" fill="#153b2a"/>
      ${pineSprig(8, 118, 1.12, 4, '#244c2f')}
      ${pineSprig(344, 110, 0.92, 1, '#244c2f')}
      ${pineSprig(693, 119, 1.05, 2, '#244c2f')}
      ${christmasBauble(140, 153, 20, 'ornament-red')}
      ${christmasBauble(420, 163, 18, 'ornament-gold')}
      ${christmasBauble(734, 151, 20, 'ornament-red')}
      ${christmasBauble(953, 170, 15, 'ornament-silver')}
      <g fill="none" stroke="#d8cfbe" stroke-width="3" opacity="0.28">
        <path d="M130 360v70m-30-35h60m-51-21 42 42m0-42-42 42"/>
        <path d="M930 390v62m-27-31h54m-46-19 38 38m0-38-38 38"/>
        <path d="M180 1040v54m-23-27h46m-39-16 32 32m0-32-32 32"/>
      </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
  <defs>
    <radialGradient id="ornament-red" cx="30%" cy="24%" r="80%"><stop offset="0" stop-color="#f8c3a3"/><stop offset="0.34" stop-color="#c84a35"/><stop offset="1" stop-color="#671324"/></radialGradient>
    <radialGradient id="ornament-gold" cx="30%" cy="24%" r="80%"><stop offset="0" stop-color="#fff0bd"/><stop offset="0.35" stop-color="#d5ad5f"/><stop offset="1" stop-color="#86602d"/></radialGradient>
    <radialGradient id="ornament-silver" cx="30%" cy="24%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset="0.42" stop-color="#d5d0c4"/><stop offset="1" stop-color="#7e8379"/></radialGradient>
    <filter id="photo-shadow" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#302018" flood-opacity="0.22"/></filter>
  </defs>
  ${background}
  <text x="540" y="${template === 'scrapbook' ? '145' : '250'}" text-anchor="middle" fill="${template === 'scrapbook' ? '#3d5537' : '#173d2d'}" font-family="Arial, sans-serif" font-size="18" font-weight="700" letter-spacing="5">ONCHARI GROUP · CHRISTMAS ${year}</text>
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

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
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
