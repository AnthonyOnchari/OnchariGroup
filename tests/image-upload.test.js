import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRasterImage } from '../lib/image-upload.js';

test('uses FileReader when mobile file.arrayBuffer access fails', async () => {
  const originalArrayBuffer = Blob.prototype.arrayBuffer;
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalFileReader = globalThis.FileReader;
  const originalDocument = globalThis.document;
  let fileReaderReads = 0;

  class TestFileReader {
    result = null;
    error = null;
    onload = null;
    onerror = null;
    onabort = null;

    readAsArrayBuffer(blob) {
      fileReaderReads += 1;
      originalArrayBuffer.call(blob).then((result) => {
        this.result = result;
        this.onload?.();
      }, (error) => {
        this.error = error;
        this.onerror?.();
      });
    }
  }

  try {
    globalThis.FileReader = TestFileReader;
    globalThis.createImageBitmap = async () => ({ width: 2, height: 2, close() {} });
    globalThis.document = {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ fillRect() {}, drawImage() {} }),
        toBlob: (callback, type) => callback(new Blob(['processed'], { type }))
      })
    };

    const file = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0])], { type: 'image/jpeg' });
    const originalSlice = file.slice.bind(file);
    file.slice = (...args) => {
      const header = originalSlice(...args);
      header.arrayBuffer = () => Promise.reject(new DOMException('File access expired.', 'NotReadableError'));
      return header;
    };

    const result = await sanitizeRasterImage(file);
    assert.equal(result.type, 'image/jpeg');
    assert.equal(fileReaderReads, 1);
  } finally {
    Blob.prototype.arrayBuffer = originalArrayBuffer;
    if (originalCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = originalCreateImageBitmap;
    if (originalFileReader === undefined) delete globalThis.FileReader;
    else globalThis.FileReader = originalFileReader;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});

test('decodes supported phone photos when neither byte reads nor FileReader are available', async () => {
  const originalArrayBuffer = Blob.prototype.arrayBuffer;
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalFileReader = globalThis.FileReader;
  const originalDocument = globalThis.document;
  let decodedFile;

  class FailingFileReader {
    readAsArrayBuffer() {
      this.error = new Error('File access is unavailable.');
      this.onerror?.();
    }
  }

  try {
    globalThis.FileReader = FailingFileReader;
    globalThis.createImageBitmap = async (file) => {
      decodedFile = file;
      return { width: 2, height: 2, close() {} };
    };
    globalThis.document = {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ fillRect() {}, drawImage() {} }),
        toBlob: (callback, type) => callback(new Blob(['processed'], { type }))
      })
    };

    const file = new Blob(['phone photo'], { type: 'image/jpeg' });
    const originalSlice = file.slice.bind(file);
    file.slice = (...args) => {
      const header = originalSlice(...args);
      header.arrayBuffer = () => Promise.reject(new DOMException('File access expired.', 'NotReadableError'));
      return header;
    };

    const result = await sanitizeRasterImage(file);
    assert.equal(decodedFile, file);
    assert.equal(result.type, 'image/jpeg');
  } finally {
    Blob.prototype.arrayBuffer = originalArrayBuffer;
    if (originalCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = originalCreateImageBitmap;
    if (originalFileReader === undefined) delete globalThis.FileReader;
    else globalThis.FileReader = originalFileReader;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});

test('falls back to the image element when a decoded bitmap cannot be drawn', async () => {
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalImage = globalThis.Image;
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let bitmapClosed = false;
  let imageElementDrawn = false;

  class TestImage {
    naturalWidth = 2;
    naturalHeight = 2;
    onload = null;
    onerror = null;

    set src(_value) {
      this.onload?.();
    }
  }

  try {
    globalThis.createImageBitmap = async () => ({
      width: 2,
      height: 2,
      close() {
        bitmapClosed = true;
      }
    });

    globalThis.Image = TestImage;
    URL.createObjectURL = () => 'blob:test-image';
    URL.revokeObjectURL = () => {};
    globalThis.document = {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          fillRect() {},
          drawImage(image) {
            if (image instanceof TestImage) {
              imageElementDrawn = true;
              return;
            }
            throw new Error('This bitmap cannot be drawn.');
          }
        }),
        toBlob: (callback, type) => callback(new Blob(['processed'], { type }))
      })
    };

    const file = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0])], { type: 'image/jpeg' });
    const result = await sanitizeRasterImage(file);
    assert.equal(result.type, 'image/jpeg');
    assert.equal(bitmapClosed, true);
    assert.equal(imageElementDrawn, true);
  } finally {
    if (originalCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = originalCreateImageBitmap;
    if (originalImage === undefined) delete globalThis.Image;
    else globalThis.Image = originalImage;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
});

test('reports a processing error without asking for the same file format again', async () => {
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalImage = globalThis.Image;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  class TestImage {
    onload = null;
    onerror = null;

    set src(_value) {
      this.onerror?.();
    }
  }

  try {
    globalThis.createImageBitmap = async () => {
      throw new Error('Decoder failed.');
    };
    globalThis.Image = TestImage;
    URL.createObjectURL = () => 'blob:test-image';
    URL.revokeObjectURL = () => {};

    const file = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0])], { type: 'image/jpeg' });
    await assert.rejects(
      sanitizeRasterImage(file),
      {
        message: 'Your browser could not process this photo. Please try another JPG, PNG, or WebP photo.'
      }
    );
  } finally {
    if (originalCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = originalCreateImageBitmap;
    if (originalImage === undefined) delete globalThis.Image;
    else globalThis.Image = originalImage;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
});
