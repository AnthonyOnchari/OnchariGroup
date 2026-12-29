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
