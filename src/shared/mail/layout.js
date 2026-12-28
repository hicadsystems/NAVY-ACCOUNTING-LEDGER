'use strict';

/*
 * The one layout every e-mail of this system wears, so no module writes its own: the NPF name, the light palette,
 * one column 600 px wide, and a plain text part beside the HTML. A module gives it a title and rows.
 *
 *   compose({ subject, title, intro, rows, code, note })  -> { subject, text, html }
 *     subject   the message's subject line
 *     title     the heading inside the message (the subject when left out)
 *     intro     a sentence, or a list of them, above the rows
 *     rows      [[label, value], ...] shown as a label and value box; an empty value reads N/A
 *     code      a one-time code, shown large (Forgot Password)
 *     note      a sentence, or a list of them, below
 *
 * Everything given is escaped. The layout puts no link in a message and no module may put a secret in one: a
 * message says what happened and the person opens the system themselves.
 */
const ORGANISATION = 'NIGERIAN NAVY NON-PROFIT FUNDS (NPF)';
const SYSTEM = 'NAVY ACCOUNTING LEDGER';
const FOOTER = `This is an automatic message from ${SYSTEM}. Please do not reply.`;
const WIDTH = 600;

// the light theme of public/css/input.css, written out: a mail program reads no style sheet. Nothing is white.
const C = {
  page: '#edf3f8', card: '#faf9f0', ink: '#1d2939', muted: '#636e7b', border: '#d3d7db', brand: '#00756e', box: '#edf3f8',
};
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = (v) => (v === undefined || v === null || v === '' ? [] : [].concat(v).map(String));
const shown = (v) => (v === undefined || v === null || String(v).trim() === '' ? 'N/A' : String(v));

function html({ title, intro, rows, code, note }) {
  const p = (t, colour = C.ink) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;color:${colour}">${escapeHtml(t)}</p>`;
  const table = rows.length
    ? [
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;border:1px solid ${C.border};border-radius:8px;background:${C.box}">`,
        ...rows.map(([label, value]) => `<tr><td style="padding:8px 14px;font-size:13px;color:${C.muted};vertical-align:top;width:40%">${escapeHtml(label)}</td>`
          + `<td style="padding:8px 14px;font-size:14px;font-weight:600;color:${C.ink};vertical-align:top;word-break:break-word">${escapeHtml(shown(value))}</td></tr>`),
        '</table>',
      ].join('')
    : '';
  const big = code
    ? `<p style="margin:4px 0 18px;padding:14px;border:1px solid ${C.border};border-radius:8px;background:${C.box};text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:${C.ink}">${escapeHtml(code)}</p>`
    : '';
  return [
    '<!DOCTYPE html>',
    `<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(title)}</title></head>`,
    `<body style="margin:0;padding:0;background:${C.page};${FONT}">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">`,
    `<table role="presentation" width="${WIDTH}" cellpadding="0" cellspacing="0" style="width:100%;max-width:${WIDTH}px;background:${C.card};border:1px solid ${C.border};border-radius:12px">`,
    `<tr><td style="padding:18px 24px;border-bottom:4px solid ${C.brand}">`,
    `<div style="font-size:12px;font-weight:700;letter-spacing:0.5px;color:${C.muted}">${escapeHtml(ORGANISATION)}</div>`,
    `<div style="margin-top:4px;font-size:18px;font-weight:700;color:${C.brand}">${escapeHtml(SYSTEM)}</div>`,
    '</td></tr>',
    '<tr><td style="padding:24px 24px 10px">',
    `<h2 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:${C.ink}">${escapeHtml(title)}</h2>`,
    ...intro.map((t) => p(t)),
    big,
    table,
    ...note.map((t) => p(t, C.muted)),
    '</td></tr>',
    `<tr><td style="padding:14px 24px;border-top:1px solid ${C.border};font-size:12px;color:${C.muted}">${escapeHtml(FOOTER)}</td></tr>`,
    '</table></td></tr></table></body></html>',
  ].join('\n');
}

function text({ title, intro, rows, code, note }) {
  const out = [ORGANISATION, SYSTEM, '', title, ''];
  intro.forEach((t) => out.push(t, ''));
  if (code) out.push(`    ${code}`, '');
  if (rows.length) {
    rows.forEach(([label, value]) => out.push(`${label}: ${shown(value)}`));
    out.push('');
  }
  note.forEach((t) => out.push(t, ''));
  out.push(FOOTER, '');
  return out.join('\n');
}

function compose({ subject, title, intro, rows, code, note } = {}) {
  if (!subject) throw new Error('A message needs a subject.');
  const parts = {
    title: String(title || subject),
    intro: list(intro),
    rows: Array.isArray(rows) ? rows : [],
    code: code ? String(code) : '',
    note: list(note),
  };
  return { subject: String(subject).replace(/[\r\n]+/g, ' '), text: text(parts), html: html(parts) };
}

module.exports = { compose, ORGANISATION, SYSTEM, WIDTH };
