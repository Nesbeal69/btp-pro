import assert from 'node:assert/strict';
import test from 'node:test';
import { MIN_PHOTO_BYTES, compressPhoto, isCompressible, targetSize } from './compressPhoto.js';

const photo = (size, type = 'image/jpeg') => new File([new Uint8Array(size)], 'mur.jpg', { type, lastModified: 42 });
const BIG = MIN_PHOTO_BYTES * 4;

test('seules les grosses photos JPEG / WebP sont réduites', () => {
  assert.equal(isCompressible(photo(BIG)), true);
  assert.equal(isCompressible(photo(BIG, 'image/webp')), true);
  assert.equal(isCompressible(photo(1000)), false);
  for (const type of ['image/png', 'image/heic', 'application/pdf', '']) assert.equal(isCompressible(photo(BIG, type)), false, type);
});

test('proportions gardées, jamais d’agrandissement', () => {
  assert.deepEqual(targetSize(5120, 3840), { width: 2560, height: 1920 });
  assert.deepEqual(targetSize(3000, 4000), { width: 1920, height: 2560 });
  assert.deepEqual(targetSize(800, 600), { width: 800, height: 600 });
});

test('la photo réduite garde nom, type et date', async () => {
  const result = await compressPhoto(photo(BIG), async file => new Blob([new Uint8Array(1000)], { type: file.type }));
  assert.equal(result.size, 1000);
  assert.equal(result.name, 'mur.jpg');
  assert.equal(result.type, 'image/jpeg');
  assert.equal(result.lastModified, 42);
});

test('original envoyé si échec, format changé ou gain trop faible ; la file continue', async t => {
  t.mock.method(console, 'warn', () => {});
  const file = photo(BIG);
  assert.equal(await compressPhoto(file, async () => { throw new Error('decode'); }), file);
  assert.equal(await compressPhoto(file, async () => null), file);
  assert.equal(await compressPhoto(file, async () => new Blob([new Uint8Array(10)], { type: 'image/png' })), file);
  assert.equal(await compressPhoto(file, async () => new Blob([new Uint8Array(BIG - 10)], { type: 'image/jpeg' })), file);
});

test('une photo à la fois', async () => {
  let running = 0;
  let peak = 0;
  const encode = async file => {
    peak = Math.max(peak, running += 1);
    await new Promise(resolve => { setTimeout(resolve, 5); });
    running -= 1;
    return new Blob([new Uint8Array(10)], { type: file.type });
  };
  await Promise.all([1, 2, 3].map(() => compressPhoto(photo(BIG), encode)));
  assert.equal(peak, 1);
});
