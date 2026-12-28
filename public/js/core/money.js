/*
 * Money on the screen. The server sends an amount as text ("1250.00") and takes it back as text; the
 * browser shows it. An amount is never turned into a JavaScript number. The server's helper is
 * src/shared/money.js.
 *
 *   formatMoney('1250.00')    '₦1,250.00'
 *   formatSided('-1250.00')   '₦1,250.00 Cr'   a balance (debits less credits): how much, and on which side
 *   koboOf('1,250.5')         125050n          a typed amount in kobo, null when it is not one, 0n when empty
 *   fromKobo(125050n)         '1250.50'
 *
 * koboOf and fromKobo are for the running totals of a document while it is typed; what is saved and posted is
 * always worked out by the server.
 */
const AMOUNT = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

/** "1250.00" as "₦1,250.00"; nothing as `empty`. symbol: false leaves the ₦ out. */
export function formatMoney(value, { symbol = true, empty = 'N/A' } = {}) {
  if (value === null || value === undefined || value === '') return empty;
  const m = typeof value === 'string' ? AMOUNT.exec(value) : null;
  if (!m) throw new TypeError(`An amount comes from the server as text like "1250.00", not ${typeof value} ${value}.`);
  const [, sign, naira, kobo = ''] = m;
  const grouped = naira.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const negative = sign && /[1-9]/.test(`${naira}${kobo}`);
  return `${negative ? '-' : ''}${symbol ? '₦' : ''}${grouped}.${kobo.padEnd(2, '0')}`;
}

/** A balance as it is read: '₦1,250.00 Dr', '₦1,250.00 Cr', and '₦0.00' when it is nil. */
export function formatSided(value, { symbol = true } = {}) {
  const text = formatMoney(String(value).replace(/^-/, ''), { symbol });
  if (!/[1-9]/.test(value)) return text;
  return `${text} ${String(value).startsWith('-') ? 'Cr' : 'Dr'}`;
}

const TYPED = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

export function koboOf(typed) {
  const text = String(typed ?? '').trim();
  if (!text) return 0n;
  const m = TYPED.exec(text);
  return m ? BigInt(m[1].replace(/,/g, '')) * 100n + BigInt((m[2] || '').padEnd(2, '0')) : null;
}

export function fromKobo(kobo) {
  const digits = String(kobo < 0n ? -kobo : kobo).padStart(3, '0');
  return `${kobo < 0n ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
