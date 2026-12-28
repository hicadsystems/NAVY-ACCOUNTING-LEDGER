'use strict';

/*
 * JPEG pictures made by hand, for the unit tests and the My Profile walkthrough: real ones that any decoder draws
 * (one flat grey), baseline or progressive, with or without the things a camera or an editor adds to a file.
 *
 *   jpeg(width, height, { progressive, restart, extras, adobe, tail }) -> Buffer
 *     restart   a restart mark every this many blocks (baseline)
 *     extras    Exif (with a location and a thumbnail), XMP, IPTC, a colour profile, comments, JFIF thumbnails;
 *               with progressive, some of them between the scans too. PRIVATE lists words that only they hold
 *     adobe     an Adobe APP14 segment
 *     tail      bytes after the end of the picture
 */

const u16 = (n) => Buffer.from([(n >> 8) & 0xff, n & 0xff]);
const bytes = (...list) => Buffer.from(list);
const text = (s) => Buffer.from(s, 'latin1');
const seg = (marker, body) => Buffer.concat([bytes(0xff, marker), u16(body.length + 2), body]);

const SOI = bytes(0xff, 0xd8);
const EOI = bytes(0xff, 0xd9);

const PRIVATE = ['Exif', 'HOME-ADDRESS', 'xmpmeta', 'Photoshop', 'ICC_PROFILE', 'JFXX', 'THUMB', 'taken at home'];

const jfif = (thumbnail = false) => seg(0xe0, Buffer.concat([
  text('JFIF\0'), bytes(1, 2, 0), u16(1), u16(1),
  thumbnail ? Buffer.concat([bytes(2, 1), text('THUMB!')]) : bytes(0, 0),
]));
const adobeSegment = () => seg(0xee, Buffer.concat([text('Adobe'), u16(100), u16(0), u16(0), bytes(0)]));

/** Exif as a camera writes it, cut down: a GPS place (6°27' N, 3°23' E), a note, and a small picture of its own. */
function exif(thumbnail) {
  const tiff = Buffer.alloc(200);
  const entry = (at, tag, type, count, value) => {
    tiff.writeUInt16LE(tag, at);
    tiff.writeUInt16LE(type, at + 2);
    tiff.writeUInt32LE(count, at + 4);
    tiff.writeUInt32LE(value, at + 8);
  };
  const rationals = (at, list) => list.forEach((n, i) => { tiff.writeUInt32LE(n, at + i * 8); tiff.writeUInt32LE(1, at + i * 8 + 4); });
  tiff.write('II*\0', 0, 'latin1');
  tiff.writeUInt32LE(8, 4);
  // IFD0: where the GPS block is; the next directory is the thumbnail's
  tiff.writeUInt16LE(1, 8);
  entry(10, 0x8825, 4, 1, 40);
  tiff.writeUInt32LE(100, 22);
  // the GPS directory
  tiff.writeUInt16LE(4, 40);
  entry(42, 1, 2, 2, 'N'.charCodeAt(0));
  entry(54, 2, 5, 3, 130);
  entry(66, 3, 2, 2, 'E'.charCodeAt(0));
  entry(78, 4, 5, 3, 154);
  // IFD1: the thumbnail's place and size
  tiff.writeUInt16LE(2, 100);
  entry(102, 0x0201, 4, 1, 200);
  entry(114, 0x0202, 4, 1, thumbnail.length);
  rationals(130, [6, 27, 0]);
  rationals(154, [3, 23, 0]);
  tiff.write('HOME-ADDRESS', 180, 'latin1');
  return seg(0xe1, Buffer.concat([text('Exif\0\0'), tiff, thumbnail]));
}

const xmp = () => seg(0xe1, text('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/" exif:GPSLatitude="6,27N">HOME-ADDRESS</x:xmpmeta>'));
const iptc = () => seg(0xed, text('Photoshop 3.0\x008BIM\x04\x04\0\0HOME-ADDRESS'));
const icc = () => seg(0xe2, text('ICC_PROFILE\0\x01\x01HOME-ADDRESS'));
const comment = () => seg(0xfe, text('taken at home: HOME-ADDRESS'));
const jfxx = () => seg(0xe0, text('JFXX\0\x10THUMB'));

/** `count` zero bits, the rest of the last byte filled with ones, as a JPEG ends a run of data. */
function zeroBits(count) {
  const out = Buffer.alloc(Math.ceil(count / 8));
  if (count % 8) out[out.length - 1] = 0xff >> (count % 8);
  return out;
}

/** One table of each kind with a single code, "0": every block is then "no change from grey, nothing else". */
const quantisation = () => seg(0xdb, Buffer.concat([bytes(0), Buffer.alloc(64, 16)]));
const huffman = (kind) => seg(0xc4, Buffer.concat([bytes(kind, 1), Buffer.alloc(15), bytes(0)]));
const frame = (marker, width, height) => seg(marker, Buffer.concat([bytes(8), u16(height), u16(width), bytes(1, 1, 0x11, 0)]));
const scan = (from, to) => seg(0xda, bytes(1, 1, 0, from, to, 0));

function jpeg(width, height, { progressive = false, restart = 0, extras = false, adobe = false, tail = Buffer.alloc(0) } = {}) {
  const blocks = Math.ceil(width / 8) * Math.ceil(height / 8);
  const thumbnail = extras ? jpeg(8, 8) : null;
  const head = [SOI, jfif(extras)];
  if (extras) head.push(jfxx(), exif(thumbnail), xmp(), icc(), iptc(), comment());
  if (adobe) head.push(adobeSegment());
  head.push(quantisation(), frame(progressive ? 0xc2 : 0xc0, width, height), huffman(0x00), huffman(0x10));

  const picture = [];
  if (progressive) {
    // the first scan gives every block its level, the second says there is no detail
    picture.push(scan(0, 0), zeroBits(blocks));
    if (extras) picture.push(comment(), exif(thumbnail), xmp());
    picture.push(scan(1, 63), zeroBits(blocks));
    if (extras) picture.push(iptc(), comment());
  } else if (restart) {
    picture.push(seg(0xdd, u16(restart)), scan(0, 63));
    for (let done = 0, mark = 0; done < blocks; done += restart, mark = (mark + 1) % 8) {
      picture.push(zeroBits(2 * Math.min(restart, blocks - done)));
      if (done + restart < blocks) picture.push(bytes(0xff, 0xd0 + mark));
    }
  } else {
    picture.push(scan(0, 63), zeroBits(2 * blocks));
  }
  return Buffer.concat([...head, ...picture, EOI, tail]);
}

/** The same metadata put into a picture made elsewhere (a browser's canvas), straight after its start. */
function withExtras(picture) {
  return Buffer.concat([SOI, exif(jpeg(8, 8)), xmp(), iptc(), comment(), picture.subarray(2)]);
}

module.exports = { jpeg, withExtras, PRIVATE };
