import { posterFontCss } from './new-year-fonts.js';

const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// cutout / backCutout: PNG data URLs with the photo background removed.
export const createSignaturePosterSvg = ({ background, cutout, backCutout, insetPhotos = [], recipientName, senderName, messageLines = [], year }) => {
  const sans = 'font-family="Poppins, Arial, sans-serif" text-anchor="middle"';
  const script = `font-family="'Great Vibes', cursive" text-anchor="middle"`;
  const nameSize = recipientName.length > 14 ? 110 : recipientName.length > 9 ? 150 : 210;
  const insetMarkup = insetPhotos.length === 1
    ? `<g transform="rotate(-5 200 660)" filter="url(#lift)"><rect x="34" y="552" width="342" height="232" rx="10" fill="#ffffff" stroke="#e2b75f" stroke-width="3"/><image href="${esc(insetPhotos[0])}" x="43" y="561" width="324" height="214" preserveAspectRatio="xMidYMid meet"/></g>`
    : insetPhotos.map((photo, index) => {
      const width = 238;
      const gap = 18;
      const x = (1080 - insetPhotos.length * width - (insetPhotos.length - 1) * gap) / 2 + index * (width + gap);
      return `<g filter="url(#lift)"><rect x="${x}" y="812" width="${width}" height="166" rx="10" fill="#ffffff" stroke="#e2b75f" stroke-width="3"/><image href="${esc(photo)}" x="${x + 8}" y="820" width="222" height="150" preserveAspectRatio="xMidYMid meet"/></g>`;
    }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="2700" viewBox="0 0 1080 1350">
<defs><style>${posterFontCss}</style>
  <linearGradient id="base" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0f3325" stop-opacity="0"/><stop offset=".4" stop-color="#0f3325" stop-opacity=".96"/><stop offset=".6" stop-color="#0f3325"/><stop offset="1" stop-color="#071c14"/></linearGradient>
  <filter id="lift" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="18" flood-color="#071c14" flood-opacity=".5"/></filter>
</defs>
<image href="${esc(background)}" width="1080" height="1350" preserveAspectRatio="xMidYMid slice"/>
${backCutout ? `<image href="${esc(backCutout)}" x="520" y="255" width="560" height="760" preserveAspectRatio="xMidYMin meet" filter="url(#lift)"/>` : ''}
<image href="${esc(cutout)}" x="140" y="250" width="640" height="930" preserveAspectRatio="xMidYMin meet" filter="url(#lift)"/>
<rect y="650" width="1080" height="700" fill="url(#base)"/>
${insetMarkup}
<text x="540" y="1050" ${script} fill="#ffffff" font-size="${nameSize}">${esc(recipientName)}</text>
<text x="540" y="1132" ${sans} fill="#f6d488" font-size="50" font-weight="700">Happy New Year ${esc(year)}</text>
${messageLines.slice(0, 2).map((line, i) => `<text x="540" y="${1180 + i * 31}" ${sans} fill="#eef5f0" font-size="22">${esc(line)}</text>`).join('')}
<text x="540" y="1270" ${sans} fill="#f6d488" font-size="20" font-weight="600">With love, ${esc(senderName)}</text>
<text x="540" y="1322" ${sans} fill="#b9ccc1" font-size="15">Onchari Group presents</text>
</svg>`;
};
