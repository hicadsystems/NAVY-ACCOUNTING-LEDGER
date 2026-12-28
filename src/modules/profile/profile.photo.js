'use strict';

/*
 * The picture check and the picture files. The screen draws what the person chose (JPEG, PNG or WebP) on a canvas and
 * sends a fresh square JPEG, so that is the one thing accepted here: looked at by its content, never by its name or
 * the type the browser claims. Files live under UPLOAD_DIR/photos, outside public/, under random names.
 *
 *   readPhoto(buffer)        { side } of a square JPEG, or throws 422 INVALID_PHOTO
 *   parseUpload              middleware: one file in the field "photo", at most MAX_BYTES, kept in memory
 *   write(buffer)            stores it under a new random name; resolves the name
 *   remove(name)             deletes a stored picture; one already gone is no error
 *   pathOf(name)             where a stored picture is, or null for a name this module did not make
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../../config');
const { PHOTO_NAME } = require('../../shared/account-photo');
const { AppError, badRequest } = require('../../shared/errors');

const MAX_BYTES = 5 * 1024 * 1024;
const MIN_SIDE = 64;
const MAX_SIDE = 1024;

const refuse = (message) => new AppError(422, 'INVALID_PHOTO', message, { photo: message });

/** The width and height in a JPEG's frame header, or null when this is not a whole JPEG picture. */
function jpegSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return null;
  // it ends where a JPEG ends: nothing is carried along after the picture
  if (buf[buf.length - 2] !== 0xff || buf[buf.length - 1] !== 0xd9) return null;
  let size = null;
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    if (marker === 0xd9) return null;
    const length = buf.readUInt16BE(i + 2);
    if (length < 2 || i + 2 + length > buf.length) return null;
    // start of scan: the picture itself follows, so the frame header must have come before
    if (marker === 0xda) return size;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      if (length < 7) return null;
      size = { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + length;
  }
  return null;
}

function readPhoto(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) throw refuse('Choose a picture first.');
  if (buf.length > MAX_BYTES) throw refuse('That picture is larger than 5 MB.');
  const size = jpegSize(buf);
  if (!size) throw refuse('That is not a picture this page made. Choose the picture again.');
  if (size.width !== size.height || size.width < MIN_SIDE || size.width > MAX_SIDE) {
    throw refuse(`The photo must be a square of ${MIN_SIDE} to ${MAX_SIDE} pixels. Choose the picture again.`);
  }
  return { side: size.width };
}

const single = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1, fields: 0, parts: 1 } }).single('photo');

function parseUpload(req, res, next) {
  single(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') return next(refuse('That picture is larger than 5 MB.'));
    if (err) return next(badRequest('The photo could not be read. Choose the picture again.', 'UPLOAD_ERROR'));
    return next();
  });
}

const dir = () => path.join(config.uploads.rootDir, 'photos');
const pathOf = (name) => (PHOTO_NAME.test(String(name || '')) ? path.join(dir(), name) : null);

async function write(buf) {
  await fs.promises.mkdir(dir(), { recursive: true });
  const name = `${crypto.randomBytes(16).toString('hex')}.jpg`;
  await fs.promises.writeFile(pathOf(name), buf, { flag: 'wx' });
  return name;
}

/** The change that let the picture go is already saved, so a file that will not delete is only reported. */
async function remove(name) {
  const file = pathOf(name);
  if (!file) return;
  try {
    await fs.promises.unlink(file);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`[navy-ledger] An old photo could not be deleted: ${err.message}`);
  }
}

module.exports = { jpegSize, readPhoto, parseUpload, write, remove, pathOf, MAX_BYTES, MIN_SIDE, MAX_SIDE };
