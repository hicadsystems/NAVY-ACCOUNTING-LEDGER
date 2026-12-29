'use strict';

/*
 * The fund a request works in, after requireAuth: the session's own, kept on the server. No route reads a fund id
 * from the address, the query or the body to decide whose books it opens.
 *
 *   router.use(requireAuth, requireFund);      req.fund = { id, code, name, period }   (period: its open month)
 *
 * X-Fund: a screen sends the fund it was drawn for. It never chooses anything; when it is not the session's fund (the
 * person changed fund in another tab), the request is refused with 409 FUND_CHANGED, so that nothing typed for one
 * fund is saved in another. core/api.js sends it and the app shell reloads the page.
 */
const { conflict, unauthorized } = require('../shared/errors');

function requireFund(req, _res, next) {
  if (!req.user) return next(unauthorized());
  const { fund } = req.user;
  const drawnFor = req.get('x-fund');
  if (drawnFor && drawnFor !== String(fund ? fund.id : '')) {
    return next(conflict(fund ? `You are now working in ${fund.name}. The page is loaded again for it.` : 'The fund this page was opened for is not in use any more.', 'FUND_CHANGED'));
  }
  if (!fund) return next(conflict('There is no fund to work in. Add the first one under Document Processing, Fund Type.', 'NO_FUND'));
  req.fund = fund;
  return next();
}

module.exports = { requireFund };
