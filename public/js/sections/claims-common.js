/*
 * What the pages of Claim Processing share: the pills, the way to one claim, the working step by step, whom a claim pays, its
 * tests, what paying it posts and what it posted.
 */
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { navigate } from '../core/router.js';
import { cx, h } from '../ui/html.js';
import { emptyState } from '../ui/empty-state.js';
import { pill } from '../ui/pill.js';
import { amount, lineTable, mono, note } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { changeFund, getFund, getFunds } from '../shell/fund.js';
import { testList } from './loans-forms.js';
import { LINK, figure, two } from './loans-common.js';

export const BASE = '/api/claims';
export const DEATH = 'Death of the member';

/** The standings of a claim, as the server names them (claims.rules.js STATUSES). */
export const STATUSES = [
  ['waiting', 'Waiting for Approval', 'warning'], ['approved', 'Approved, Not Paid', 'info'], ['paying', 'Payment Waiting', 'warning'],
  ['paid', 'Paid', 'success'], ['rejected', 'Rejected', 'error'], ['reversed', 'Payment Reversed', 'neutral'],
];
const TONE_OF = Object.fromEntries(STATUSES.map(([, label, tone]) => [label, tone]));

/** A claim's pill, from the server's { label, tone }, with the reversal that waits beside it. */
export const claimPill = (standing, { row = false } = {}) => (standing.reversal
  ? h('span', { className: row ? 'inline-flex flex-wrap items-center gap-2' : 'flex flex-col items-start gap-1' }, [pill(standing.label, standing.tone), pill('Reversal Waiting', 'warning')])
  : pill(standing.label, standing.tone));
/** A pill of a status the server gives only as its label (the report rows). */
export const labelPill = (label) => pill(label, TONE_OF[label] || 'neutral');

const PAYMENT = { waiting: ['Waiting for Approval', 'warning'], posted: ['Posted', 'success'], rejected: ['Rejected', 'error'] };
export const paymentPill = (status) => pill(...(PAYMENT[status] || [status, 'neutral']));

export const openClaim = (id) => navigate(`claims/${id}`);
/** A claim's number as a link to it, for those who may see the register. */
export const claimLink = (c, text = c.number) => (can('claims.register') ? h('a', { href: `#claims/${c.id}`, className: LINK, text }) : text);

const counted = (v) => Number.parseInt(String(v ?? '0'), 10) || 0; // a count of rows, never an amount
export { counted };

// ---- the working ----

/**
 * How the amount is worked out, step by step, as the server worked it out: { steps: [{ title, rows: [[label, value, sub]], label, total, none }],
 * due, notes, tenPercent, charge, problem }.
 */
export function workingView(w) {
  if (w.problem && !w.steps.length) return note(w.problem, 'error');
  const step = (s, i) => h('li', { className: 'overflow-hidden rounded-card border border-border/70', dataset: { step: String(i + 1) } }, [
    h('div', { className: 'flex items-center gap-2 border-b border-border px-3 py-2' }, [
      h('span', { className: 'flex h-6 w-6 flex-none items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand', text: String(i + 1) }),
      h('h3', { className: 'min-w-0 flex-1 text-sm font-semibold', text: s.title }),
    ]),
    h('div', { className: 'px-3 py-1' }, s.rows.length ? s.rows.map(([label, value, sub]) => h('div', { className: 'flex items-start gap-3 border-b border-border/60 py-2 text-sm last:border-0' }, [
      h('span', { className: 'min-w-0 flex-1 break-words' }, [label, sub ? h('span', { className: 'block text-xs text-muted-foreground', text: sub }) : null]),
      h('span', { className: 'whitespace-nowrap tabular-nums', text: formatMoney(value) }),
    ])) : h('p', { className: 'py-2 text-sm text-muted-foreground', text: s.none || 'Nothing.' })),
    h('div', { className: 'flex justify-between gap-3 bg-subtle/70 px-3 py-2 text-sm font-semibold' }, [h('span', { text: s.label }), h('span', { className: 'tabular-nums', text: formatMoney(s.total) })]),
  ]);
  const c = w.charge;
  return h('div', { dataset: { working: '' } }, [
    h('ol', { className: 'space-y-3' }, w.steps.map(step)),
    dueBand(w.due),
    h('div', { className: 'mt-3 space-y-2 empty:hidden' }, [
      w.problem ? note(w.problem, 'error') : null,
      ...w.notes.map((n) => note(n, 'quiet')),
      w.tenPercent && w.tenPercent !== '0.00' ? note(`The old discharge screen shows 10% on the contributions (${formatMoney(w.tenPercent)}) and leaves it out of the total. It is left out here.`, 'quiet') : null,
      c && c.fund ? note(chargeText(c), 'quiet') : null,
    ].filter(Boolean)),
  ]);
}
/** What the claim is charged to in its fund (section 10): the member's own contributions first, then Claims Paid to Members. */
function chargeText(c) {
  const some = (v) => v && v !== '0.00';
  if (!some(c.member)) return `${c.fund}: the member has nothing on their contribution account, so ${some(c.cost) ? `all ${formatMoney(c.cost)}` : 'all of it'} is charged to Claims Paid to Members.`;
  return `${c.fund}: ${formatMoney(c.member)} is taken from the member’s own contributions${some(c.cost) ? `, and ${formatMoney(c.cost)} above them is charged to Claims Paid to Members` : ''}.${some(c.stays) ? ` ${formatMoney(c.stays)} stays on the member’s contribution account.` : ''}`;
}
export const dueBand = (due, label = 'Amount Due') => h('div', { className: 'mt-3 flex items-center justify-between gap-3 rounded-card bg-gradient-to-br from-brand-fill to-brand-deep px-4 py-3 text-on-fill', dataset: { due } }, [
  h('span', { className: 'text-sm font-semibold', text: label }), h('span', { className: 'text-2xl font-bold tabular-nums phone:text-xl', text: formatMoney(due) }),
]);

/** A claim no longer worked out (paid, rejected or reversed): the figures it was decided on, with the loans it settled. */
export function decidedView(c) {
  const loans = c.loans || [];
  const rows = [
    ['Claim', c.gross, c.addition && c.addition !== '0.00' ? `With an addition of ${formatMoney(c.addition)}` : ''],
    ...loans.map((l) => [`Less ${l.type}, ${l.number}`, `-${l.amount}`, [l.from !== l.fund ? `${l.fund}, paid from ${l.from}` : l.fund, l.unsettled ? 'owed again' : ''].filter(Boolean).join(' · ')]),
    ...(!loans.length && c.deducted && c.deducted !== '0.00' ? [['Less the member’s own loans', `-${c.deducted}`, '']] : []),
  ];
  return h('div', { dataset: { working: 'decided' } }, [
    h('div', { className: 'rounded-card border border-border/70 px-3 py-1' }, rows.map(([label, value, sub]) => h('div', { className: 'flex items-start gap-3 border-b border-border/60 py-2 text-sm last:border-0' }, [
      h('span', { className: 'min-w-0 flex-1 break-words' }, [label, sub ? h('span', { className: 'block text-xs text-muted-foreground', text: sub }) : null]),
      h('span', { className: 'whitespace-nowrap tabular-nums', text: formatMoney(value) }),
    ]))),
    dueBand(c.due),
  ]);
}

// ---- whom it pays ----

/** payees [{ name, relationship, share, bank, accountNumber, amount }]; on a death the shares of the approved beneficiaries. */
export function payeesView(payees, { death = false, shares = null } = {}) {
  if (!payees.length) return emptyState({ icon: 'users', title: 'No Approved Beneficiaries', text: 'Enter them on the member’s Beneficiaries tab; a second person approves them.' });
  const share = (p) => (p.share && !/^100(\.0+)?$/.test(String(p.share)) ? `${String(p.share).replace(/\.00$/, '')}%` : '');
  return h('div', { dataset: { payees: String(payees.length) } }, [
    ...payees.map((p) => h('div', { className: 'flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0' }, [
      h('span', { className: 'min-w-0 flex-1' }, [
        h('b', { className: 'block break-words text-sm font-semibold', text: p.name }),
        h('span', { className: 'block break-words text-xs text-muted-foreground', text: [p.relationship, share(p), p.bank && p.accountNumber ? `${p.bank} ${p.accountNumber}` : p.bank || p.accountNumber || 'No bank or account'].filter(Boolean).join(' · ') }),
      ]),
      h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(p.amount) }),
    ])),
    death && shares && !shares.ready ? h('div', { className: 'border-t border-border px-4 py-2' }, note(`The approved shares add up to ${shares.total}%. It cannot be paid until they cover the whole amount (M7).`)) : null,
  ]);
}

/** The tests, each passed or not, with what it says. */
export const testsView = (tests) => testList(tests);

// ---- what paying posts, and what it posted ----

/** postings [{ fund, fundCode, accounts, byLoans, lines: [{ code, name, debit, credit, memo, byLoans }] }], each fund's own lines. */
export function postingsView(postings, dates = null) {
  if (!postings.length) return h('p', { className: 'text-sm text-muted-foreground', text: 'Nothing would be posted.' });
  return h('div', { className: 'space-y-4', dataset: { posts: String(postings.length) } }, postings.map((p) => h('div', { className: 'space-y-1.5' }, [
    h('p', { className: 'text-xs font-semibold text-muted-foreground', text: [p.fund, dates && dates[p.fundId] ? formatDisplayDate(dates[p.fundId]) : '', p.byLoans ? 'posted by Loan Processing' : ''].filter(Boolean).join(' · ') }),
    lineTable({
      columns: [
        { label: 'Account Code', render: (l) => h('span', { className: 'whitespace-nowrap font-mono text-xs', text: l.code || 'Not chosen' }) },
        { label: 'Account Name', render: (l) => h('span', { className: cx('font-medium', !l.code && 'text-error') }, [l.name, l.memo ? h('span', { className: 'block text-xs font-normal text-muted-foreground', text: l.memo }) : null]) },
        { label: 'Debit (₦)', num: true, render: (l) => amount(l.debit) }, { label: 'Credit (₦)', num: true, render: (l) => amount(l.credit) },
      ],
      rows: p.lines, phone: (l) => ({ title: l.name, subtitle: [l.code, l.memo].filter(Boolean).join(' · '), amounts: [['Debit', amount(l.debit)], ['Credit', amount(l.credit)]] }),
    }),
    !p.accounts && !p.byLoans ? note(`${p.fund} has no bank or Claims Paid to Members account chosen for claims. Choose them on Claim Type.`, 'error') : null,
  ])));
}

/** A document of a claim, in its own fund: the fund in view changes to it first, since a document is read in its fund. */
export async function openClaimDocument(d, onChange = () => {}) {
  const f = (getFunds() || []).find((x) => (d.fundId ? x.id === d.fundId : x.name === d.fund));
  if (f && getFund() && f.id !== getFund().id && !(await changeFund(f.id, { stay: true }))) return;
  openDocument(d.id, { onChange });
}

/** The documents a claim posted, each opening the document: [{ id, number, date, fund, amount, status, reversal, about }]. */
export function documentsView(documents, onChange = () => {}) {
  if (!documents.length) return emptyState({ icon: 'file-text', title: 'Nothing Is Posted', text: 'It came with the old records and posted nothing here.' });
  const open = can('accounts.documents');
  return h('div', { dataset: { documents: String(documents.length) } }, documents.map((d) => {
    const inner = [
      h('span', { className: 'min-w-0 flex-1' }, [h('span', { className: 'block' }, mono(d.number)), h('span', { className: 'block break-words text-xs text-muted-foreground', text: [d.about, d.fund, formatDisplayDate(d.date), d.reversal ? `reversed by ${d.reversal.number || d.reversal}` : ''].filter(Boolean).join(' · ') })]),
      h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(d.amount) }),
    ];
    const cls = 'flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left first:border-t-0';
    return open ? h('button', { type: 'button', className: `${cls} hover:bg-subtle`, onClick: () => openClaimDocument(d, onChange) }, inner) : h('div', { className: cls }, inner);
  }));
}

/** A row of a claim in a short list: the member and type, its number, and what is due. */
export const claimLine = (c, onClick) => h(onClick ? 'button' : 'div', {
  type: onClick ? 'button' : undefined, onClick,
  className: cx('flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left first:border-t-0', onClick && 'hover:bg-subtle focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/15'),
}, [
  h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block break-words text-sm font-semibold', text: `${c.name} · ${c.type}` }), h('span', { className: 'block break-words text-xs text-muted-foreground', text: [c.number, c.serviceNumber, c.batch && `batch ${c.batch}`].filter(Boolean).join(' · ') })]),
  h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: formatMoney(c.due) }),
]);

export { figure, two };
