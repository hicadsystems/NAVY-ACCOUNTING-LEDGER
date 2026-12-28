/*
 * Money on the screen. The server sends an amount as text ("1250.00") and takes it back as text; the
 * browser only shows it. No sum is worked out here and an amount is never turned into a JavaScript
 * number. The server's helper is src/shared/money.js.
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
