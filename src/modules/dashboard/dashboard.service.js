'use strict';

/*
 * The dashboard's figures, of the session's fund. Each part is given only to a person who may open its own screen. The surplus and
 * what members owe are for whoever may see the statements (Y7, docs/decisions/Answers.md): a surplus is a plus, a deficit a minus.
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { can } = require('../../middleware/access');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.repo');
const { KINDS } = require('../documents/documents.service');
const periodsRepo = require('../periods/periods.repo');
const periodsService = require('../periods/periods.service');
const openingRepo = require('../opening/opening.repo');
const fundsRepo = require('../funds/funds.repo');
const contributions = require('../contributions/contributions.service');
const investments = require('../investments/investments.service');
const loans = require('../loans/loans.service');
const { waitingCount: investmentsWaiting } = require('../investments/investments.repo');
const school = require('../school/money.reports');
const claims = require('../claims/claims.waiting');

const WAITING_SHOWN = 8;
const LATEST = 6;
const INVESTMENTS = 'investments.register';

async function figures(fund, user) {
  const f = await fundsRepo.find(fund.id);
  const at = (accountId) => ledger.balance({ fundId: fund.id, accountId });
  const cash = money.add(money.parse(await at(f.bank_account_id)), money.parse(await at(f.trustee_account_id)));
  const mains = await ledger.mainBalances(fund.id);
  const under = (id) => money.parse(mains.get(id) || '0.00');
  const reports = can(user, 'reports.statements', 'view');
  const surplus = reports ? (await ledger.incomeAndExpenses(fund.id, `${fund.period.slice(0, 4)}01`, fund.period)).surplus : null;

  // the count is of everything; only the first few are listed
  const items = (await documents.waiting(fund.id, WAITING_SHOWN)).map((d) => ({
    title: `${KINDS[d.kind]} ${d.number}`, text: d.narration, amount: d.total_debit, by: person(d, 'entered_user'), documentId: d.id,
  }));
  // where what waits can be found, each with how many: the figure opens the place when there is one
  const places = [{ name: 'Documents', href: 'accounts/documents?status=waiting', count: await documents.count(fund.id, { status: 'waiting' }) }];
  // December waits with its year, on the page of the year
  const [screen, name, href, what] = periodsService.isDecember(fund.period)
    ? ['accounts.yearend', 'Year End Processing', 'accounts/year-end', fund.period.slice(0, 4)] : ['accounts.monthend', 'Month End Processing', 'accounts/month-end', periods.label(fund.period)];
  const request = can(user, screen, 'view') ? await periodsRepo.waitingRequest(fund.id) : null;
  if (request) {
    items.push({ title: name, text: `Close ${what}`, by: person(request, 'requested'), href });
    places.push({ name, href, count: 1 });
  }
  const opening = await openingRepo.live(fund.id);
  if (opening && opening.status === 'waiting' && can(user, 'accounts.opening', 'view')) {
    items.push({ title: 'Open Balance', text: opening.file_name, by: person(opening, 'entered'), href: 'accounts/opening' });
    places.push({ name: 'Open Balance', href: 'accounts/opening', count: 1 });
  }
  if (can(user, INVESTMENTS, 'view')) {
    items.push(...(await investments.waiting([fund.id], user, WAITING_SHOWN)).map((i) => ({ title: `${i.reversal ? `Reversal: ${i.event}` : i.event} ${i.voucher}`, text: i.name, amount: i.amount, by: i.by, href: `investments/${i.id}` })));
    places.push({ name: 'Investments', href: 'investments?tab=waiting', count: await investmentsWaiting([fund.id]) });
  }
  if (can(user, 'school.home', 'view')) {
    const waits = await school.waitingOf(fund.id, user);
    items.push(...waits.slice(0, WAITING_SHOWN).map(({ title, text, amount, by, href }) => ({ title, text, amount, by, href })));
    places.push({ name: 'School', href: 'school', count: waits.length });
  }

  const lent = await loans.waiting(fund.id, user, WAITING_SHOWN);
  items.push(...lent.items);
  places.push(...lent.places);

  // claims are of every fund: what waits is the same whichever fund is in view, as on the claim pages
  const claimed = await claims.waiting(user, WAITING_SHOWN);
  items.push(...claimed.items);
  places.push(...claimed.places);

  let monthEnd = null;
  if (can(user, 'accounts.monthend', 'view')) {
    // the balances are not worked out here: everybody opens this page. Month End Processing works them out, and so does the night
    const found = await periodsService.checks(fund.id, fund.period, { rebuild: 'none' });
    const night = await ledger.lastCheck(fund.id);
    monthEnd = {
      blocking: found.blocking, withYear: periodsService.isDecember(fund.period),
      checks: found.list.filter((c) => c.count > 0).map((c) => c.says),
      lastCheck: night && { at: night.checked_at, differences: night.differences },
    };
  }
  return {
    cash: money.toDecimal(cash),
    contributions: f.contribution_main_id ? money.toDecimal(-under(f.contribution_main_id)) : null, // owed to members: a credit
    loans: reports && f.loan_main_id ? money.toDecimal(under(f.loan_main_id)) : null,
    surplus,
    waitingCount: places.reduce((n, p) => n + p.count, 0),
    waitingIn: places.filter((p) => p.count > 0),
    waiting: items,
    monthEnd,
    latest: (await documents.latestPosted(fund.id, LATEST)).map((d) => ({ id: d.id, number: d.number, kindLabel: KINDS[d.kind], date: d.document_date, narration: d.narration, amount: d.total_debit })),
    hasBooks: (await documents.count(fund.id, {})) > 0,
    openingLoaded: !!opening,
  };
}

async function get(user) {
  const { fund } = user;
  if (!fund) return { fund: null };
  const base = { fund: fund.name, year: fund.period.slice(0, 4), month: periods.label(fund.period), investments: can(user, INVESTMENTS, 'view') ? await investments.dueSoon(fund.id) : null,
    notes: can(user, 'contributions.monthly', 'view') ? [await contributions.yearLine(fund.id)].filter(Boolean) : [] }; // a fund collected once a year that has had nothing yet
  if (!can(user, 'accounts.documents', 'view')) return { ...base, figures: null, loans: await loans.figures(fund, user) };
  return { ...base, figures: await figures(fund, user) };
}

module.exports = { get };
