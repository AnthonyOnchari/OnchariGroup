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
