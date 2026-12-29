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

export const isNewYearGreetingActive = (date = new Date()) => {
  const today = dateInNairobi(date);
  return today >= '2026-12-29' && today <= '2027-01-02';
};

export const isNewYearGeneratorButtonActive = (date = new Date()) => {
  const today = dateInNairobi(date);
  return today >= '2026-12-29' && today <= '2027-01-03';
};

export const getNewYearGreetingContent = (isSignedIn) => ({
  title: isSignedIn ? 'Your New Year gift is ready' : 'Make a New Year surprise for someone',
  message: isSignedIn
    ? 'Make a personalized New Year poster and send someone a little joy.'
    : 'Create a personalized New Year poster and share it as a surprise.',
  hint: isSignedIn ? 'Tap here to create your gift' : 'Tap to create your New Year poster',
  actionLabel: isSignedIn ? 'Create your New Year gift' : 'Sign in and create a New Year poster'
});
