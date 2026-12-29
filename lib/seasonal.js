const dateInNairobi = (date) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const localDate = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${localDate.year}-${localDate.month}-${localDate.day}`;
};

export const isChristmasHatActive = (date = new Date()) => {
  const today = dateInNairobi(date);
  return today >= '2026-12-24' && today <= '2026-12-28';
};

export const isNewYearGeneratorButtonActive = (date = new Date()) => {
  const today = dateInNairobi(date);
  return today >= '2026-12-29' && today <= '2027-01-03';
};
