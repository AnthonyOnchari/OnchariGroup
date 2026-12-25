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

export const isChristmasGreetingActive = (date = new Date()) => {
  const today = dateInNairobi(date);
  return today >= '2026-12-24' && today <= '2026-12-25';
};

export const getChristmasGreetingContent = (isSignedIn) => ({
  title: isSignedIn ? 'Your Christmas gift is ready' : 'Make a Christmas surprise for someone',
  message: isSignedIn
    ? 'Make a personalized Christmas poster and send someone a little joy.'
    : 'Create a personalized Christmas poster and share it as a surprise.',
  hint: isSignedIn ? 'Tap here to create your gift' : 'Tap to create your Christmas poster',
  actionLabel: isSignedIn ? 'Create your Christmas gift' : 'Sign in and create a Christmas poster'
});
