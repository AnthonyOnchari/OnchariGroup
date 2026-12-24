import christmasLogoDataUrl from './assets/logo/logo-sil-160.png?inline';
import { createChristmasPosterSvg, normalizeChristmasRecipient } from './lib/christmas-poster.js';
import { supabase, supabaseConfigured } from './supabase-client.js';

const signInPanel = document.getElementById('christmas-signin-panel');
const signInStatus = document.getElementById('christmas-signin-status');
const signInButton = document.getElementById('christmas-sign-in');
const createForm = document.getElementById('christmas-create-form');
const recipientInput = document.getElementById('christmas-recipient-name');
const createButton = document.getElementById('christmas-create-button');
const createStatus = document.getElementById('christmas-create-status');
const giftState = document.getElementById('christmas-gift-state');
const giftStatus = document.getElementById('christmas-gift-status');
const posterResult = document.getElementById('christmas-poster-result');
const posterImage = document.getElementById('christmas-poster-image');
const downloadButton = document.getElementById('christmas-download-button');
const whatsappLink = document.getElementById('christmas-whatsapp-link');
const createAnotherButton = document.getElementById('christmas-create-another');
const params = new URLSearchParams(window.location.search);
const giftId = params.get('gift');

let currentUser = null;
let authSessionObserved = false;
let currentGift = null;
let posterUrl = '';

const setStatus = (element, message, isError = false) => {
  element.textContent = message;
  element.classList.toggle('is-error', isError);
};

const showSignIn = (message = '') => {
  if (currentUser) {
    showCreateForm();
    return;
  }
  signInPanel.hidden = false;
  createForm.hidden = true;
  posterResult.hidden = true;
  setStatus(signInStatus, message);
};

const showCreateForm = () => {
  signInPanel.hidden = true;
  posterResult.hidden = true;
  giftState.hidden = true;
  createForm.hidden = false;
  recipientInput.focus();
};

const showGiftStatus = (message, isError = false) => {
  giftState.hidden = false;
  setStatus(giftStatus, message, isError);
};

const renderGift = (gift) => {
  currentGift = gift;
  const year = new Date(gift.created_at).getFullYear();
  const svg = createChristmasPosterSvg(gift.recipient_name, year, christmasLogoDataUrl);
  if (posterUrl) URL.revokeObjectURL(posterUrl);
  posterUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  posterImage.src = posterUrl;
  posterImage.alt = `Merry Christmas ${gift.recipient_name} poster`;

  const shareUrl = new URL('christmas.html', window.location.href);
  shareUrl.searchParams.set('gift', gift.share_id);
  whatsappLink.href = `https://wa.me/?text=${encodeURIComponent(`I made a Christmas surprise just for you! Tap to reveal it: ${shareUrl.href}`)}`;

  createForm.hidden = true;
  signInPanel.hidden = true;
  giftState.hidden = true;
  posterResult.hidden = false;
  posterResult.classList.remove('is-revealing');
  requestAnimationFrame(() => posterResult.classList.add('is-revealing'));
  window.scrollTo({ top: posterResult.offsetTop - 30, behavior: 'smooth' });
};

const loadSharedGift = async () => {
  if (!supabaseConfigured) {
    showGiftStatus('This surprise could not be opened right now. Please try again later.', true);
    return;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(giftId || '')) {
    showGiftStatus('This Christmas surprise link is not valid.', true);
    return;
  }
  showGiftStatus('Unwrapping your surprise…');
  const { data, error } = await supabase.rpc('get_christmas_gift', { p_share_id: giftId });
  if (error) {
    showGiftStatus(`We could not load this surprise: ${error.message}`, true);
    return;
  }
  const gift = data?.[0];
  if (!gift) {
    showGiftStatus('This Christmas surprise could not be found. Check that the link is complete.', true);
    return;
  }
  renderGift({ ...gift, share_id: giftId });
};

const startGoogleSignIn = async () => {
  if (!supabaseConfigured) {
    setStatus(signInStatus, 'Account sign-in is not connected yet. Please try again later.', true);
    return;
  }
  signInButton.disabled = true;
  setStatus(signInStatus, 'Opening Google…');
  sessionStorage.setItem('og-signin-pending', '1');
  sessionStorage.setItem('og-after-signin', 'christmas.html?create=1');
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: new URL('index.html', window.location.origin).href }
    });
    if (error) {
      sessionStorage.removeItem('og-signin-pending');
      sessionStorage.removeItem('og-after-signin');
      setStatus(signInStatus, error.message, true);
      signInButton.disabled = false;
    }
  } catch (error) {
    sessionStorage.removeItem('og-signin-pending');
    sessionStorage.removeItem('og-after-signin');
    setStatus(signInStatus, error instanceof Error ? error.message : 'Unable to start Google sign-in. Please try again.', true);
    signInButton.disabled = false;
  }
};

signInButton.addEventListener('click', startGoogleSignIn);

createForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const recipientName = normalizeChristmasRecipient(recipientInput.value);
  if (!recipientName) {
    setStatus(createStatus, 'Enter a name between 1 and 80 characters.', true);
    recipientInput.focus();
    return;
  }
  if (!currentUser || !supabaseConfigured) {
    showSignIn();
    return;
  }

  createButton.disabled = true;
  setStatus(createStatus, 'Making your poster…');
  let result;
  try {
    result = await supabase
      .from('christmas_gifts')
      .insert({ owner_id: currentUser.id, recipient_name: recipientName })
      .select('share_id, recipient_name, created_at')
      .single();
  } catch (error) {
    setStatus(createStatus, `Could not save your poster: ${error instanceof Error ? error.message : 'Please try again.'}`, true);
    createButton.disabled = false;
    return;
  }
  createButton.disabled = false;
  const { data, error } = result;
  if (error) {
    setStatus(createStatus, `Could not save your poster: ${error.message}. Check that the Christmas poster Supabase migration has been applied.`, true);
    return;
  }
  window.history.replaceState(null, '', `christmas.html?gift=${encodeURIComponent(data.share_id)}`);
  renderGift(data);
});

downloadButton.addEventListener('click', () => {
  if (!currentGift || !posterUrl) return;
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const context = canvas.getContext('2d');
    if (!context) {
      showGiftStatus('Your browser could not prepare the poster download.', true);
      return;
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        showGiftStatus('Your browser could not prepare the poster download.', true);
        return;
      }
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = `christmas-surprise-${currentGift.recipient_name.trim().replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'gift'}.png`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    }, 'image/png');
  };
  image.onerror = () => showGiftStatus('Your browser could not prepare the poster download.', true);
  image.src = posterUrl;
});

createAnotherButton.addEventListener('click', () => {
  if (currentUser) {
    recipientInput.value = '';
    setStatus(createStatus, '');
    showCreateForm();
    return;
  }
  showSignIn();
});

const initialize = async () => {
  if (giftId) {
    document.title = 'Your Christmas Surprise | Onchari Group';
    document.getElementById('christmas-page-title').textContent = 'Someone sent you a Christmas surprise.';
    document.getElementById('christmas-page-description').textContent = 'Your personalized poster is waiting below. Download it or create a Christmas surprise for someone else.';
  }
  if (!supabaseConfigured) {
    if (giftId) {
      showGiftStatus('This surprise could not be opened right now. Please try again later.', true);
    } else {
      showSignIn('Account sign-in is not connected yet. Please try again later.');
      signInButton.disabled = true;
    }
    return;
  }
  supabase.auth.onAuthStateChange((_event, session) => {
    authSessionObserved = true;
    currentUser = session?.user || null;
    if (currentUser && !giftId) showCreateForm();
  });
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    if (giftId) showGiftStatus(`Could not check your sign-in status: ${error.message}`, true);
    else showSignIn(`Could not check your sign-in status: ${error.message}`);
    return;
  }
  if (!authSessionObserved) currentUser = data.session?.user || null;
  if (giftId) {
    await loadSharedGift();
    return;
  }
  if (currentUser) {
    showCreateForm();
  } else {
    showSignIn();
  }
};

initialize().catch((error) => {
  showGiftStatus(error instanceof Error ? error.message : 'Unable to open the Christmas poster page. Please reload and try again.', true);
});
