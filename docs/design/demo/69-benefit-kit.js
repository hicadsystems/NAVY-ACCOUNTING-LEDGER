/*
 * Shared by the loans, claims, NAVIP, investments and reports screens: the second person's buttons, what a
 * person may not approve because it is about them, and a few small pieces.
 */
const myMember = () => (USERS.find((u) => u.username === ME.username) || {}).member || 0;
// why this person may not approve it, or ''
const blockedText = (x, about) => (x.enteredBy === ME.username ? OWN_TEXT : about ? ABOUT_TEXT : '');
// Reject and Approve, for those who may; `approve` and `reject` are the buttons' data attributes
function decide(screen, x, about, approve, reject, label = 'Approve') {
  if (!can(screen, 'approve')) return '';
  const blocked = blockedText(x, about);
  if (blocked) return b(label, 'primary', `disabled title="${blocked}"`, 'shield-check');
  return `${reject ? `<button type="button" ${reject} class="${btn.outline} text-destructive">${ic('x')}Reject</button>` : ''}${b(label, 'primary', approve, 'shield-check')}`;
}
// the line that says why it is still waiting
const decideNote = (screen, x, about) => (x.enteredBy === ME.username ? ownNote() : about ? warnLine(ABOUT_TEXT) : can(screen, 'approve') ? '' : waitingLine('Waiting for a second person who may approve.'));

// a rule shown as the old system has it, until the accountants answer (docs/reports/WP2B.md)
const openRule = (no, text) => `<div class="flex items-start gap-2 rounded-card border border-dashed border-warning/60 px-4 py-2.5 text-sm" role="note">${ic('info', 'icon mt-0.5 flex-none text-warning')}<span><b class="font-semibold text-warning">Waiting for an answer (${esc(no)}).</b> ${esc(text)}</span></div>`;

const memberLink = (m) => `<a href="#members/${m.id}" data-act="close" class="font-semibold text-secondary underline underline-offset-2">${esc(memberFull(m))}</a>`;
const mono = (text) => `<span class="font-mono text-xs">${esc(text)}</span>`;
const two = (title, sub) => `<span class="block max-w-[16rem] truncate font-medium">${esc(title)}</span><span class="block max-w-[16rem] truncate text-xs text-muted-foreground">${esc(sub)}</span>`;
const testLines = (tests) => `<ul class="divide-y divide-border rounded-card border border-border/70">${tests.map((t) => `<li class="flex items-start gap-3 px-3 py-2.5">
    <span class="mt-0.5 flex-none ${t.ok === true ? 'text-success' : t.ok === 'note' ? 'text-warning' : 'text-error'}">${ic(t.ok === true ? 'circle-check' : t.ok === 'note' ? 'triangle-alert' : 'circle-alert')}</span>
    <span class="min-w-0 flex-1"><b class="block text-sm font-semibold">${esc(t.title)}</b><span class="block text-xs text-muted-foreground">${esc(t.detail)}</span></span>
    <span class="flex-none">${pill(t.ok === true ? 'Passes' : t.ok === 'note' ? 'Note' : 'Fails', t.ok === true ? 'success' : t.ok === 'note' ? 'warning' : 'error')}</span></li>`).join('')}</ul>`;
const backLink = (href, label) => `<a href="#${href}" class="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-secondary">${ic('arrow-left')}${esc(label)}</a>`;
const fundName = (id) => BOOK.fund(id).name;
// the funds that lend, and the fund filter a page starts on: the one in use when it applies
const lendingFunds = () => BOOK.funds.filter((f) => f.loan);
const fundChoice = (key, list_) => { const v = state.ui[key]; if (v === '' || list_.some((f) => f.id === v)) return v; return list_.some((f) => f.id === state.fund) ? state.fund : ''; };
const fundPicker = (key, list_, value, all = 'All Funds') => picker(key, [['', all], ...list_.map((f) => [f.id, f.name])], value, 'Fund');
const dialogError = (id, text) => { const e = document.getElementById(id); if (!e) return; e.innerHTML = text ? warnLine(text, 'error') : ''; if (text) document.getElementById('dialog-body').scrollTop = 0; };

// what of these modules waits for a second person in this fund (the dashboard's list)
function benefitsWaiting(fund) {
  const items = [];
  const add = (title, sub, value, by, href) => items.push({ title, sub, value, by, href });
  const who = (id) => memberName(BOOK.member(id));
  BOOK.loans.filter((l) => l.fund === fund && ['waiting', 'failed'].includes(l.status)).forEach((l) => add(`${loanType(l.type).name} application`, who(l.member), naira(l.amount), l.enteredBy, `loans/${l.id}`));
  BOOK.payments.filter((p) => payFunds(p).includes(fund)).forEach((p) => {
    const href = p.kind === 'loan' ? 'loans/payments' : 'claims/payments';
    const what = p.kind === 'loan' ? 'Loan payment' : 'Claim payment';
    if (p.status === 'waiting') add(what, p.label, naira(paymentAmount(BOOK, p)), p.enteredBy, href);
    if (p.reversal) add(`${what} reversal`, p.label, naira(paymentAmount(BOOK, p)), p.reversal.enteredBy, href);
  });
  BOOK.receipts.filter((r) => r.status === 'waiting' && loanById(r.loan).fund === fund).forEach((r) => add(r.kind === 'reversal' ? 'Repayment reversal' : 'Loan repayment', who(loanById(r.loan).member), naira(r.amount), r.enteredBy, 'loans/repayments'));
  BOOK.claims.filter((c) => c.status === 'waiting' && (claimType(c.type).fund || 'NVP') === fund).forEach((c) => add(claimType(c.type).name, `${c.no} · ${who(c.member)}`, naira(c.calc.due), c.enteredBy, `claims/${c.id}`));
  BOOK.investments.filter((i) => i.fund === fund && i.status === 'waiting').forEach((i) => add('Investment', invName(i), naira(i.amount), i.enteredBy, 'investments'));
  BOOK.investEvents.filter((e) => e.status === 'waiting' && invById(e.investment).fund === fund).forEach((e) => add(EVENT_NAME[e.kind], invName(invById(e.investment)), naira(invById(e.investment).amount), e.enteredBy, 'investments'));
  BOOK.loanRates.filter((r) => r.status === 'waiting' && loanType(r.type).fund === fund).forEach((r) => add('Loan interest rate', `${loanType(r.type).name} from ${dmy(r.from)}`, rateText(r.rate), r.enteredBy, 'loans/types'));
  (BOOK.limitChanges || []).filter((c) => c.status === 'waiting' && loanType(c.type).fund === fund).forEach((c) => add('Loan limits', loanType(c.type).name, '', c.enteredBy, 'loans/types'));
  BOOK.claimAmounts.filter((s) => s.status === 'waiting' && s.type === fund).forEach((s) => add('Claim amounts', `From ${period.label(s.from)}`, '', s.enteredBy, 'claims/types'));
  // members belong to no fund: shown in whichever is in use
  BOOK.benChanges.filter((x) => x.status === 'waiting').forEach((x) => add('Beneficiaries', who(x.member), '', x.enteredBy, `members/${x.member}`));
  BOOK.refresh.settle.filter((x) => x.status === 'proposed').forEach((x) => add('Service number to settle', who(x.member), '', x.enteredBy, 'members/refresh'));
  return items;
}
