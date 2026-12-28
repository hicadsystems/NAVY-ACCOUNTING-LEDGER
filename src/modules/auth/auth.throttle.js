'use strict';

/*
 * The throttle: failed password and code attempts, counted per client address and, for a signed-in person, per
 * account too (so the lock screen and Confirm It Is You cannot be used to guess faster than the sign-in page,
 * from one address or many). Kept in memory (one server process); a public sign-in route also counts the refused
 * sign-ins the audit trail holds for the address (checkAddress), so a restart of the app does not start them again.
 *
 * serial(key, work) runs the sign-in steps of one account one at a time, so guesses sent side by side are each
 * counted before the next is tried and cannot outrun the lockout.
 */
const { AppError } = require('../../shared/errors');
const authRepo = require('./auth.repo');

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 25;
const MAX_WAITING = 20;
const attempts = new Map();
const queues = new Map();

const tooMany = () => new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many failed attempts. Please wait 15 minutes and try again.');

function check(key) {
  const entry = attempts.get(key);
  if (!entry) return;
  if (Date.now() - entry.firstAt > WINDOW_MS) {
    attempts.delete(key);
    return;
  }
  if (entry.count >= MAX_FAILURES) throw tooMany();
}

/** check(), and the refused sign-ins the audit trail holds for the address. */
async function checkAddress(address) {
  check(address);
  if ((await authRepo.countRefusedFrom(address, WINDOW_MS / 60000)) >= MAX_FAILURES) throw tooMany();
}

function fail(key) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.firstAt > WINDOW_MS) attempts.set(key, { count: 1, firstAt: now });
  else entry.count += 1;
}

function clear(key) {
  attempts.delete(key);
}

async function serial(key, work) {
  const queue = queues.get(key) || { tail: Promise.resolve(), waiting: 0 };
  if (queue.waiting >= MAX_WAITING) throw tooMany();
  queue.waiting += 1;
  queues.set(key, queue);
  const run = queue.tail.then(work);
  queue.tail = run.catch(() => {});
  try {
    return await run;
  } finally {
    queue.waiting -= 1;
    if (!queue.waiting) queues.delete(key);
  }
}

module.exports = { check, checkAddress, fail, clear, serial, WINDOW_MS, MAX_FAILURES };
