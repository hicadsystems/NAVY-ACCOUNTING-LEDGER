'use strict';

/*
 * The rows of a workbook or a CSV file, one after another, for a file too large to hold: nothing of it is kept, in memory or on the
 * disk. (The reader of src/shared/excel.js holds a whole sheet; the streaming one of the library it uses writes parts of the file to the
 * computer's temporary folder, where these records must never be.)
 *
 *   for await (const { sheet, rowNumber, cells } of rowsOf(path))     cells: [text], '' for an empty one
 *
 * A number comes as the file has it ("1234.5", "1.5E+3"), and a formula as its last result. A workbook that is not one, or is locked
 * with a password, is refused in words.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const zlib = require('zlib');
const { StringDecoder } = require('string_decoder');
const { Refusal } = require('../refusal');

const unreadable = (file) => new Refusal(`${path.basename(file)} could not be read. Save it again as an Excel workbook (.xlsx, without a password) or as CSV.`);

// ---- the parts of a workbook, which is a zip ----

const TAIL = 65557 + 20; // the longest end a zip can have
const BIG = 0xffffffff;

async function partsOf(handle, file) {
  const { size } = await handle.stat();
  const at = async (from, length) => { const b = Buffer.alloc(length); const { bytesRead } = await handle.read(b, 0, length, from); return b.subarray(0, bytesRead); };
  const tail = await at(Math.max(0, size - TAIL), Math.min(size, TAIL));
  const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw unreadable(file);
  let [count, length, start] = [tail.readUInt16LE(end + 10), tail.readUInt32LE(end + 12), tail.readUInt32LE(end + 16)];
  const far = end >= 20 && tail.readUInt32LE(end - 20) === 0x07064b50; // a zip over 4 GB, or of a program that always writes it so
  if (far) {
    const head = await at(asNumber(tail.readBigUInt64LE(end - 12)), 56);
    [count, length, start] = [asNumber(head.readBigUInt64LE(32)), asNumber(head.readBigUInt64LE(40)), asNumber(head.readBigUInt64LE(48))];
  }
  const list = await at(start, length);
  const parts = new Map();
  for (let p = 0, n = 0; n < count && p + 46 <= list.length; n += 1) {
    if (list.readUInt32LE(p) !== 0x02014b50) throw unreadable(file);
    const [nameLength, extraLength, noteLength] = [list.readUInt16LE(p + 28), list.readUInt16LE(p + 30), list.readUInt16LE(p + 32)];
    const name = list.toString('utf8', p + 46, p + 46 + nameLength);
    const part = { method: list.readUInt16LE(p + 10), packed: list.readUInt32LE(p + 20), at: list.readUInt32LE(p + 42), locked: (list.readUInt16LE(p + 8) & 1) === 1 }; // eslint-disable-line no-bitwise
    const extra = list.subarray(p + 46 + nameLength, p + 46 + nameLength + extraLength);
    for (let e = 0; e + 4 <= extra.length; e += 4 + extra.readUInt16LE(e + 2)) {
      if (extra.readUInt16LE(e) !== 1) continue;
      let v = e + 4;
      if (list.readUInt32LE(p + 24) === BIG) v += 8;
      if (part.packed === BIG) { part.packed = asNumber(extra.readBigUInt64LE(v)); v += 8; }
      if (part.at === BIG) part.at = asNumber(extra.readBigUInt64LE(v));
    }
    parts.set(name.replace(/^\//, ''), part);
    p += 46 + nameLength + extraLength + noteLength;
  }
  return parts;
}
const asNumber = (big) => Number.parseInt(big.toString(), 10);

/** The text of one part, in pieces as it is unpacked. */
async function* textOf(handle, file, part) {
  if (part.locked || ![0, 8].includes(part.method)) throw unreadable(file);
  const head = Buffer.alloc(30);
  await handle.read(head, 0, 30, part.at);
  const start = part.at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
  const raw = fs.createReadStream(file, { start, end: start + part.packed - 1, highWaterMark: 1 << 18 }); // eslint-disable-line no-bitwise
  const from = part.method === 8 ? raw.pipe(zlib.createInflateRaw({ chunkSize: 1 << 18 })) : raw; // eslint-disable-line no-bitwise
  raw.on('error', (err) => from.destroy(err));
  const decoder = new StringDecoder('utf8');
  try {
    for await (const piece of from) yield decoder.write(piece);
  } catch (err) {
    if (/^Z_/.test(err.code || '')) throw unreadable(file);
    throw err;
  } finally { raw.destroy(); }
}
async function wholeOf(handle, file, part) { let text = ''; for await (const t of textOf(handle, file, part)) text += t; return text; }

// ---- what the parts say ----

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (t) => (t.includes('&') ? t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(Number.parseInt(e.slice(e[1].toLowerCase() === 'x' ? 2 : 1), e[1].toLowerCase() === 'x' ? 16 : 10)) : NAMED[e] ?? all)) : t);
const TEXTS = /<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?t>/g;
/** The text of a piece of rich text, without how it is to be read aloud. */
const textsIn = (xml) => { let out = ''; for (const m of xml.replace(/<(?:\w+:)?rPh[\s>][\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(TEXTS)) out += m[1]; return plain(out); };
const attribute = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? plain(m[1]) : ''; };

/** Cuts a part's text at the end of each `tag`, and gives [what stands before it], without holding more than one piece and a remainder. */
async function* endingWith(source, tag) {
  const close = new RegExp(`</(?:\\w+:)?${tag}>`, 'g');
  let rest = '';
  for await (const piece of source) {
    rest += piece;
    close.lastIndex = 0;
    let from = 0;
    for (let m = close.exec(rest); m; m = close.exec(rest)) { yield rest.slice(from, m.index); from = close.lastIndex; }
    rest = rest.slice(from);
  }
}

async function sharedTexts(handle, file, parts) {
  const part = parts.get('xl/sharedStrings.xml');
  const list = [];
  if (!part) return list;
  for await (const piece of endingWith(textOf(handle, file, part), 'si')) list.push(textsIn(piece.slice(piece.search(/<(?:\w+:)?si[\s>]/))));
  return list;
}

const A = 65;
/** 'BC12' → 54 */
function columnOf(ref) {
  let n = 0;
  for (let i = 0; i < ref.length; i += 1) { const c = ref.charCodeAt(i) - A; if (c < 0 || c > 25) break; n = n * 26 + c + 1; }
  return n - 1;
}
const CELL = /<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
const VALUE = /<(?:\w+:)?v(?:\s[^>]*)?>([^<]*)</;

function cellsOf(xml, shared) {
  const cells = [];
  CELL.lastIndex = 0;
  let next = 0;
  for (let m = CELL.exec(xml); m; m = CELL.exec(xml)) {
    const tag = m[1] || '';
    const r = tag.indexOf(' r="');
    const at = r < 0 ? next : columnOf(tag.slice(r + 4, r + 8));
    next = at + 1;
    let value = '';
    if (m[2]) {
      const t = tag.indexOf(' t="');
      const kind = t < 0 ? '' : tag.slice(t + 4, tag.indexOf('"', t + 4));
      if (kind === 'inlineStr') value = textsIn(m[2]);
      else {
        const v = VALUE.exec(m[2]);
        value = !v ? '' : kind === 's' ? shared[Number.parseInt(v[1], 10)] ?? '' : kind === 'e' ? `error ${v[1]}` : plain(v[1]);
      }
    }
    while (cells.length < at) cells.push('');
    cells[at] = value;
  }
  return cells;
}

async function* workbookRows(file) {
  const handle = await fs.promises.open(file, 'r');
  try {
    const parts = await partsOf(handle, file);
    const [book, links] = [parts.get('xl/workbook.xml'), parts.get('xl/_rels/workbook.xml.rels')];
    if (!book || !links) throw unreadable(file);
    const target = new Map([...(await wholeOf(handle, file, links)).matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)].map(([tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target')]));
    const sheets = [...(await wholeOf(handle, file, book)).matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)].map(([tag]) => ({ name: attribute(tag, 'name'), part: target.get(attribute(tag, 'r:id') || attribute(tag, '\\w+:id')) || '' }));
    const shared = await sharedTexts(handle, file, parts);
    for (const s of sheets) {
      const part = parts.get(s.part.startsWith('/') ? s.part.slice(1) : path.posix.join('xl', s.part));
      if (!part) throw unreadable(file);
      let n = 0;
      for await (const piece of endingWith(textOf(handle, file, part), 'row')) {
        // empty rows before this one may have no end of their own: the number is the last row tag's
        const open = Math.max(piece.lastIndexOf('<row'), piece.lastIndexOf(':row'));
        const tag = piece.slice(open, piece.indexOf('>', open));
        n = Number.parseInt(attribute(tag, 'r'), 10) || n + 1;
        yield { sheet: s.name, rowNumber: n, cells: cellsOf(piece.slice(open), shared) };
      }
    }
  } finally { await handle.close(); }
}

// ---- CSV ----

function cut(line) {
  if (!line.includes('"')) return line.split(',');
  const out = [];
  let [cell, inside] = ['', false];
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (inside) { if (c !== '"') cell += c; else if (line[i + 1] === '"') { cell += '"'; i += 1; } else inside = false; }
    else if (c === '"') inside = true;
    else if (c === ',') { out.push(cell); cell = ''; }
    else cell += c;
  }
  out.push(cell);
  return out;
}

/** No cell of these files holds a line break, so a line is a row. */
async function* csvRows(file) {
  const lines = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 18 }), crlfDelay: Infinity }); // eslint-disable-line no-bitwise
  let n = 0;
  for await (const line of lines) {
    n += 1;
    const text = n === 1 ? line.replace(/^\ufeff/, '') : line;
    if (text) yield { sheet: '', rowNumber: n, cells: cut(text) };
  }
}

const rowsOf = (file) => (/\.csv$/i.test(file) ? csvRows(file) : workbookRows(file));

module.exports = { rowsOf };
