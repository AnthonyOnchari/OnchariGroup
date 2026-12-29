import christmasLogoDataUrl from './assets/logo/logo-sil-160.png?inline';
import christmasMemoryBackgroundUrl from './assets/christmas-memory-background.png?url';
import {
  chooseChristmasTemplate,
  getNewYearGreetingYear,
  normalizeChristmasMessage,
  normalizeChristmasRecipient
} from './lib/christmas-poster.js';
import { createNewYearPosterSvg } from './lib/new-year-poster.js';
import { createNewYearMemoryPosterSvg, preloadNewYearCutout } from './lib/new-year-cutout.js';
import { sanitizeRasterImage } from './lib/image-upload.js';
import { supabase, supabaseConfigured } from './supabase-client.js';

const signInPanel = document.getElementById('christmas-signin-panel');
const signInStatus = document.getElementById('christmas-signin-status');
const signInButton = document.getElementById('christmas-sign-in');
const createForm = document.getElementById('christmas-create-form');
const recipientInput = document.getElementById('christmas-recipient-name');
const senderInput = document.getElementById('christmas-sender-name');
const messageInput = document.getElementById('christmas-message');
const photoInput = document.getElementById('christmas-photos');
const photoPreviews = document.getElementById('christmas-photo-previews');
const photoSelectionStatus = document.getElementById('christmas-photo-status');
const createButton = document.getElementById('christmas-create-button');
const createStatus = document.getElementById('christmas-create-status');
const giftState = document.getElementById('christmas-gift-state');
const giftStatus = document.getElementById('christmas-gift-status');
const posterResult = document.getElementById('christmas-poster-result');
const posterImage = document.getElementById('christmas-poster-image');
const posterHeading = document.getElementById('christmas-poster-heading');
const posterInstructions = document.getElementById('christmas-poster-instructions');
const downloadButton = document.getElementById('christmas-download-button');
const downloadStatus = document.getElementById('christmas-download-status');
const whatsappLink = document.getElementById('christmas-whatsapp-link');
const createAnotherButton = document.getElementById('christmas-create-another');
const params = new URLSearchParams(window.location.search);
const giftId = params.get('gift');
const createIntent = params.get('create') === '1';
const christmasIntro = document.getElementById('christmas-page-intro');
const christmasIntroSeenKey = 'og-new-year-intro-seen-2027';
const memoryBucket = 'christmas-memories';
const maxPhotoCount = 3;
const maxOriginalPhotoSize = 15 * 1024 * 1024;
const maxStoredPhotoSize = 3 * 1024 * 1024;
const maxCombinedPhotoSize = 10 * 1024 * 1024;
const memoryPhotoPathPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[1-6]\.jpg$/i;
let currentUser = null;
let authSessionObserved = false;
let currentGift = null;
let posterUrl = '';
let downloadReturnPending = params.get('download') === '1';
let previewUrls = [];
let newYearBackgroundDataUrlPromise;

const setStatus = (element, message, isError = false) => {
  element.textContent = message;
  element.classList.toggle('is-error', isError);
};

const hasSeenChristmasIntro = () => {
  try { return localStorage.getItem(christmasIntroSeenKey) === '1'; } catch { return false; }
};

const markChristmasIntroSeen = () => {
  try { localStorage.setItem(christmasIntroSeenKey, '1'); } catch { /* The current page can still hide it. */ }
};

const showChristmasIntroOnce = () => {
  if (giftId || createIntent || currentUser || hasSeenChristmasIntro()) return;
  christmasIntro.hidden = false;
  markChristmasIntroSeen();
};

const readBlobAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error || new Error('Could not read the selected photo.'));
  reader.readAsDataURL(blob);
});

const loadNewYearBackground = () => {
  if (!newYearBackgroundDataUrlPromise) {
    newYearBackgroundDataUrlPromise = fetch(christmasMemoryBackgroundUrl)
      .then((response) => {
        if (!response.ok) throw new Error('The New Year poster background could not be loaded.');
        return response.blob();
      })
      .then(readBlobAsDataUrl);
  }
  return newYearBackgroundDataUrlPromise;
};

const removeUploadedPhotos = async (paths) => {
  if (!paths.length) return null;
  const { error } = await supabase.storage.from(memoryBucket).remove(paths);
  return error;
};

photoInput.addEventListener('change', () => {
  previewUrls.forEach((url) => URL.revokeObjectURL(url));
  previewUrls = [];
  photoPreviews.replaceChildren();
  const files = Array.from(photoInput.files || []);
  if (files.length > maxPhotoCount) {
    photoInput.value = '';
    setStatus(photoSelectionStatus, '');
    setStatus(createStatus, 'Choose up to three photos.', true);
    return;
  }
  const invalidFile = files.find((file) => file.size < 1 || file.size > maxOriginalPhotoSize);
  if (invalidFile) {
    photoInput.value = '';
    setStatus(photoSelectionStatus, '');
    setStatus(createStatus, 'Choose a supported photo up to 15 MB.', true);
    return;
  }
  setStatus(createStatus, '');
  setStatus(photoSelectionStatus, files.length ? `${files.length} of ${maxPhotoCount} selected.` : '');
  files.forEach((file, index) => {
    const url = URL.createObjectURL(file);
    previewUrls.push(url);
    const image = document.createElement('img');
    image.src = url;
    image.alt = `Family memory preview ${index + 1}`;
    photoPreviews.append(image);
  });
});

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
  christmasIntro.hidden = true;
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

const renderGift = async (gift, onProgress = () => {}) => {
  christmasIntro.hidden = true;
  currentGift = gift;
  const year = getNewYearGreetingYear(new Date(gift.created_at));
  const message = gift.message === 'Wishing you a warm Christmas filled with beautiful family memories.'
    ? 'Wishing you a year filled with warmth, laughter and beautiful family memories.'
    : gift.message;
  onProgress('Unwrapping your surprise… Step 3 of 3: preparing your poster.');
  const backgroundImageDataUrl = await loadNewYearBackground();
  const svg = gift.photo_data_urls?.length
    ? await createNewYearMemoryPosterSvg({
      recipientName: gift.recipient_name,
      senderName: gift.sender_name,
      message,
      year,
      photos: gift.photo_data_urls,
      template: gift.template_id,
      logoDataUrl: christmasLogoDataUrl,
      backgroundImageDataUrl,
      onProgress: (progress) => {
        if (progress.stage === 'cutout') {
          onProgress(progress.complete
            ? `Unwrapping your surprise… Step 3 of 3: photo cutouts ${progress.current} of ${progress.total} ready.`
            : `Unwrapping your surprise… Step 3 of 3: preparing photo ${progress.current} of ${progress.total}.`);
        } else if (progress.stage === 'model-download') {
          const percent = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;
          const computeStep = progress.key.slice('compute:'.length);
          const operation = {
            decode: 'reading',
            inference: 'removing the background from',
            mask: 'finishing the cutout for'
          }[computeStep];
          const activity = progress.key.startsWith('compute:')
            ? `${operation || 'processing'} photo ${progress.photo} of ${progress.photoCount}`
            : `loading poster tools ${percent}%`;
          onProgress(`Unwrapping your surprise… Step 3 of 3: ${activity}.`);
        }
      }
    })
    : createNewYearPosterSvg(gift.recipient_name, year, christmasLogoDataUrl, backgroundImageDataUrl);
  if (posterUrl) URL.revokeObjectURL(posterUrl);
  posterUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  posterImage.src = posterUrl;
  await posterImage.decode();
  posterImage.alt = gift.sender_name
    ? `New Year memory poster from ${gift.sender_name} for ${gift.recipient_name}`
    : `Happy New Year ${gift.recipient_name} poster`;
  posterHeading.textContent = gift.sender_name
    ? `A New Year memory from ${gift.sender_name}`
    : 'A little joy, with their name on it.';
  downloadButton.textContent = currentUser ? 'Download poster' : 'Sign in to download';
  posterInstructions.textContent = currentUser
    ? 'Your family memory card is ready to save or share.'
    : 'Anyone with this link can see the poster. Sign in with Google to download; we’ll bring you right back here.';

  const shareUrl = new URL('christmas.html', window.location.href);
  shareUrl.searchParams.set('gift', gift.share_id);
  const shareText = gift.sender_name
    ? `A New Year memory from ${gift.sender_name} for ${gift.recipient_name}. Open it here: ${shareUrl.href}`
    : `I made a Happy New Year surprise just for you! Tap to reveal it: ${shareUrl.href}`;
  whatsappLink.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  createForm.hidden = true;
  signInPanel.hidden = true;
  giftState.hidden = true;
  posterResult.hidden = false;
  posterResult.classList.remove('is-revealing');
  requestAnimationFrame(() => posterResult.classList.add('is-revealing'));
  window.scrollTo({ top: posterResult.offsetTop - 30, behavior: 'smooth' });
  if (downloadReturnPending && currentUser) {
    downloadReturnPending = false;
    setStatus(downloadStatus, 'You’re back at the same poster. It’s ready to download.');
    const cleanUrl = new URL('christmas.html', window.location.href);
    cleanUrl.searchParams.set('gift', gift.share_id);
    window.history.replaceState(null, '', cleanUrl);
    requestAnimationFrame(() => downloadButton.focus());
  } else {
    setStatus(downloadStatus, '');
  }
};

const loadSharedGift = async () => {
  if (!supabaseConfigured) {
    showGiftStatus('This surprise could not be opened right now. Please try again later.', true);
    return;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(giftId || '')) {
    showGiftStatus('This New Year surprise link is not valid.', true);
    return;
  }
  showGiftStatus('Unwrapping your surprise… Step 1 of 3: finding your gift.');
  const { data, error } = await supabase.rpc('get_christmas_gift', { p_share_id: giftId });
  if (error) {
    showGiftStatus(`We could not load this surprise: ${error.message}`, true);
    return;
  }
  const gift = data?.[0];
  if (!gift) {
    showGiftStatus('This New Year surprise could not be found. Check that the link is complete.', true);
    return;
  }
  const photoPaths = gift.photo_paths || [];
  if (photoPaths.some((path) => !memoryPhotoPathPattern.test(path))) {
    throw new Error('This New Year card contains an invalid photo reference.');
  }
  let loadedPhotoCount = 0;
  const photoDataUrlsPromise = Promise.all(photoPaths.map(async (path) => {
    const { data: photo, error: photoError } = await supabase.storage.from(memoryBucket).download(path);
    if (photoError) throw new Error(`A family photo could not be loaded: ${photoError.message}`);
    if (!photo) throw new Error('A family photo could not be loaded.');
    const dataUrl = await readBlobAsDataUrl(photo);
    loadedPhotoCount += 1;
    showGiftStatus(`Unwrapping your surprise… Step 2 of 3: photos ${loadedPhotoCount} of ${photoPaths.length} loaded.`);
    return dataUrl;
  }));
  const backgroundPromise = loadNewYearBackground();
  if (photoPaths.length) {
    showGiftStatus(`Unwrapping your surprise… Step 2 of 3: loading 0 of ${photoPaths.length} photos and preparing image tools.`);
    await Promise.all([
      photoDataUrlsPromise,
      backgroundPromise,
      preloadNewYearCutout((progress) => {
        const percent = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;
        showGiftStatus(`Unwrapping your surprise… Step 2 of 3: photos ${loadedPhotoCount} of ${photoPaths.length} loaded; poster tools ${percent}% ready.`);
      })
    ]);
  } else {
    showGiftStatus('Unwrapping your surprise… Step 2 of 3: this gift has no photos to load.');
  }
  const photoDataUrls = await photoDataUrlsPromise;
  await renderGift({ ...gift, share_id: giftId, photo_data_urls: photoDataUrls }, showGiftStatus);
};

const startGoogleSignIn = async (
  afterSignIn = 'christmas.html?create=1',
  statusElement = signInStatus,
  triggerButton = signInButton
) => {
  if (!supabaseConfigured) {
    setStatus(statusElement, 'Account sign-in is not connected yet. Please try again later.', true);
    return;
  }
  triggerButton.disabled = true;
  setStatus(statusElement, 'Opening Google…');
  try {
    sessionStorage.setItem('og-signin-pending', '1');
    sessionStorage.setItem('og-after-signin', afterSignIn);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: new URL('index.html', window.location.origin).href }
    });
    if (error) {
      sessionStorage.removeItem('og-signin-pending');
      sessionStorage.removeItem('og-after-signin');
      setStatus(statusElement, error.message, true);
      triggerButton.disabled = false;
    }
  } catch (error) {
    sessionStorage.removeItem('og-signin-pending');
    sessionStorage.removeItem('og-after-signin');
    setStatus(statusElement, error instanceof Error ? error.message : 'Unable to start Google sign-in. Please try again.', true);
    triggerButton.disabled = false;
  }
};

signInButton.addEventListener('click', () => startGoogleSignIn());

createForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const recipientName = normalizeChristmasRecipient(recipientInput.value);
  const senderName = normalizeChristmasRecipient(senderInput.value);
  const message = normalizeChristmasMessage(messageInput.value);
  const files = Array.from(photoInput.files || []);
  if (!recipientName) {
    setStatus(createStatus, 'Enter a recipient name between 1 and 80 characters.', true);
    recipientInput.focus();
    return;
  }
  if (!senderName) {
    setStatus(createStatus, 'Enter your name between 1 and 80 characters.', true);
    senderInput.focus();
    return;
  }
  if (!message) {
    setStatus(createStatus, 'Enter a New Year message between 1 and 160 characters.', true);
    messageInput.focus();
    return;
  }
  if (files.length < 1 || files.length > maxPhotoCount) {
    setStatus(createStatus, 'Choose between one and three family photos.', true);
    photoInput.focus();
    return;
  }
  if (files.some((file) => file.size < 1 || file.size > maxOriginalPhotoSize)) {
    setStatus(createStatus, 'Choose supported photos up to 15 MB each.', true);
    photoInput.focus();
    return;
  }
  if (!currentUser || !supabaseConfigured) {
    showSignIn();
    return;
  }

  createButton.disabled = true;
  const uploadedPaths = [];
  let createdGift = null;
  let photoDataUrls = [];
  let shareId = '';
  let combinedPhotoSize = 0;
  try {
    shareId = crypto.randomUUID();
    const templateId = chooseChristmasTemplate();
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      setStatus(createStatus, `Preparing family photo ${index + 1} of ${files.length}…`);
      const compressed = await sanitizeRasterImage(file, {
        maxInputBytes: maxOriginalPhotoSize,
        maxOutputBytes: maxStoredPhotoSize,
        maxDimension: 1600,
        quality: 0.94
      });
      combinedPhotoSize += compressed.size;
      if (combinedPhotoSize > maxCombinedPhotoSize) {
        throw new Error('Together, the compressed photos are too large. Choose fewer or smaller photos.');
      }
      photoDataUrls.push(await readBlobAsDataUrl(compressed));
      const path = `${currentUser.id}/${shareId}/${index + 1}.jpg`;
      setStatus(createStatus, `Saving family photo ${index + 1} of ${files.length}…`);
      const { error: uploadError } = await supabase.storage.from(memoryBucket).upload(path, compressed, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: false
      });
      if (uploadError) throw new Error(uploadError.message);
      uploadedPaths.push(path);
    }

    setStatus(createStatus, 'Putting your memory card together…');
    const { data, error } = await supabase
      .from('christmas_gifts')
      .insert({
        share_id: shareId,
        owner_id: currentUser.id,
        recipient_name: recipientName,
        sender_name: senderName,
        message,
        template_id: templateId,
        photo_paths: uploadedPaths
      })
      .select('share_id, recipient_name, sender_name, message, template_id, photo_paths, created_at')
      .single();
    if (error) throw new Error(`${error.message}. Check that the memory-card setup has been applied.`);
    createdGift = { ...data, photo_data_urls: photoDataUrls };
  } catch (error) {
    let cleanupFailed = false;
    let cleanupError;
    try {
      cleanupError = await removeUploadedPhotos(uploadedPaths);
    } catch (removeError) {
      cleanupError = removeError;
    }
    if (cleanupError) {
      cleanupFailed = true;
      console.error('Could not remove uploaded family photos after memory-card creation failed.', cleanupError);
    }
    const message = error instanceof Error ? error.message : 'Please try again.';
    setStatus(
      createStatus,
      `Could not create your memory card: ${message}${cleanupFailed ? ' Some uploaded photos could not be removed; please contact support.' : ''}`,
      true
    );
  } finally {
    createButton.disabled = false;
  }
  if (createdGift) {
    window.history.replaceState(null, '', `christmas.html?gift=${encodeURIComponent(shareId)}`);
    try {
      await renderGift(createdGift);
    } catch (error) {
      showGiftStatus(
        `Your memory card was saved, but the poster could not be displayed: ${error instanceof Error ? error.message : 'Please reload to open it.'}`,
        true
      );
    }
  }
});

downloadButton.addEventListener('click', async () => {
  if (!currentGift || !posterUrl) return;
  if (!currentUser) {
    const returnPath = `christmas.html?gift=${encodeURIComponent(currentGift.share_id)}&download=1`;
    await startGoogleSignIn(returnPath, downloadStatus, downloadButton);
    return;
  }
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2160;
    canvas.height = 2700;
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
      anchor.download = `new-year-surprise-${currentGift.recipient_name.trim().replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'gift'}.png`;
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
    senderInput.value = currentUser.user_metadata?.full_name
      || currentUser.user_metadata?.name
      || '';
    photoInput.value = '';
    photoPreviews.replaceChildren();
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    previewUrls = [];
    setStatus(createStatus, '');
    showCreateForm();
    return;
  }
  showSignIn();
});

const initialize = async () => {
  christmasIntro.hidden = true;
  if (giftId) {
    document.title = 'Your New Year Surprise | Onchari Group';
    document.getElementById('christmas-page-title').textContent = 'Someone sent you a New Year surprise.';
    document.getElementById('christmas-page-description').textContent = 'A family New Year memory is waiting for you. Open the poster, then create one for your own memories too.';
  }
  if (!supabaseConfigured) {
    if (giftId) {
      showGiftStatus('This surprise could not be opened right now. Please try again later.', true);
    } else {
      showChristmasIntroOnce();
      showSignIn('Account sign-in is not connected yet. Please try again later.');
      signInButton.disabled = true;
    }
    return;
  }
  supabase.auth.onAuthStateChange((_event, session) => {
    authSessionObserved = true;
    currentUser = session?.user || null;
    if (currentUser && !giftId) {
      christmasIntro.hidden = true;
      markChristmasIntroSeen();
      senderInput.value = currentUser.user_metadata?.full_name
        || currentUser.user_metadata?.name
        || senderInput.value;
      showCreateForm();
    }
  });
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    if (giftId) showGiftStatus(`Could not check your sign-in status: ${error.message}`, true);
    else {
      showChristmasIntroOnce();
      showSignIn(`Could not check your sign-in status: ${error.message}`);
    }
    return;
  }
  if (!authSessionObserved) currentUser = data.session?.user || null;
  if (currentUser) {
    christmasIntro.hidden = true;
    markChristmasIntroSeen();
  } else {
    showChristmasIntroOnce();
  }
  if (currentUser && !senderInput.value) {
    senderInput.value = currentUser.user_metadata?.full_name
      || currentUser.user_metadata?.name
      || '';
  }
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
  showGiftStatus(error instanceof Error ? error.message : 'Unable to open the New Year poster page. Please reload and try again.', true);
});