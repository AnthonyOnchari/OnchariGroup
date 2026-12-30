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
    const isValidGiftId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(giftId);
    const queryKeys = [...url.searchParams.keys()];
    const isGiftDownload = isValidGiftId
      && url.searchParams.get('download') === '1'
      && queryKeys.length === 2;
    const isGiftReport = isValidGiftId
      && url.searchParams.get('report') === '1'
      && queryKeys.length === 2;
    return isGiftDownload || isGiftReport ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
};

export const getNewYearGreetingYear = (date = new Date()) => {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new RangeError('A valid date is required for the New Year poster.');
  }
  return date.getUTCFullYear() + (date.getUTCMonth() === 11 ? 1 : 0);
};
