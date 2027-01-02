// The listening model and its WebAssembly files live beside the page. Under `/app` without a trailing slash they must still be found there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appBase } from '../src/lib/engine/base.ts';

test('the app folder keeps a trailing slash, so the model and the runtime stay under /app/', () => {
  assert.equal(appBase('https://host/rattil/app'), 'https://host/rattil/app/');
  assert.equal(appBase('https://host/rattil/app/'), 'https://host/rattil/app/');
  assert.equal(appBase('https://host/rattil/app/#/recite'), 'https://host/rattil/app/');
  assert.equal(appBase('https://host/rattil/app/index.html'), 'https://host/rattil/app/index.html');
  assert.equal(new URL('ort/', appBase('https://host/rattil/app')).href, 'https://host/rattil/app/ort/');
  assert.equal(new URL('model/tajweed-v2-int7.onnx', appBase('https://host/rattil/app')).href, 'https://host/rattil/app/model/tajweed-v2-int7.onnx');
  assert.equal(new URL('ort/', appBase('http://localhost:4173')).href, 'http://localhost:4173/ort/');
});
