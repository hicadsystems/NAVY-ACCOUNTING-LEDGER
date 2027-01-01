'use strict';

/*
 * Payroll's history, made up: files in the shape of scripts/import/payroll-history.sql, with what the real ones are like
 * (docs/waves/wave-11b-balances-from-payroll.md). Every number and amount here is invented.
 *
 *   row({ payroll, by, number, period, code, amount, lent })   one row, its columns in the file's order
 *   workbook(file, { sheet: rows }, { shared })                as Excel writes one (shared texts), or as most programs do
 *   csv(file, rows)
 *   crowd({ people, last })                                    { sheets, member(i) }: many people, for the time it takes
 */
const fs = require('fs');
const zlib = require('zlib');
const { once } = require('events');

const HEADINGS = ['payroll', 'paid_by', 'service_number', 'year', 'month', 'code', 'amount', 'payable', 'paid_to_date', 'initial_loan', 'months'];
const CLASSES = ['hicaddata', 'hicaddata1', 'hicaddata2', 'hicaddata3', 'hicaddata4', 'hicaddata5'];

/** An IPPIS row holds seven columns. */
function row({ payroll = CLASSES[0], by = 'payroll', number, period, code, amount, lent = '0', payable = '0', paid = '0', months = '0' }) {
  const first = [payroll, by, number, Number.parseInt(period.slice(0, 4), 10), Number.parseInt(period.slice(4), 10), code, amount];
  return by === 'ippis' ? first : [...first, payable, paid, lent, months];
}

// ---- the files ----

const escape = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const LETTERS = 'ABCDEFGHIJKLMNOP';
const isNumber = (v) => typeof v === 'number' || /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(v);

/** Writes a zip a piece at a time: parts are [{ name, text: iterable of pieces }]. */
async function zip(file, parts) {
  const out = fs.createWriteStream(file, { mode: 0o600 });
  let at = 0;
  const put = async (b) => { at += b.length; if (!out.write(b)) await once(out, 'drain'); };
  const list = [];
  for (const { name, text } of parts) {
    const title = Buffer.from(name);
    const start = at;
    // the sizes stand behind the part, as a program that streams a workbook writes it
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 6); head.writeUInt16LE(8, 8); head.writeUInt16LE(title.length, 26);
    await put(Buffer.concat([head, title]));
    const pack = zlib.createDeflateRaw({ level: 1, chunkSize: 1 << 18 }); // eslint-disable-line no-bitwise
    let [crc, size, packed] = [0, 0, 0];
    const ended = (async () => { for await (const b of pack) { packed += b.length; await put(b); } })();
    let held = '';
    const send = async () => { const b = Buffer.from(held); held = ''; crc = zlib.crc32(b, crc); size += b.length; if (!pack.write(b)) await once(pack, 'drain'); };
    for (const t of text) { held += t; if (held.length > 1e6) await send(); }
    await send();
    pack.end();
    await ended;
    const behind = Buffer.alloc(16);
    behind.writeUInt32LE(0x08074b50, 0); behind.writeUInt32LE(crc, 4); behind.writeUInt32LE(packed, 8); behind.writeUInt32LE(size, 12);
    await put(behind);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(8, 8); entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(packed, 20); entry.writeUInt32LE(size, 24); entry.writeUInt16LE(title.length, 28); entry.writeUInt32LE(start, 42);
    list.push(Buffer.concat([entry, title]));
  }
  const all = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(all.length, 12); end.writeUInt32LE(at, 16);
  await put(all);
  await put(end);
  out.end();
  await once(out, 'close');
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

async function workbook(file, sheets, { shared = true, heading = '# payroll' } = {}) {
  const names = Object.keys(sheets);
  const texts = new Map();
  const cell = (v, i, n) => {
    const ref = `${LETTERS[i]}${n}`;
    if (v === null || v === undefined) return '';
    if (isNumber(v)) return `<c r="${ref}"><v>${v}</v></c>`;
    if (!shared) return `<c r="${ref}" t="inlineStr"><is><t>${escape(v)}</t></is></c>`;
    if (!texts.has(v)) texts.set(v, texts.size);
    return `<c r="${ref}" t="s"><v>${texts.get(v)}</v></c>`;
  };
  function* sheet(rows) {
    yield `${XML}<worksheet ${MAIN}><sheetData>`;
    let n = 0;
    for (const r of [[heading, ...HEADINGS.slice(1)]]) { n += 1; yield `<row r="${n}">${r.map((v, i) => cell(v, i, n)).join('')}</row>`; }
    for (const r of rows) {
      n += 1;
      let t = `<row r="${n}">`;
      for (let i = 0; i < r.length; i += 1) t += cell(r[i], i, n);
      yield `${t}</row>`;
    }
    yield '</sheetData></worksheet>';
  }
  function* sharedPart() {
    yield `${XML}<sst ${MAIN} count="${texts.size}" uniqueCount="${texts.size}">`;
    for (const t of texts.keys()) yield `<si><t>${escape(t)}</t></si>`;
    yield '</sst>';
  }
  const kind = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  await zip(file, [
    { name: '[Content_Types].xml', text: [`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${kind}.sheet.main+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${kind}.worksheet+xml"/>`).join('')}${shared ? `<Override PartName="/xl/sharedStrings.xml" ContentType="${kind}.sharedStrings+xml"/>` : ''}</Types>`] },
    { name: '_rels/.rels', text: [`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`] },
    { name: 'xl/workbook.xml', text: [`${XML}<workbook ${MAIN} xmlns:r="${OFFICE}"><sheets>${names.map((n, i) => `<sheet name="${escape(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`] },
    { name: 'xl/_rels/workbook.xml.rels', text: [`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}${shared ? `<Relationship Id="rId${names.length + 1}" Type="${OFFICE}/sharedStrings" Target="sharedStrings.xml"/>` : ''}</Relationships>`] },
    ...names.map((n, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheet(sheets[n]) })),
    ...(shared ? [{ name: 'xl/sharedStrings.xml', text: sharedPart() }] : []),
  ]);
}

const csv = (file, rows, { heading = '# payroll' } = {}) => fs.writeFileSync(file, `\ufeff${[[heading, ...HEADINGS.slice(1)], ...rows].map((r) => r.join(',')).join('\r\n')}\r\n`, { mode: 0o600 });

// ---- many people ----

const back = (period, n) => { const m = Number.parseInt(period.slice(0, 4), 10) * 12 + Number.parseInt(period.slice(4), 10) - 1 - n; return `${Math.floor(m / 12)}${String((m % 12) + 1).padStart(2, '0')}`; };

/**
 * People with twelve years of both contributions, and two in three with a welfare loan of 24 months through IPPIS, of which `24 - i % 24`
 * are left. One in three changed class and has the older half in both; one in fifty is nobody the register knows. Half the loans stand in
 * both sources. Every sum is in `member(i)`: what the load must find.
 */
function crowd({ people, last, welfare = { monthly: '11666.67', owed: (left) => left } }) {
  const member = (i) => ({
    number: `MU/${10000 + i}`, known: i % 50 !== 49, classes: i % 3 ? [CLASSES[i % 6]] : [CLASSES[i % 6], CLASSES[(i + 1) % 6]],
    navip: 12 * (1000 + (i % 7)), dependant: 12 * (500 + (i % 5)), loan: i % 3 ? { taken: (i % 24) + 1, left: 23 - (i % 24) } : null, both: i % 2 === 0,
  });
  function* of(name) {
    for (let i = 0; i < people; i += 1) {
      const m = member(i);
      const at = m.classes.indexOf(name);
      if (at < 0) continue;
      const moved = m.classes.length > 1;
      const mine = (n) => !moved || at === 1 || n >= 72; // who changed class: the older half in both, the later one in the last alone
      for (let y = 0; y < 12; y += 1) {
        const n = y * 12 + 5;
        if (!mine(n)) continue;
        const period = back(last, n);
        yield row({ payroll: name, number: m.number, period, code: 'PR308', amount: 1000 + (i % 7) });
        yield row({ payroll: name, number: m.number.replace('/', i % 4 ? '/' : ' '), period, code: 'PR305', amount: 500 + (i % 5) });
      }
      if (m.loan && (!moved || at === 1)) {
        for (let n = m.loan.taken - 1; n >= 0; n -= 1) {
          yield row({ payroll: name, by: 'ippis', number: m.number, period: back(last, n), code: 'PL306', amount: welfare.monthly });
          if (m.both) yield row({ payroll: name, number: m.number, period: back(last, n), code: 'PL306', amount: welfare.monthly, lent: '250000' });
        }
      }
      // what an older loan took, repaid long ago
      for (let n = 60; n < 84 && !(i % 2); n += 1) yield row({ payroll: name, by: 'ippis', number: m.number, period: back(last, n), code: 'PL306', amount: '5833.33' });
    }
  }
  return { sheets: Object.fromEntries(CLASSES.map((c) => [c, of(c)])), member };
}

module.exports = { HEADINGS, CLASSES, row, workbook, csv, crowd, back };
