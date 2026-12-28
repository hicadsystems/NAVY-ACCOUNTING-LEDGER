'use strict';

/* The letters shown in an account's avatar: the first and last words of the full name. */
function initials(fullName, fallback = '') {
  const words = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return String(fallback).slice(0, 2).toUpperCase();
  const picked = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]];
  return picked.map((w) => w[0]).join('').toUpperCase();
}

module.exports = { initials };
