import christmasLogoDataUrl from './assets/logo/logo-sil-160.png?inline';
import christmasMemoryBackgroundUrl from './assets/christmas-memory-background.png?url';
import {
  chooseChristmasTemplate,
  getNewYearGreetingYear,
  normalizeChristmasMessage,
  normalizeChristmasRecipient
} from './lib/christmas-poster.js';
import { createNewYearMemoryPosterSvg, createNewYearPosterSvg } from './lib/new-year-poster.js';
import { sanitizeRasterImage } from './lib/image-upload.js';
import { getPhotoCropRect, getPhotoOrientationDimensions } from './lib/photo-crop.js';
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
const photoCropDialog = document.getElementById('christmas-photo-crop');
const photoCropCanvas = document.getElementById('christmas-photo-crop-canvas');
const photoCropZoom = document.getElementById('christmas-photo-crop-zoom');
const photoCropZoomValue = document.getElementById('christmas-photo-crop-zoom-value');
const photoCropStatus = document.getElementById('christmas-photo-crop-status');
const photoCropLandscape = document.getElementById('christmas-photo-crop-landscape');
const photoCropPortrait = document.getElementById('christmas-photo-crop-portrait');
const photoCropRotateLeft = document.getElementById('christmas-photo-crop-rotate-left');
const photoCropRotateRight = document.getElementById('christmas-photo-crop-rotate-right');
const photoCropReset = document.getElementById('christmas-photo-crop-reset');
const photoCropCancel = document.getElementById('christmas-photo-crop-cancel');
const photoCropApply = document.getElementById('christmas-photo-crop-apply');
const createButton = document.getElementById('christmas-create-button');
const createProgress = document.getElementById('christmas-create-progress');
const createProgressTitle = document.getElementById('christmas-create-progress-title');
const createProgressDetail = document.getElementById('christmas-create-progress-detail');
const createProgressStep = document.getElementById('christmas-create-progress-step');
const createProgressMeter = document.getElementById('christmas-create-progress-meter');
const createProgressFill = document.getElementById('christmas-create-progress-fill');
const createStatus = document.getElementById('christmas-create-status');
const giftState = document.getElementById('christmas-gift-state');
const giftStatus = document.getElementById('christmas-gift-status');
const posterResult = document.getElementById('christmas-poster-result');
const posterImage = document.getElementById('christmas-poster-image');
const posterInstructions = document.getElementById('christmas-poster-instructions');
const downloadButton = document.getElementById('christmas-download-button');
const downloadStatus = document.getElementById('christmas-download-status');
const whatsappLink = document.getElementById('christmas-whatsapp-link');
const createAnotherButton = document.getElementById('christmas-create-another');
const posterReportDetails = document.getElementById('christmas-poster-report');
const posterReportSignIn = document.getElementById('christmas-report-sign-in');
const posterReportForm = document.getElementById('christmas-poster-report-form');
const posterReportStatus = document.getElementById('christmas-poster-report-status');
const params = new URLSearchParams(window.location.search);
const giftId = params.get('gift');
document.body.classList.toggle('christmas-gift-view', Boolean(giftId));
const memoryBucket = 'christmas-memories';
const posterBucket = 'christmas-posters';
const maxPhotoCount = 1;
const maxOriginalPhotoSize = 15 * 1024 * 1024;
const maxStoredPhotoSize = 8 * 1024 * 1024;
const maxStoredPosterSize = 12 * 1024 * 1024;
const memoryPhotoPathPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[1-6]\.jpg$/i;
const savedPosterPathPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/poster\.png$/i;
let currentUser = null;
let authSessionObserved = false;
let currentGift = null;
let posterUrl = '';
let downloadReturnPending = params.get('download') === '1';
let previewUrls = [];
let selectedPhoto = null;
let photoCropApplied = false;
let photoCropImage = null;
let photoCropSourceUrl = '';
let photoCropOrientation = 'landscape';
let photoCropRotation = 0;
let photoCropZoomLevel = 1;
let photoCropCenterX = 0.5;
let photoCropCenterY = 0.5;
let photoCropPointers = new Map();
let photoCropDrag = null;
let photoCropPinchStartDistance = 0;
let photoCropPinchStartZoom = 1;
let photoCropHasUserEdited = false;
let newYearBackgroundDataUrlPromise;
let pageScrollLockY = 0;

const setStatus = (element, message, isError = false) => {
  element.textContent = message;
  element.classList.toggle('is-error', isError);
};

const updatePosterReportControls = () => {
  if (!currentGift) return;
  posterReportDetails.hidden = false;
  posterReportForm.hidden = !currentUser;
  posterReportSignIn.hidden = Boolean(currentUser);
};

const describePosterProgress = (progress) => {
  if (progress.stage === 'background') return 'Loading the poster background…';
  if (progress.stage === 'photos') {
    return `Photo ${progress.current} of ${progress.total} ready for its frame.`;
  }
  if (progress.stage === 'poster-ready') return 'Opening the saved poster…';
  if (progress.stage === 'poster-decoded') return 'Poster ready.';
  return 'Preparing your poster…';
};

const lockPageScroll = () => {
  if (document.documentElement.classList.contains('page-dialog-open')) return;
  pageScrollLockY = window.scrollY;
  document.documentElement.classList.add('page-dialog-open');
  document.body.classList.add('page-dialog-open');
  document.body.style.top = `-${pageScrollLockY}px`;
};

const unlockPageScroll = () => {
  if (!document.documentElement.classList.contains('page-dialog-open')) return;
  document.documentElement.classList.remove('page-dialog-open');
  document.body.classList.remove('page-dialog-open');
  document.body.style.top = '';
  const previousScrollBehavior = document.documentElement.style.scrollBehavior;
  document.documentElement.style.scrollBehavior = 'auto';
  window.scrollTo(0, pageScrollLockY);
  document.documentElement.style.scrollBehavior = previousScrollBehavior;
};

const updateCreateProgress = ({ step, title, detail, current, total }) => {
  if (!createProgress.open) {
    lockPageScroll();
    createProgress.showModal();
  }
  setStatus(createStatus, '');
  createProgressTitle.textContent = title;
  createProgressDetail.textContent = detail;
  createProgressStep.textContent = `Step ${step} of 4`;
  createProgressMeter.setAttribute('aria-valuetext', `Step ${step} of 4. ${detail}`);
  if (Number.isFinite(current) && Number.isFinite(total) && total > 0) {
    const completed = Math.max(0, Math.min(current, total));
    createProgressMeter.classList.remove('is-indeterminate');
    createProgressMeter.setAttribute('aria-valuemax', String(total));
    createProgressMeter.setAttribute('aria-valuenow', String(completed));
    createProgressFill.style.width = `${(completed / total) * 100}%`;
    return;
  }
  createProgressMeter.classList.add('is-indeterminate');
  createProgressMeter.removeAttribute('aria-valuemax');
  createProgressMeter.removeAttribute('aria-valuenow');
  createProgressMeter.removeAttribute('aria-valuetext');
  createProgressFill.style.width = '';
};

const hideCreateProgress = () => {
  if (createProgress.open) createProgress.close();
  unlockPageScroll();
  createProgressMeter.classList.remove('is-indeterminate');
  createProgressFill.style.width = '0';
};

const updateCreatePosterProgress = (progress) => {
  updateCreateProgress({
    step: 4,
    title: 'Opening your poster',
    detail: describePosterProgress(progress),
    current: progress.current,
    total: progress.total
  });
};

createProgress.addEventListener('cancel', (event) => event.preventDefault());
createProgress.addEventListener('close', unlockPageScroll);
photoCropDialog.addEventListener('close', () => {
  if (photoCropSourceUrl) URL.revokeObjectURL(photoCropSourceUrl);
  photoCropSourceUrl = '';
  photoCropImage = null;
  photoCropPointers.clear();
  photoCropDrag = null;
  photoCropPinchStartDistance = 0;
  unlockPageScroll();
});

const readBlobAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error || new Error('Could not read the selected photo.'));
  reader.readAsDataURL(blob);
});

const readPhotoDimensions = (photo) => new Promise((resolve, reject) => {
  const objectUrl = photo instanceof Blob ? URL.createObjectURL(photo) : '';
  const image = new Image();
  const cleanUp = () => {
    image.onload = null;
    image.onerror = null;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
  image.onload = () => {
    const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
    cleanUp();
    if (!dimensions.width || !dimensions.height) {
      reject(new Error('A family photo could not be prepared for the poster.'));
      return;
    }
    resolve(dimensions);
  };
  image.onerror = () => {
    cleanUp();
    reject(new Error('A family photo could not be prepared for the poster.'));
  };
  image.src = objectUrl || photo;
});

const loadNewYearBackground = () => {
  if (!newYearBackgroundDataUrlPromise) {
    newYearBackgroundDataUrlPromise = fetch(christmasMemoryBackgroundUrl)
      .then((response) => {
        if (!response.ok) throw new Error('The New Year poster background could not be loaded.');
        return response.blob();
      })
      .then(readBlobAsDataUrl)
      .catch((error) => {
        newYearBackgroundDataUrlPromise = null;
        throw error;
      });
  }
  return newYearBackgroundDataUrlPromise;
};

const removeUploadedPhotos = async (paths) => {
  if (!paths.length) return null;
  const { error } = await supabase.storage.from(memoryBucket).remove(paths);
  return error;
};

const removeUploadedPosters = async (paths) => {
  if (!paths.length) return null;
  const { error } = await supabase.storage.from(posterBucket).remove(paths);
  return error;
};

const renderPhotoPreview = (photo) => {
  previewUrls.forEach((url) => URL.revokeObjectURL(url));
  previewUrls = [];
  photoPreviews.replaceChildren();
  if (!photo) return;

  const url = URL.createObjectURL(photo);
  previewUrls.push(url);
  const item = document.createElement('div');
  item.className = 'christmas-photo-preview-item';
  const image = document.createElement('img');
  image.src = url;
  image.alt = 'Selected family photo preview';
  const cropButton = document.createElement('button');
  cropButton.className = 'christmas-photo-crop-button';
  cropButton.type = 'button';
  cropButton.textContent = photoCropApplied ? 'Adjust crop' : 'Crop photo';
  cropButton.addEventListener('click', () => {
    openPhotoCrop().catch((error) => {
      setStatus(createStatus, error instanceof Error ? error.message : 'This photo could not be opened for cropping.', true);
    });
  });
  item.append(image, cropButton);
  photoPreviews.append(item);
};

const drawPhotoCrop = () => {
  if (!photoCropImage) return;
  const dimensions = getPhotoOrientationDimensions(
    photoCropImage.naturalWidth,
    photoCropImage.naturalHeight,
    photoCropRotation
  );
  const maxWidth = Math.max(1, Math.min(640, photoCropCanvas.closest('.christmas-photo-crop-content').clientWidth || 640));
  const maxHeight = Math.max(1, Math.min(480, window.innerHeight * 0.42));
  const aspectRatio = photoCropOrientation === 'landscape' ? 16 / 9 : 9 / 16;
  const previewScale = Math.min(maxWidth / aspectRatio, maxHeight);
  const width = Math.max(1, Math.round(previewScale * aspectRatio));
  const height = Math.max(1, Math.round(previewScale));
  photoCropCanvas.width = width;
  photoCropCanvas.height = height;
  photoCropCanvas.style.width = `${width}px`;
  photoCropCanvas.style.height = `${height}px`;

  const context = photoCropCanvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the crop preview.');
  const region = getPhotoCropRect(
    dimensions.width,
    dimensions.height,
    photoCropZoomLevel,
    photoCropCenterX,
    photoCropCenterY,
    aspectRatio
  );
  context.clearRect(0, 0, width, height);
  drawOrientedPhotoCrop(context, region, width / region.width);
};

const drawOrientedPhotoCrop = (context, region, scale) => {
  const sourceWidth = photoCropImage.naturalWidth;
  const sourceHeight = photoCropImage.naturalHeight;
  context.save();
  context.scale(scale, scale);
  context.translate(-region.x, -region.y);
  if (photoCropRotation === 90) {
    context.translate(sourceHeight, 0);
    context.rotate(Math.PI / 2);
  } else if (photoCropRotation === 180) {
    context.translate(sourceWidth, sourceHeight);
    context.rotate(Math.PI);
  } else if (photoCropRotation === 270) {
    context.translate(0, sourceWidth);
    context.rotate(-Math.PI / 2);
  }
  context.drawImage(photoCropImage, 0, 0);
  context.restore();
};

const rotatePhotoCrop = (direction) => {
  if (!photoCropImage) return;
  photoCropHasUserEdited = true;
  const previousCenterX = photoCropCenterX;
  const previousCenterY = photoCropCenterY;
  photoCropRotation = (photoCropRotation + direction + 360) % 360;
  if (direction === 90) {
    photoCropCenterX = 1 - previousCenterY;
    photoCropCenterY = previousCenterX;
  } else {
    photoCropCenterX = previousCenterY;
    photoCropCenterY = 1 - previousCenterX;
  }
  drawPhotoCrop();
};

const detectPhotoFaceCenter = async (image) => {
  const FaceDetectorApi = window.FaceDetector;
  if (typeof FaceDetectorApi !== 'function') return null;
  const detector = new FaceDetectorApi({ fastMode: true, maxDetectedFaces: 8 });
  const faces = await detector.detect(image);
  const largestFace = faces
    .map((face) => face.boundingBox)
    .filter((box) => box && Number.isFinite(box.x) && Number.isFinite(box.y)
      && Number.isFinite(box.width) && Number.isFinite(box.height) && box.width > 0 && box.height > 0)
    .sort((left, right) => (right.width * right.height) - (left.width * left.height))[0];
  if (!largestFace) return null;
  return {
    x: (largestFace.x + largestFace.width / 2) / image.naturalWidth,
    y: (largestFace.y + largestFace.height / 2) / image.naturalHeight
  };
};

const autoFramePhoto = async (image) => {
  try {
    const focus = await detectPhotoFaceCenter(image);
    if (!focus || !photoCropDialog.open || photoCropImage !== image || photoCropHasUserEdited) return;
    photoCropCenterX = focus.x;
    photoCropCenterY = focus.y;
    setStatus(photoCropStatus, 'Centered on the person in the photo.');
    drawPhotoCrop();
  } catch {
    if (photoCropDialog.open && photoCropImage === image && !photoCropHasUserEdited) {
      setStatus(photoCropStatus, 'Automatic framing is unavailable. Drag the photo to adjust it.');
    }
  }
};

const setPhotoCropZoom = (zoom) => {
  const steppedZoom = Math.max(1, Math.min(3, Math.round(zoom * 20) / 20));
  photoCropZoomLevel = Number(steppedZoom.toFixed(2));
  photoCropZoom.value = String(photoCropZoomLevel);
  photoCropZoomValue.value = `${photoCropZoomLevel.toFixed(1).replace(/\.0$/, '')}×`;
  drawPhotoCrop();
};

const openPhotoCrop = async () => {
  if (!selectedPhoto || photoCropDialog.open) return;
  const sourceUrl = URL.createObjectURL(selectedPhoto);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('This photo could not be opened for cropping.'));
      image.src = sourceUrl;
    });
  } catch (error) {
    URL.revokeObjectURL(sourceUrl);
    throw error;
  }
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
    URL.revokeObjectURL(sourceUrl);
    throw new Error('This photo is too large to crop safely. Choose a smaller image.');
  }

  photoCropImage = image;
  photoCropSourceUrl = sourceUrl;
  photoCropOrientation = 'landscape';
  photoCropRotation = 0;
  photoCropZoomLevel = 1;
  photoCropCenterX = 0.5;
  photoCropCenterY = image.naturalHeight > image.naturalWidth ? 0.42 : 0.5;
  photoCropHasUserEdited = false;
  photoCropPointers.clear();
  photoCropDrag = null;
  photoCropPinchStartDistance = 0;
  photoCropZoom.value = '1';
  photoCropZoomValue.value = '1×';
  photoCropLandscape.setAttribute('aria-pressed', 'true');
  photoCropPortrait.setAttribute('aria-pressed', 'false');
  setStatus(photoCropStatus, '');
  try {
    photoCropDialog.showModal();
    lockPageScroll();
    drawPhotoCrop();
  } catch (error) {
    if (photoCropDialog.open) photoCropDialog.close();
    else {
      URL.revokeObjectURL(photoCropSourceUrl);
      photoCropSourceUrl = '';
      photoCropImage = null;
    }
    throw error;
  }
  photoCropZoom.focus();
  autoFramePhoto(image);
};

const applyPhotoCrop = async () => {
  if (!photoCropImage) return;
  const dimensions = getPhotoOrientationDimensions(
    photoCropImage.naturalWidth,
    photoCropImage.naturalHeight,
    photoCropRotation
  );
  const region = getPhotoCropRect(
    dimensions.width,
    dimensions.height,
    photoCropZoomLevel,
    photoCropCenterX,
    photoCropCenterY,
    photoCropOrientation === 'landscape' ? 16 / 9 : 9 / 16
  );
  const scale = Math.min(1, 2400 / Math.max(region.width, region.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(region.width * scale));
  canvas.height = Math.max(1, Math.round(region.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the cropped photo.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  drawOrientedPhotoCrop(context, region, scale);
  const croppedPhoto = await new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.94);
  });
  if (!croppedPhoto) throw new Error('The cropped photo could not be saved. Please try again.');
  if (croppedPhoto.size > maxOriginalPhotoSize) {
    throw new Error('The cropped photo is too large. Please choose a smaller crop.');
  }

  selectedPhoto = croppedPhoto;
  photoCropApplied = true;
  renderPhotoPreview(selectedPhoto);
  setStatus(photoSelectionStatus, '1 of 1 selected. Crop applied.');
  photoCropDialog.close();
};

const setPhotoCropOrientation = (orientation) => {
  photoCropHasUserEdited = true;
  photoCropOrientation = orientation;
  photoCropLandscape.setAttribute('aria-pressed', String(orientation === 'landscape'));
  photoCropPortrait.setAttribute('aria-pressed', String(orientation === 'portrait'));
  drawPhotoCrop();
};

photoCropZoom.addEventListener('input', () => {
  photoCropHasUserEdited = true;
  setPhotoCropZoom(Number(photoCropZoom.value));
});

photoCropLandscape.addEventListener('click', () => setPhotoCropOrientation('landscape'));
photoCropPortrait.addEventListener('click', () => setPhotoCropOrientation('portrait'));
photoCropRotateLeft.addEventListener('click', () => rotatePhotoCrop(270));
photoCropRotateRight.addEventListener('click', () => rotatePhotoCrop(90));
photoCropReset.addEventListener('click', () => {
  if (!photoCropImage) return;
  photoCropOrientation = 'landscape';
  photoCropRotation = 0;
  photoCropZoomLevel = 1;
  photoCropCenterX = 0.5;
  photoCropCenterY = photoCropImage.naturalHeight > photoCropImage.naturalWidth ? 0.42 : 0.5;
  photoCropHasUserEdited = false;
  photoCropLandscape.setAttribute('aria-pressed', 'true');
  photoCropPortrait.setAttribute('aria-pressed', 'false');
  setStatus(photoCropStatus, '');
  setPhotoCropZoom(1);
  autoFramePhoto(photoCropImage);
});
photoCropCancel.addEventListener('click', () => photoCropDialog.close());
photoCropApply.addEventListener('click', () => {
  applyPhotoCrop().catch((error) => {
    setStatus(photoCropStatus, error instanceof Error ? error.message : 'The cropped photo could not be saved. Please try again.', true);
  });
});

photoCropCanvas.addEventListener('pointerdown', (event) => {
  if (!photoCropImage) return;
  photoCropHasUserEdited = true;
  photoCropPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  photoCropCanvas.setPointerCapture(event.pointerId);
  if (photoCropPointers.size >= 2) {
    const [first, second] = Array.from(photoCropPointers.values());
    photoCropPinchStartDistance = Math.hypot(second.x - first.x, second.y - first.y);
    photoCropPinchStartZoom = photoCropZoomLevel;
    photoCropDrag = null;
    return;
  }
  photoCropDrag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
});
photoCropCanvas.addEventListener('pointermove', (event) => {
  if (!photoCropImage || !photoCropPointers.has(event.pointerId)) return;
  photoCropPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (photoCropPointers.size >= 2) {
    if (!photoCropPinchStartDistance) return;
    const [first, second] = Array.from(photoCropPointers.values());
    const distance = Math.hypot(second.x - first.x, second.y - first.y);
    setPhotoCropZoom(photoCropPinchStartZoom * distance / photoCropPinchStartDistance);
    return;
  }
  if (!photoCropDrag || photoCropDrag.pointerId !== event.pointerId) return;
  const bounds = photoCropCanvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const dimensions = getPhotoOrientationDimensions(
    photoCropImage.naturalWidth,
    photoCropImage.naturalHeight,
    photoCropRotation
  );
  const region = getPhotoCropRect(
    dimensions.width,
    dimensions.height,
    photoCropZoomLevel,
    photoCropCenterX,
    photoCropCenterY,
    photoCropOrientation === 'landscape' ? 16 / 9 : 9 / 16
  );
  photoCropCenterX = Math.max(0, Math.min(1, photoCropCenterX
    - ((event.clientX - photoCropDrag.x) * region.width) / (bounds.width * dimensions.width)));
  photoCropCenterY = Math.max(0, Math.min(1, photoCropCenterY
    - ((event.clientY - photoCropDrag.y) * region.height) / (bounds.height * dimensions.height)));
  photoCropDrag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  drawPhotoCrop();
});
const finishPhotoCropPointer = (event) => {
  photoCropPointers.delete(event.pointerId);
  photoCropPinchStartDistance = 0;
  if (photoCropPointers.size === 1) {
    const [pointerId, point] = Array.from(photoCropPointers.entries())[0];
    photoCropDrag = { pointerId, x: point.x, y: point.y };
    return;
  }
  photoCropDrag = null;
};
photoCropCanvas.addEventListener('pointerup', finishPhotoCropPointer);
photoCropCanvas.addEventListener('pointercancel', finishPhotoCropPointer);
photoCropCanvas.addEventListener('keydown', (event) => {
  if (!photoCropImage || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const dimensions = getPhotoOrientationDimensions(
    photoCropImage.naturalWidth,
    photoCropImage.naturalHeight,
    photoCropRotation
  );
  const region = getPhotoCropRect(
    dimensions.width,
    dimensions.height,
    photoCropZoomLevel,
    photoCropCenterX,
    photoCropCenterY,
    photoCropOrientation === 'landscape' ? 16 / 9 : 9 / 16
  );
  const xDirection = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
  const yDirection = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
  photoCropCenterX = Math.max(0, Math.min(1, photoCropCenterX
    + (xDirection * region.width * 24) / (photoCropCanvas.clientWidth * dimensions.width)));
  photoCropCenterY = Math.max(0, Math.min(1, photoCropCenterY
    + (yDirection * region.height * 24) / (photoCropCanvas.clientHeight * dimensions.height)));
  drawPhotoCrop();
});

photoInput.addEventListener('change', () => {
  selectedPhoto = null;
  photoCropApplied = false;
  const files = Array.from(photoInput.files || []);
  if (files.length > maxPhotoCount) {
    photoInput.value = '';
    renderPhotoPreview(null);
    setStatus(photoSelectionStatus, '');
    setStatus(createStatus, 'Choose one family photo.', true);
    return;
  }
  const invalidFile = files.find((file) => file.size < 1 || file.size > maxOriginalPhotoSize);
  if (invalidFile) {
    photoInput.value = '';
    renderPhotoPreview(null);
    setStatus(photoSelectionStatus, '');
    setStatus(createStatus, 'Choose a supported photo up to 15 MB.', true);
    return;
  }
  selectedPhoto = files[0] || null;
  setStatus(createStatus, '');
  setStatus(photoSelectionStatus, files.length ? `${files.length} of ${maxPhotoCount} selected.` : '');
  renderPhotoPreview(selectedPhoto);
});

const createPosterSvg = async (gift, onProgress = () => {}) => {
  const year = getNewYearGreetingYear(new Date(gift.created_at));
  const message = gift.message === 'Wishing you a warm Christmas filled with beautiful family memories.'
    ? 'Wishing you a year filled with warmth, laughter and beautiful family memories.'
    : gift.message;
  onProgress({ stage: 'background' });
  const backgroundImageDataUrl = await loadNewYearBackground();
  const posterPhotos = gift.photo_blobs?.length ? gift.photo_blobs : gift.photo_data_urls;
  if (!posterPhotos?.length) {
    return createNewYearPosterSvg(gift.recipient_name, year, christmasLogoDataUrl, backgroundImageDataUrl);
  }
  let preparedPhotoCount = 0;
  const preparedPhotos = await Promise.all(posterPhotos.map(async (photo) => {
    const [dataUrl, dimensions] = await Promise.all([
      photo instanceof Blob ? readBlobAsDataUrl(photo) : Promise.resolve(photo),
      readPhotoDimensions(photo)
    ]);
    preparedPhotoCount += 1;
    onProgress({
      stage: 'photos',
      current: preparedPhotoCount,
      total: posterPhotos.length
    });
    return { dataUrl, dimensions };
  }));
  return createNewYearMemoryPosterSvg({
    recipientName: gift.recipient_name,
    senderName: gift.sender_name,
    message,
    year,
    photos: preparedPhotos.map((photo) => photo.dataUrl),
    photoDimensions: preparedPhotos.map((photo) => photo.dimensions),
    template: gift.template_id,
    logoDataUrl: christmasLogoDataUrl,
    backgroundImageDataUrl
  });
};

const rasterizePosterSvg = async (svg) => {
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = svgUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 2160;
    canvas.height = 2700;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not prepare the poster image.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Your browser could not save the poster image.'));
          return;
        }
        resolve(blob);
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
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
  document.body.classList.remove('christmas-gift-view');
  signInPanel.hidden = true;
  posterResult.hidden = true;
  giftState.hidden = true;
  createForm.hidden = false;
  loadNewYearBackground().catch((error) => {
    console.warn('Could not preload the New Year poster background; it will load when the card is made.', error);
  });
  recipientInput.focus();
};

const showGiftStatus = (message, isError = false) => {
  giftState.hidden = false;
  giftState.classList.toggle('is-error', isError);
  giftState.classList.toggle('visually-hidden', !isError);
  setStatus(giftStatus, message, isError);
};

const renderGift = async (gift, onProgress = () => {}, savedPosterBlob = null) => {
  document.body.classList.add('christmas-gift-view');
  currentGift = gift;
  let posterBlob = savedPosterBlob;
  if (!posterBlob) posterBlob = await rasterizePosterSvg(await createPosterSvg(gift, onProgress));
  onProgress({ stage: 'poster-ready' });
  if (posterUrl) URL.revokeObjectURL(posterUrl);
  posterUrl = URL.createObjectURL(posterBlob);
  posterImage.src = posterUrl;
  await posterImage.decode();
  onProgress({ stage: 'poster-decoded' });
  posterImage.alt = gift.sender_name
    ? `New Year memory poster from ${gift.sender_name} for ${gift.recipient_name}`
    : `Happy New Year ${gift.recipient_name} poster`;
  downloadButton.textContent = currentUser ? 'Download poster' : 'Sign in to download';
  posterInstructions.textContent = currentUser
    ? 'Download the poster or send it on WhatsApp.'
    : 'Sign in to download the poster, or send it on WhatsApp.';

  const shareUrl = new URL('christmas.html', window.location.href);
  if (shareUrl.hostname === 'localhost' || shareUrl.hostname === '127.0.0.1') {
    shareUrl.protocol = 'https:';
    shareUrl.hostname = 'www.oncharigroup.com';
    shareUrl.port = '';
  }
  shareUrl.searchParams.set('gift', gift.share_id);
  const shareText = gift.sender_name
    ? `A New Year memory from ${gift.sender_name} for ${gift.recipient_name}. Open it here: ${shareUrl.href}`
    : `I made a Happy New Year surprise just for you! Tap to reveal it: ${shareUrl.href}`;
  whatsappLink.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  hideCreateProgress();
  createForm.hidden = true;
  signInPanel.hidden = true;
  giftState.hidden = true;
  posterResult.hidden = false;
  updatePosterReportControls();
  posterReportDetails.open = params.get('report') === '1';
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
  if (gift.poster_path) {
    if (!savedPosterPathPattern.test(gift.poster_path)) {
      throw new Error('This New Year card contains an invalid poster reference.');
    }
    showGiftStatus('Unwrapping your surprise… Opening your poster.');
    const { data: savedPoster, error: posterError } = await supabase.storage
      .from(posterBucket)
      .download(gift.poster_path);
    if (posterError) throw new Error(`The saved poster could not be loaded: ${posterError.message}`);
    if (!savedPoster) throw new Error('The saved poster could not be loaded.');
    await renderGift({ ...gift, share_id: giftId }, () => {}, savedPoster);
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
    showGiftStatus(`Unwrapping your surprise… Step 2 of 3: loading 0 of ${photoPaths.length} photos.`);
    await Promise.all([photoDataUrlsPromise, backgroundPromise]);
  } else {
    showGiftStatus('Unwrapping your surprise… Step 2 of 3: this gift has no photos to load.');
  }
  const photoDataUrls = await photoDataUrlsPromise;
  await renderGift({ ...gift, share_id: giftId, photo_data_urls: photoDataUrls }, (progress) => {
    if (progress.stage === 'poster-decoded') return;
    showGiftStatus(`Unwrapping your surprise… Step 3 of 3: ${describePosterProgress(progress)}`);
  });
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
  const photoToPrepare = selectedPhoto;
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
  if (files.length !== maxPhotoCount || !photoToPrepare) {
    setStatus(createStatus, 'Choose one family photo.', true);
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
  setStatus(createStatus, '');
  updateCreateProgress({
    step: 1,
    title: 'Preparing your photos',
    detail: 'Preparing your photo…'
  });
  const uploadedPhotoPaths = [];
  const uploadedPosterPaths = [];
  let createdGift = null;
  let photoBlob = null;
  let posterBlob = null;
  let shareId = '';
  try {
    shareId = crypto.randomUUID();
    const templateId = chooseChristmasTemplate();
    const createdAt = new Date().toISOString();
    photoBlob = await sanitizeRasterImage(photoToPrepare, {
      maxInputBytes: maxOriginalPhotoSize,
      maxOutputBytes: maxStoredPhotoSize,
      maxDimension: 2400,
      quality: 0.96
    });
    updateCreateProgress({
      step: 1,
      title: 'Preparing your photo',
      detail: 'Photo ready.',
      current: 1,
      total: 1
    });
    const posterSvg = await createPosterSvg({
      recipient_name: recipientName,
      sender_name: senderName,
      message,
      template_id: templateId,
      created_at: createdAt,
      photo_blobs: [photoBlob]
    }, (progress) => {
      updateCreateProgress({
        step: 2,
        title: 'Putting your poster together',
        detail: progress.stage === 'photos'
          ? `Photo ${progress.current} of ${progress.total} ready.`
          : 'Arranging the poster design…',
        current: progress.current,
        total: progress.total
      });
    });
    updateCreateProgress({
      step: 2,
      title: 'Putting your poster together',
      detail: 'Rendering the finished poster…'
    });
    posterBlob = await rasterizePosterSvg(posterSvg);
    if (posterBlob.size > maxStoredPosterSize) {
      throw new Error('The finished poster is too large to save. Choose a smaller photo.');
    }

    updateCreateProgress({
      step: 3,
      title: 'Saving your poster',
      detail: 'Uploading your photo and poster…',
      current: 0,
      total: 2
    });
    const photoPath = `${currentUser.id}/${shareId}/1.jpg`;
    const posterPath = `${currentUser.id}/${shareId}/poster.png`;
    let savedAssetCount = 0;
    const uploadResults = await Promise.allSettled([
      supabase.storage.from(memoryBucket).upload(photoPath, photoBlob, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: false
      }).then(({ error: uploadError }) => {
        if (uploadError) throw new Error(`Could not save your photo: ${uploadError.message}`);
        uploadedPhotoPaths.push(photoPath);
        savedAssetCount += 1;
        updateCreateProgress({
          step: 3,
          title: 'Saving your poster',
          detail: `${savedAssetCount} of 2 files saved.`,
          current: savedAssetCount,
          total: 2
        });
      }),
      supabase.storage.from(posterBucket).upload(posterPath, posterBlob, {
        contentType: 'image/png',
        cacheControl: '3600',
        upsert: false
      }).then(({ error: uploadError }) => {
        if (uploadError) {
          if (/bucket not found/i.test(uploadError.message || '')) {
            throw new Error('Poster storage is not set up yet. Apply the New Year poster Supabase migration and try again.');
          }
          throw new Error(`Could not save your poster: ${uploadError.message}`);
        }
        uploadedPosterPaths.push(posterPath);
        savedAssetCount += 1;
        updateCreateProgress({
          step: 3,
          title: 'Saving your poster',
          detail: `${savedAssetCount} of 2 files saved.`,
          current: savedAssetCount,
          total: 2
        });
      })
    ]);
    const uploadFailure = uploadResults.find((result) => result.status === 'rejected');
    if (uploadFailure) {
      throw uploadFailure.reason instanceof Error
        ? uploadFailure.reason
        : new Error('Could not save your photo and poster. Please try again.');
    }

    updateCreateProgress({
      step: 3,
      title: 'Saving your card',
      detail: 'Saving your memory card details…'
    });
    const { data, error } = await supabase
      .from('christmas_gifts')
      .insert({
        share_id: shareId,
        owner_id: currentUser.id,
        recipient_name: recipientName,
        sender_name: senderName,
        message,
        template_id: templateId,
        photo_paths: [photoPath],
        poster_path: posterPath
      })
      .select('share_id, recipient_name, sender_name, message, template_id, photo_paths, poster_path, created_at')
      .single();
    if (error) throw new Error(`${error.message}. Check that the memory-card setup has been applied.`);
    createdGift = data;
  } catch (error) {
    let cleanupFailed = false;
    let cleanupErrors;
    try {
      cleanupErrors = await Promise.all([
        removeUploadedPhotos(uploadedPhotoPaths),
        removeUploadedPosters(uploadedPosterPaths)
      ]);
    } catch (cleanupError) {
      cleanupErrors = [cleanupError];
    }
    if (cleanupErrors.some(Boolean)) {
      cleanupFailed = true;
      console.error('Could not remove uploaded New Year assets after memory-card creation failed.', cleanupErrors);
    }
    hideCreateProgress();
    const message = error instanceof Error ? error.message : 'Please try again.';
    setStatus(
      createStatus,
      `Could not create your memory card: ${message}${cleanupFailed ? ' Some uploaded files could not be removed; please contact support.' : ''}`,
      true
    );
    createButton.disabled = false;
    return;
  }

  window.history.replaceState(null, '', `christmas.html?gift=${encodeURIComponent(shareId)}`);
  updateCreateProgress({
    step: 4,
    title: 'Opening your poster',
    detail: 'Your poster is saved and ready to view.'
  });
  try {
    await renderGift(createdGift, (progress) => updateCreatePosterProgress(progress), posterBlob);
  } catch (error) {
    hideCreateProgress();
    createForm.hidden = true;
    showGiftStatus(
      `Your memory card was saved, but the poster could not be displayed: ${error instanceof Error ? error.message : 'Please reload to open it.'}`,
      true
    );
  } finally {
    createButton.disabled = false;
  }
});

downloadButton.addEventListener('click', async () => {
  if (!currentGift || !posterUrl) return;
  if (!currentUser) {
    const returnPath = `christmas.html?gift=${encodeURIComponent(currentGift.share_id)}&download=1`;
    await startGoogleSignIn(returnPath, downloadStatus, downloadButton);
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = posterUrl;
  anchor.download = `new-year-surprise-${currentGift.recipient_name.trim().replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'gift'}.png`;
  anchor.click();
});

posterReportSignIn.addEventListener('click', async () => {
  if (!currentGift) return;
  const returnPath = `christmas.html?gift=${encodeURIComponent(currentGift.share_id)}&report=1`;
  await startGoogleSignIn(returnPath, posterReportStatus, posterReportSignIn);
});

posterReportForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!currentGift || !currentUser) {
    setStatus(posterReportStatus, 'Sign in to submit a poster report.', true);
    return;
  }
  const submitButton = posterReportForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setStatus(posterReportStatus, 'Sending your report…');
  const { error } = await supabase.rpc('submit_christmas_poster_report', {
    p_share_id: currentGift.share_id,
    p_reason: posterReportForm.elements.reason.value,
    p_details: posterReportForm.elements.details.value.trim() || null
  });
  submitButton.disabled = false;
  if (error) {
    setStatus(posterReportStatus, `Could not submit your report: ${error.message}`, true);
    return;
  }
  posterReportForm.reset();
  posterReportForm.hidden = true;
  setStatus(posterReportStatus, 'Your report was sent for manual review.');
});

createAnotherButton.addEventListener('click', () => {
  if (currentUser) {
    recipientInput.value = '';
    senderInput.value = currentUser.user_metadata?.full_name
      || currentUser.user_metadata?.name
      || '';
    photoInput.value = '';
    selectedPhoto = null;
    photoCropApplied = false;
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
  if (giftId) {
    document.title = 'Your New Year Surprise | Onchari Group';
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
    updatePosterReportControls();
    if (currentUser && !giftId) {
      senderInput.value = currentUser.user_metadata?.full_name
        || currentUser.user_metadata?.name
        || senderInput.value;
      showCreateForm();
    }
  });
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    if (giftId) showGiftStatus(`Could not check your sign-in status: ${error.message}`, true);
    else showSignIn(`Could not check your sign-in status: ${error.message}`);
    return;
  }
  if (!authSessionObserved) currentUser = data.session?.user || null;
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