const imageFormats = {
  'image/jpeg': (bytes) => bytes.length >= 3
    && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/png': (bytes) => bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a,
  'image/webp': (bytes) => bytes.length >= 12
    && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
};

const readBlobAsArrayBufferWithFileReader = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => {
    if (reader.result instanceof ArrayBuffer) resolve(reader.result);
    else reject(new Error('The selected photo could not be read.'));
  };
  reader.onerror = () => reject(reader.error || new Error('The selected photo could not be read.'));
  reader.onabort = () => reject(new Error('Reading the selected photo was cancelled.'));
  reader.readAsArrayBuffer(blob);
});

const readBlobAsArrayBuffer = async (blob) => {
  if (typeof blob.arrayBuffer === 'function') {
    try {
      return await blob.arrayBuffer();
    } catch {
      try {
        return await readBlobAsArrayBufferWithFileReader(blob);
      } catch {
        throw new Error('Your browser could not access this photo. Please select it again and try once more.');
      }
    }
  }

  try {
    return await readBlobAsArrayBufferWithFileReader(blob);
  } catch {
    throw new Error('Your browser could not access this photo. Please select it again and try once more.');
  }
};

const hasSupportedImageSignature = async (file) => {
  try {
    const header = new Uint8Array(await readBlobAsArrayBuffer(file.slice(0, 12)));
    return Object.values(imageFormats).some((matches) => matches(header));
  } catch (error) {
    if (Object.prototype.hasOwnProperty.call(imageFormats, file.type)) {
      return true;
    }
    throw error;
  }
};

const loadImageElement = async (file) => {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The image decoder rejected this file.'));
      image.src = url;
    });
    return {
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url)
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
};

const loadImage = async (file) => {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { image: bitmap, width: bitmap.width, height: bitmap.height, isBitmap: true, close: () => bitmap.close() };
    } catch {
      // Use the browser image element as a decoder fallback.
    }
  }

  return loadImageElement(file);
};

/** Validate raster signatures, decode, then return a metadata-free JPEG. */
export const sanitizeRasterImage = async (file, {
  maxInputBytes = 15 * 1024 * 1024,
  maxOutputBytes = 3 * 1024 * 1024,
  maxDimension = 2400,
  maxPixels = 40_000_000,
  quality = 0.93
} = {}) => {
  if (!(file instanceof Blob) || file.size < 1 || file.size > maxInputBytes) {
    throw new Error('The image is empty or exceeds the upload size limit.');
  }
  if (!await hasSupportedImageSignature(file)) {
    throw new Error('Use a real JPG, PNG, or WebP image. Files renamed to look like images are rejected.');
  }

  let decoded;
  try {
    decoded = await loadImage(file);
    if (!decoded.width || !decoded.height || decoded.width * decoded.height > maxPixels) {
      throw new Error('This image is too large to process safely. Resize it and try again.');
    }
    const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(decoded.width * scale));
    canvas.height = Math.max(1, Math.round(decoded.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Your browser could not prepare this image.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    try {
      context.drawImage(decoded.image, 0, 0, canvas.width, canvas.height);
    } catch (error) {
      if (!decoded.isBitmap) throw error;
      decoded.close();
      decoded = null;
      decoded = await loadImageElement(file);
      if (!decoded.width || !decoded.height || decoded.width * decoded.height > maxPixels) {
        throw new Error('This image is too large to process safely. Resize it and try again.');
      }
      const fallbackScale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
      canvas.width = Math.max(1, Math.round(decoded.width * fallbackScale));
      canvas.height = Math.max(1, Math.round(decoded.height * fallbackScale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(decoded.image, 0, 0, canvas.width, canvas.height);
    }
    const output = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!output) throw new Error('Your browser could not prepare this image.');
    if (output.size > maxOutputBytes) throw new Error('The image is still too large after processing. Choose a smaller image.');
    return output;
  } catch (error) {
    if (error instanceof Error && /too large|exceeds|empty|JPG|prepare this image/.test(error.message)) throw error;
    throw new Error('Your browser could not process this photo. Please try another JPG, PNG, or WebP photo.');
  } finally {
    decoded?.close();
  }
};
