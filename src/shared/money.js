'use strict';

/*
 * Money (CONVENTIONS.md, "Money"). The one helper every amount goes through on the server.
 *
 * In the database an amount is DECIMAL(19,2); in JSON and from the database it is a string ("1250.00");
 * in JavaScript it is a BigInt count of kobo (125000n). Never a JavaScript number: a number is refused
 * everywhere here, so a float can never get in.
 *
 *   parse('1,250.00')                    125000n     text to kobo
 *   toDecimal(125000n)                   '1250.00'   kobo to the database and JSON
 *   format(125000n)                      '₦1,250.00' kobo to a printout or a message
 *   sided(-125000n)                      '1,250.00 Cr'  a balance as it is read: how much, and on which side
 *   add(a, b, c)  subtract(a, b)         kobo
 *   compare(a, b)                        -1, 0 or 1
 *   multiply(100000n, '0.075', 'half-up')  7500n     kobo times a rate, the rounding named every time
 *   split(100n, 3)                       [34n, 33n, 33n]   equal parts that add back exactly
 *
 * Rounding (multiply): 'half-up' rounds a half kobo away from zero, 'half-even' to the even kobo,
 * 'down' toward zero, 'up' away from zero. A negative amount rounds as the mirror of the positive one,
 * so a reversal cancels its posting exactly.
 */

// what DECIMAL(19,2) holds: 17 digits of naira and 2 of kobo
const MAX_KOBO = 10n ** 19n - 1n;
// digits, or digits grouped in threes by commas; at most two decimals
const AMOUNT = /^(-)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;
const RATE = /^(-)?(\d+)(?:\.(\d{1,12}))?$/;
const ROUNDING = Object.freeze(['half-up', 'half-even', 'down', 'up']);

class MoneyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MoneyError';
  }
}

/** The kobo count if it is one the database can hold; anything else is refused. */
function check(kobo) {
  if (typeof kobo !== 'bigint') throw new MoneyError('Money is a BigInt count of kobo: read an amount with money.parse.');
  if (kobo > MAX_KOBO || kobo < -MAX_KOBO) throw new MoneyError('The amount is larger than the system holds.');
  return kobo;
}

/** Text to kobo. Refuses numbers, exponents, more than two decimals and badly placed commas. */
function parse(value) {
  if (typeof value !== 'string') throw new MoneyError('An amount is given as text, for example "1250.00".');
  const m = AMOUNT.exec(value.trim());
  if (!m) throw new MoneyError(`"${value}" is not an amount: use digits with at most two decimals, for example 1,250.00.`);
  const [, sign, naira, kobo = ''] = m;
  const total = BigInt(naira.replace(/,/g, '')) * 100n + BigInt(kobo.padEnd(2, '0'));
  return check(sign ? -total : total);
}

const absolute = (kobo) => (kobo < 0n ? -kobo : kobo);

/** Kobo to the text the database and JSON carry: '-1250.00'. */
function toDecimal(kobo) {
  check(kobo);
  const a = absolute(kobo);
  return `${kobo < 0n ? '-' : ''}${a / 100n}.${String(a % 100n).padStart(2, '0')}`;
}

/** Kobo as it is read: '-₦1,250.00' (symbol: false leaves the ₦ out, for a column headed with it). */
function format(kobo, { symbol = true } = {}) {
  const [naira, part] = toDecimal(absolute(check(kobo))).split('.');
  const grouped = naira.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${kobo < 0n ? '-' : ''}${symbol ? '₦' : ''}${grouped}.${part}`;
}

/** A balance (debits less credits) as it is read: '1,250.00 Dr', '1,250.00 Cr', and '0.00' when it is nil. */
function sided(kobo) {
  const text = format(absolute(check(kobo)), { symbol: false });
  return kobo === 0n ? text : `${text} ${kobo < 0n ? 'Cr' : 'Dr'}`;
}

/** The total of any number of amounts (none is zero). */
function add(...amounts) {
  return check(amounts.reduce((total, a) => total + check(a), 0n));
}

function subtract(a, b) {
  return check(check(a) - check(b));
}

function compare(a, b) {
  check(a);
  check(b);
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** numerator / denominator (above zero) as a whole number, rounded as named. */
function divide(numerator, denominator, rounding) {
  const a = absolute(numerator);
  let quotient = a / denominator;
  const rest = a % denominator;
  if (rest !== 0n) {
    const twice = rest * 2n;
    const away = rounding === 'up'
      || (rounding === 'half-up' && twice >= denominator)
      || (rounding === 'half-even' && (twice > denominator || (twice === denominator && quotient % 2n === 1n)));
    if (away) quotient += 1n;
  }
  return numerator < 0n ? -quotient : quotient;
}

/**
 * An amount times a rate. The rate is text and is the factor itself: '0.075' for 7.5 per cent, '2' to
 * double. `rounding` is one of ROUNDING and has no default.
 */
function multiply(kobo, rate, rounding) {
  check(kobo);
  if (typeof rate !== 'string') throw new MoneyError('A rate is given as text, for example "0.075".');
  const m = RATE.exec(rate.trim());
  if (!m) throw new MoneyError(`"${rate}" is not a rate: use digits with at most 12 decimals.`);
  if (!ROUNDING.includes(rounding)) throw new MoneyError(`Name the rounding: ${ROUNDING.join(', ')}.`);
  const [, sign, whole, part = ''] = m;
  const factor = BigInt(`${whole}${part}`) * (sign ? -1n : 1n);
  return check(divide(kobo * factor, 10n ** BigInt(part.length), rounding));
}

/**
 * An amount in `parts` equal shares that add back to it exactly: the kobo left over go one each to the
 * first shares, so a repayment plan's last instalment is never the larger one.
 */
function split(kobo, parts) {
  check(kobo);
  if (!Number.isSafeInteger(parts) || parts < 1 || parts > 100000) throw new MoneyError('Split into a whole number of parts, from 1 to 100,000.');
  const count = BigInt(parts);
  const a = absolute(kobo);
  const share = a / count;
  const extra = a % count;
  return Array.from({ length: parts }, (_, i) => {
    const s = share + (BigInt(i) < extra ? 1n : 0n);
    return kobo < 0n ? -s : s;
  });
}

module.exports = {
  MoneyError,
  ROUNDING,
  MAX_KOBO,
  parse,
  toDecimal,
  format,
  sided,
  add,
  subtract,
  compare,
  multiply,
  split,
};
