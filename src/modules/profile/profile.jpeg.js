'use strict';

/*
 * A JPEG rewritten with only what the picture needs, so that nothing about the person or the place it was made is
 * kept: no Exif (where it was taken, a thumbnail), no XMP, no IPTC, no colour profile and no comment.
 *
 *   cleanJpeg(buffer) -> { width, height, data } or null when this is not a whole, well-formed picture
 *
 * Kept: the frame header (baseline, extended or progressive, which is what browsers draw), the quantisation and
 * Huffman tables, the restart interval, the line count, every scan with its picture data, a JFIF APP0 (without any
 * thumbnail) and an Adobe APP14 (it says how the colours are coded). Every other segment is left out wherever it
 * stands, between the scans of a progressive picture too. The picture itself is not decoded or drawn again.
 */

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const DQT = 0xdb;
const DHT = 0xc4;
const APP0 = 0xe0;
const APP14 = 0xee;
const FRAMES = [0xc0, 0xc1, 0xc2];
// arithmetic conditioning, line count, restart interval
const ALSO_NEEDED = [0xcc, 0xdc, 0xdd];
// frame types no browser draws, or that only a hierarchical picture has
const NOT_DRAWN = [0xc3, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf, 0xde, 0xdf];

const isRestart = (marker) => marker >= 0xd0 && marker <= 0xd7;
const startsWith = (body, text) => body.length >= text.length && body.toString('latin1', 0, text.length) === text;

/** A segment made of this marker and body. */
function segment(marker, body) {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

/** Where the picture data starting at `from` ends: at the first marker that is not part of it. */
function endOfScan(buf, from) {
  let i = from;
  while (i + 1 < buf.length) {
    if (buf[i] !== 0xff) i += 1;
    else if (buf[i + 1] === 0x00 || isRestart(buf[i + 1])) i += 2; // a data byte of 255, a restart mark
    else if (buf[i + 1] === 0xff) i += 1; // filling
    else return i;
  }
  return null;
}

function cleanJpeg(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4 || buf[0] !== 0xff || buf[1] !== SOI) return null;
  const out = [buf.subarray(0, 2)];
  let size = null;
  let scans = 0;
  let quantisation = false;
  let huffman = false;
  let jfif = false;
  let adobe = false;
  let i = 2;
  while (i + 1 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    if (marker === EOI) {
      // nothing is carried along after the picture
      if (i + 2 !== buf.length || !size || !scans) return null;
      out.push(buf.subarray(i));
      return { ...size, data: Buffer.concat(out) };
    }
    // below 0xC0 nothing is defined here; a restart mark or a second start belongs nowhere between segments
    if (marker < 0xc0 || marker === SOI || isRestart(marker) || NOT_DRAWN.includes(marker)) return null;
    if (i + 4 > buf.length) return null;
    const length = buf.readUInt16BE(i + 2);
    const end = i + 2 + length;
    if (length < 2 || end > buf.length) return null;
    const whole = buf.subarray(i, end);
    const body = buf.subarray(i + 4, end);

    if (marker === SOS) {
      if (!size || !quantisation || !huffman) return null;
      const next = endOfScan(buf, end);
      if (next === null || next === end) return null;
      out.push(buf.subarray(i, next));
      scans += 1;
      i = next;
      continue;
    }
    if (FRAMES.includes(marker)) {
      if (size || body.length < 6) return null;
      size = { height: body.readUInt16BE(1), width: body.readUInt16BE(3) };
      out.push(whole);
    } else if (marker === DQT) {
      quantisation = true;
      out.push(whole);
    } else if (marker === DHT) {
      huffman = true;
      out.push(whole);
    } else if (ALSO_NEEDED.includes(marker)) {
      out.push(whole);
    } else if (marker === APP0 && !jfif && startsWith(body, 'JFIF\0') && body.length >= 12) {
      jfif = true;
      // version and density as they were; the thumbnail's size becomes none
      out.push(segment(APP0, Buffer.concat([body.subarray(0, 12), Buffer.from([0, 0])])));
    } else if (marker === APP14 && !adobe && startsWith(body, 'Adobe') && body.length >= 12) {
      adobe = true;
      out.push(segment(APP14, body.subarray(0, 12)));
    }
    // anything else (every other APPn, comments, reserved segments) is not written
    i = end;
  }
  return null;
}

module.exports = { cleanJpeg };
