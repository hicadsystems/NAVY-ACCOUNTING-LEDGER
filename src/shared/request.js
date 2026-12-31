'use strict';

/* Small helpers for reading a request and answering a list or a file, shared by the accounting modules. */
const periods = require('./period');
const { conflict, validationError } = require('./errors');

const PAGE_SIZE = 25;

/** A row id from an address or a body, or null. */
function toId(raw) {
  return /^\d{1,9}$/.test(String(raw ?? '')) && Number.parseInt(raw, 10) > 0 ? Number.parseInt(raw, 10) : null;
}

const pageNumber = (raw) => Math.max(1, toId(raw) || 1);
const searchText = (raw) => String(raw ?? '').trim().slice(0, 100);
const escapeLike = (s) => String(s).replace(/[\\%_]/g, (c) => `\\${c}`);

/** { page, pageSize, totalPages, offset } for a list of `total` rows; a page past the end is the last one. */
function paging(total, rawPage, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pageNumber(rawPage), totalPages);
  return { page, pageSize, total, totalPages, offset: (page - 1) * pageSize };
}

/** Reads text fields: { name: ['Name', 100, required] } to values, gathering a message per field. */
function readFields(body, shape) {
  const values = {};
  const errors = {};
  for (const [key, [label, max, required]] of Object.entries(shape)) {
    const v = String((body && body[key]) ?? '').trim().replace(/\s+/g, ' ');
    if (!v && required) errors[key] = `${label} is required.`;
    else if (v.length > max) errors[key] = `${label} can be at most ${max} characters.`;
    values[key] = v;
  }
  return { values, errors };
}

function throwIf(errors, message = 'Please correct the highlighted fields.') {
  if (Object.keys(errors).length) throw validationError(message, errors);
}

/** A reason: required, at most 255 characters. */
function readReason(raw, what = 'the reason') {
  const reason = String(raw ?? '').trim();
  if (!reason) throw validationError(`Give ${what}.`, { reason: `Give ${what}.` });
  if (reason.length > 255) throw validationError('The reason can be at most 255 characters.', { reason: 'At most 255 characters.' });
  return reason;
}

/** A month from a request, or `fallback` when none is given; anything else is refused. */
function readMonth(raw, fallback, field = 'month') {
  if (raw === undefined || raw === null || raw === '') return fallback;
  try {
    return periods.parse(raw).code;
  } catch (_) {
    throw validationError('Choose the month from the list.', { [field]: 'Choose the month from the list.' });
  }
}

const listAnswer = (res, r) => res.json({
  data: r.rows,
  meta: { total: r.total, page: r.page, pageSize: r.pageSize, totalPages: r.totalPages, ...(r.meta || {}) },
});

function sendPdf(res, { buffer, fileName }) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.send(buffer);
}

function sendExcel(res, { buffer, fileName }) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.send(Buffer.from(buffer));
}

// one printout at most: about 200 pages. A larger list is asked for in parts
const MOST_PRINTED = 8000;
/** Refuses a list too long for paper: `what` counts it ('personnel'), `how` says what makes it shorter. */
function throwIfTooMany(total, what, how) {
  if (total > MOST_PRINTED) throw conflict(`This list has ${total} ${what}, too many for one printout. ${how}`, 'TOO_MANY');
}

module.exports = { MOST_PRINTED, throwIfTooMany, PAGE_SIZE, toId, pageNumber, searchText, escapeLike, paging, readFields, throwIf, readReason, readMonth, listAnswer, sendPdf, sendExcel };
