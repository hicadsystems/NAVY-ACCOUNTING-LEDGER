/*
 * One member's record (#members/<id>): what payroll says about them, and everything here that points at them: the
 * accounts in every fund, contributions, documents, the statement and the beneficiaries. Nothing payroll holds is
 * edited here. Each tab reads what it shows when it is opened.
 *
 * The page may be opened on a tab (the intent { tab, fundId }): Contribution Generated opens the contributions of its fund.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney, formatSided } from '../core/money.js';
import { formatDisplayDate, monthLabel } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { navigate } from '../core/router.js';
import { cx, fill, h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { inPageTabs } from '../ui/tabs.js';
import { listView } from '../ui/list-view.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { statTile } from '../ui/stat-tile.js';
import { toast } from '../ui/toast.js';
import { getFund } from '../shell/fund.js';
import { amount, docPill, encode, filterRow, lineTable, mono, monthOptions, note, num, plural } from './accounts-common.js';
import { openDocument } from './accounts-document.js';
import { monthPill } from './contributions-common.js';
import { NOT_SENT, face, memberLine, notSent, refreshedLine, settlePill, statePill } from './members-common.js';
import { drawBeneficiaries } from './members-beneficiaries.js';
import { drawMemberLoans } from './loans-member.js';
import { drawMemberClaims } from './claims-member.js';
import { drawMemberSchool } from './school-student.js';

const TABS = [
  ['details', 'Personal Details'], ['family', 'Family'], ['accounts', 'Accounts'], ['contributions', 'Contributions'], ['loans', 'Loans', 'loans.register'], ['claims', 'Claims', 'claims.register'], ['documents', 'Documents', 'accounts.documents'],
  ['statement', 'Statement'], ['beneficiaries', 'Beneficiaries', 'members.beneficiaries'], ['school', 'School', 'school.students'],
];
const loading = () => h('div', { className: 'flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground' }, [icon('loader-circle', 'icon animate-spin'), 'Loading']);
const twoTiles = (tiles) => h('div', { className: 'mb-4 grid grid-cols-2 gap-3 phone:grid-cols-1' }, tiles);

export async function mountMember(outlet, { params, intent = null }) {
  const m = (await api.get(`/api/members/${encodeURIComponent(params.id)}`)).data;
  const url = `/api/members/${m.id}`;
  const missing = (key) => m.notSent.includes(key);
  /** What payroll says, or that it does not say it. */
  const said = (key, value) => (missing(key) ? notSent() : value);
  const seen = TABS.filter(([, , screen]) => !screen || can(screen));
  const wanted = intent && seen.some(([k]) => k === intent.tab) ? intent.tab : 'details';

  const body = h('div', { dataset: { memberTab: '' } });
  const tabs = inPageTabs({ tabs: seen.map(([key, label]) => ({ key, label })), active: wanted, onChange: (key) => show(key) });
  fill(outlet, [
    h('a', { href: '#members', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:hidden' }, [icon('arrow-left'), 'Personnel']),
    h('div', { className: 'mb-3 flex items-center gap-4 phone:gap-3' }, [
      face(m.name, 'xl'),
      h('div', { className: 'min-w-0 flex-1' }, [
        h('h1', { className: 'break-words text-2xl font-semibold tracking-tight phone:text-xl', text: m.name }), h('p', { className: 'text-sm text-muted-foreground', text: memberLine(m) }),
        h('div', { className: 'mt-1 flex flex-wrap gap-1.5' }, [statePill(m), m.toSettle ? settlePill() : null]),
      ]),
    ]),
    h('div', { className: 'mb-4' }, refreshedLine(m.refreshed)),
    m.mine ? h('div', { className: 'mb-4' }, note('This is your own member record. You can read it, but you cannot enter or approve anything about yourself.', 'info')) : null,
    tabs.el, body,
  ]);
  const DRAW = { details, family, accounts, contributions, loans: (box) => drawMemberLoans(box, m), claims: (box) => drawMemberClaims(box, m), documents, statement, beneficiaries: (box) => drawBeneficiaries(box, m), school: (box) => drawMemberSchool(box, m) };
  await show(wanted);

  /** Each tab draws into its own box, so one left while it still loads draws nowhere. */
  async function show(key, options) {
    const box = h('div', {}, loading());
    body.replaceChildren(box);
    try {
      await DRAW[key](box, options);
    } catch (err) {
      box.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'wifi-off', title: 'Could Not Load This', text: err.message || 'Try again in a moment.' })));
    }
  }
  function go(key, options) { tabs.setActive(key); show(key, options); }

  // ---- personal details, and what points at the member ----

  async function details(box) {
    const [accts, docs] = await Promise.all([api.get(`${url}/accounts`), can('accounts.documents') ? api.get(`${url}/documents`) : null]);
    const held = accts.data.filter((a) => a.type === 'contribution' && a.active);
    const link = (name, title, sub, value, run) => {
      const inner = [
        h('span', { className: 'flex h-9 w-9 flex-none items-center justify-center rounded-ctl bg-brand/10 text-brand' }, icon(name)),
        h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block text-sm font-semibold', text: title }), h('span', { className: 'block break-words text-xs text-muted-foreground', text: sub })]),
        value ? h('span', { className: 'whitespace-nowrap text-sm font-medium tabular-nums', text: value }) : null,
        run ? icon('chevron-right', 'icon flex-none text-muted-foreground') : null,
      ];
      const cls = 'flex min-h-14 w-full items-center gap-3 rounded-card border border-border/70 px-3 py-2 text-left';
      return run ? h('button', { type: 'button', className: cx(cls, 'hover:bg-subtle'), onClick: run }, inner) : h('div', { className: cls }, inner);
    };
    box.replaceChildren(h('div', { className: 'space-y-4' }, [
      card({ title: 'Linked Records', body: h('div', { className: 'grid grid-cols-2 gap-2 phone:grid-cols-1' }, [
        link('book-open', 'Accounts', accts.data.length ? plural(accts.data.length, 'account') : 'No account yet', '', () => go('accounts')),
        link('database', 'Contributions', held.length ? held.map((a) => `${a.fund} ${formatSided(a.balance)}`).join(', ') : 'Nothing contributed yet', '', () => go('contributions')),
        docs ? link('file-text', 'Documents', plural(docs.meta.total, 'document'), '', () => go('documents')) : null,
        link('circle-user', 'User Account', m.user ? `${m.user.username} · ${m.user.role}` : 'No user account', '', m.user && can('admin.users') ? () => navigate('admin/users', { find: m.user.username }) : null),
      ]) }),
      h('div', { className: 'grid grid-cols-2 items-start gap-4 phone:grid-cols-1' }, [
        card({ title: 'Personal Details', body: facts([
          ['Service Number', m.serviceNumber], ['Rank', m.rank], ['Date of Birth', said('birthDate', formatDisplayDate(m.birthDate))], ['Surname', m.surname], ['Other Names', m.otherNames], ['Sex', said('gender', m.gender)],
          ['Address', said('address', m.address)], ['Phone Number', said('phone', m.phone)], ['Email', said('email', m.email)], ['Bank Name', said('bankCode', m.bank)], ['Account Number', said('bankAccount', m.accountNumber)],
          ['Date Joined', said('joinedOn', formatDisplayDate(m.joinedOn))], ['Date Left', said('dateLeft', formatDisplayDate(m.dateLeft))],
        ]) }),
        card({ title: 'Other Details', body: facts([
          ['Former Service Numbers', m.formerNumbers.map((x) => `${x.serviceNumber} (until ${formatDisplayDate(x.until)})`).join(', ')], ['Class', m.class],
          ['Grade Level', said('gradeLevel', m.gradeLevel)], ['Date Promoted', said('promotedOn', formatDisplayDate(m.promotedOn))], ['State of Origin', said('stateOfOrigin', m.stateOfOrigin)],
          ['Location', said('location', m.location)], ['Command', said('command', m.command)], ['Branch', said('branch', m.branch)], ['Status in Payroll', said('payrollStatus', m.payrollStatus)], ['Exit Type', said('exitType', m.exitType)],
          ['Photo', said('photo', '')],
        ]) }),
      ]),
    ]));
  }

  async function family(box) {
    const f = (await api.get(`${url}/family`)).data;
    const none = (key, text) => (f.notSent.includes(key) ? `${NOT_SENT}.` : text);
    const name = (x) => h('span', { className: 'font-medium' }, x.name || 'N/A');
    const day = (v) => formatDisplayDate(v) || 'N/A';
    const plain = (body_) => h('p', { className: 'text-sm text-muted-foreground', text: body_ });
    box.replaceChildren(h('div', { className: 'space-y-4' }, [
      card({ title: 'Spouse', body: f.spouses.length ? f.spouses.map((s) => facts([['Name', name(s)], ['Date Married', formatDisplayDate(s.marriedOn)]])) : plain(none('spouses', 'Payroll has no spouse for this member.')) }),
      card({ title: 'Children', body: lineTable({
        columns: [{ label: 'Name', render: name }, { label: 'Date of Birth', render: (c) => day(c.birthDate) }],
        rows: f.children, none: none('children', 'Payroll has no children for this member.'), phone: (c) => ({ title: c.name || 'N/A', subtitle: `Born ${day(c.birthDate)}` }),
      }) }),
      card({ title: 'Next of Kin', body: lineTable({
        columns: [{ label: 'Name', render: name }, { label: 'Relationship', render: (x) => x.relationship || 'N/A' }, { label: 'Phone', render: (x) => x.phone || 'N/A' }],
        rows: f.kin, none: none('kin', 'Payroll has no next of kin for this member.'), phone: (x) => ({ title: x.name || 'N/A', subtitle: x.relationship || '', amounts: [['Phone', x.phone || 'N/A']] }),
      }) }),
      note('Family details come from payroll. A mistake is corrected in payroll, and the next refresh brings it here.', 'quiet'),
    ]));
  }

  // ---- the money ----

  async function accounts(box) {
    const rows = (await api.get(`${url}/accounts`)).data;
    const open = (a) => button({ label: 'Statement', variant: 'ghost', ariaLabel: `Statement of ${a.code}`, onClick: () => go('statement', { account: a.id }) });
    const kind = (a) => (a.active ? a.typeLabel : `${a.typeLabel} (Closed)`);
    box.replaceChildren(lineTable({
      columns: [{ label: 'Fund', render: (a) => a.fund }, { label: 'Account', render: (a) => mono(a.code) }, { label: 'Kind', render: kind }, { label: 'Balance (₦)', num: true, render: (a) => formatSided(a.balance, { symbol: false }) }, { label: '', render: open, className: 'text-right' }],
      rows, none: 'No account yet: one opens with the first posting.', phone: (a) => ({ title: `${a.fund}: ${kind(a)}`, subtitle: a.code, amounts: [['Balance', formatSided(a.balance)]], action: open(a) }),
    }));
  }

  async function contributions(box, options = {}) {
    const funds = (await api.get(`${url}/contributions`)).data;
    if (!funds.length) { box.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'database', title: 'No Contributions', text: 'No fund takes contributions yet.' }))); return; }
    const first = options.fundId || (intent && intent.fundId) || (getFund() || {}).id;
    let f = funds.find((x) => x.fundId === first) || funds[0];
    const out = h('div');
    const filter = filterRow([{ name: 'fund', label: 'Fund', options: funds.map((x) => ({ value: x.fundId, label: x.fund })), value: f.fundId }], (_name, value) => { f = funds.find((x) => String(x.fundId) === value); draw(); });
    const came = (r) => (r.received === null ? '-' : formatMoney(r.received, { symbol: false }));
    const plain = (v) => (v === null ? '-' : formatMoney(v, { symbol: false }));
    // a fund collected once a year: what came in a month, and what the months of the year come to, which is set against the amount
    const often = () => (f.how !== 'year' ? `Each month, ${f.monthLabel}` : `Once a year. ${f.year.collected ? `Collected in ${f.year.collected}` : `Not collected yet in ${f.year.year}`}`);
    const inYear = (r) => (r.expected === null && r.status === 'arrears' ? '-' : came(r));
    const yearly = {
      columns: [{ label: 'Month', render: (r) => r.monthLabel }, { label: 'Expected (₦)', num: true, render: (r) => plain(r.expected) }, { label: 'Came in It (₦)', num: true, render: (r) => plain(r.came) }, { label: 'In the Year (₦)', num: true, render: inYear }, { label: 'Difference (₦)', num: true, render: (r) => amount(r.difference) }, { label: 'What Is Known', render: (r) => h('span', { className: 'whitespace-normal', text: r.note }) }, { label: 'Status', render: (r) => monthPill(r.status) }],
      phone: (r) => ({ title: r.monthLabel, subtitle: h('span', {}, [monthPill(r.status), r.note ? h('span', { className: 'mt-1 block', text: r.note }) : null]), amounts: [['Expected', plain(r.expected)], ['Came in It', plain(r.came)], ['In the Year', inYear(r)], ['Difference', amount(r.difference)]] }),
    };
    function draw() {
      const unsent = f.who === 'sent' && !f.isDue;
      out.replaceChildren(
        twoTiles([
          statTile({ money: true, label: 'Contributed to Date', value: formatMoney(f.toDate), icon: 'database', tone: 'brand', sub: f.fund }),
          statTile({ money: true, label: m.rank ? `Amount for ${m.rank}` : 'Amount for the Rank', value: unsent ? 'Not Due' : f.amount === null ? 'Not set' : formatMoney(f.amount), icon: 'sliders-horizontal', tone: 'primary', sub: unsent ? 'Payroll has sent nothing for this fund' : f.monthLabel ? often() : '' }),
        ]),
        f.how === 'year' || f.months.some((r) => r.twice || r.expected === null) ? lineTable({ ...yearly, rows: f.months, none: 'Nothing has been collected of this member yet.' }) : lineTable({
          columns: [{ label: 'Month', render: (r) => r.monthLabel }, { label: 'Expected (₦)', num: true, render: (r) => formatMoney(r.expected, { symbol: false }) }, { label: 'Received (₦)', num: true, render: came }, { label: 'Difference (₦)', num: true, render: (r) => amount(r.difference) }, { label: 'Status', render: (r) => monthPill(r.status) }],
          rows: f.months, none: 'No contribution is expected of this member.',
          phone: (r) => ({ title: r.monthLabel, subtitle: monthPill(r.status), amounts: [['Expected', formatMoney(r.expected, { symbol: false })], ['Received', came(r)], ['Difference', amount(r.difference)]] }),
        })
      );
    }
    draw();
    box.replaceChildren(filter, out);
  }

  /** A document opens in its own fund only: the one in view. */
  function openIn(fundId, fund, id) {
    if (getFund() && getFund().id === fundId) openDocument(id);
    else toast(`This document is in ${fund}. Change the fund in the top bar to open it.`, 'info');
  }

  async function documents(box) {
    const lv = listView({
      columns: [
        { key: 'date', label: 'Date', render: (d) => formatDisplayDate(d.date) }, { key: 'number', label: 'Document No', render: (d) => mono(d.number) }, { key: 'narration', label: 'Remarks', render: (d) => h('span', { className: 'block max-w-[20rem] truncate', text: d.narration }) },
        { key: 'fund', label: 'Fund' }, num('amount', 'Amount (₦)', (d) => formatSided(d.amount, { symbol: false })), { key: 'status', label: 'Status', render: (d) => docPill(d.status) },
      ],
      load: ({ page }) => api.get(`${url}/documents?page=${page}`), onPick: (d) => openIn(d.fundId, d.fund, d.id),
      card: { title: (d) => d.narration, subtitle: (d) => `${formatDisplayDate(d.date)} · ${d.number} · ${formatSided(d.amount)}`, aside: (d) => docPill(d.status) },
      empty: { icon: 'file-text', title: 'No Documents', text: 'No document names this member.' },
    });
    box.replaceChildren(lv.el);
  }

  async function statement(box, options = {}) {
    let first = await api.get(`${url}/statement?${encode({ account: options.account })}`);
    if (!first.meta.account) { box.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'file-text', title: 'Nothing to State', text: 'This member has no posting yet.' }))); return; }
    const { account: a, months } = first.meta;
    const now = { account: a.id, from: first.meta.from, to: first.meta.to };
    const tiles = h('div');
    const again = () => lv.reload({ resetPage: true });
    // another account may be in another fund, with months of its own, so the tab is drawn again for it
    const filters = filterRow([
      { name: 'account', label: 'Fund', options: first.meta.accounts.map((x) => ({ value: x.id, label: `${x.fund} (${x.typeLabel}${x.active ? '' : ', closed'})` })), value: a.id, className: 'w-72' },
      { name: 'from', label: 'From', options: monthOptions(months), value: now.from }, { name: 'to', label: 'To', options: monthOptions(months), value: now.to },
    ], (name, value) => { if (name === 'account') show('statement', { account: value }); else { now[name] = value; again(); } });
    const print = button({
      label: 'Print Statement', icon: 'printer', variant: 'blue',
      onClick: () => openPdfPreview({ url: `${url}/statement/print?${encode(now)}`, title: `Member Statement ${m.serviceNumber}`, filename: `NAVY-LEDGER_${m.serviceNumber.replace(/[^A-Za-z0-9]+/g, '-')}_statement.pdf` }),
    });
    const lv = listView({
      columns: [
        { key: 'date', label: 'Date', render: (r) => formatDisplayDate(r.date) }, { key: 'number', label: 'Document No', render: (r) => mono(r.number) }, { key: 'narration', label: 'Remarks', render: (r) => h('span', { className: 'block max-w-[20rem] truncate', text: r.narration }) },
        num('debit', 'Debit (₦)', (r) => amount(r.debit) || ' '), num('credit', 'Credit (₦)', (r) => amount(r.credit) || ' '), num('balance', 'Balance (₦)', (r) => formatSided(r.balance, { symbol: false })),
      ],
      load: async ({ page }) => { if (first) { const r = first; first = null; return r; } return api.get(`${url}/statement?${encode({ ...now, page })}`); },
      onPick: can('accounts.documents') ? (r) => { if (r.documentId) openIn(a.fundId, a.fund, r.documentId); } : null,
      card: {
        title: (r) => r.narration, subtitle: (r) => `${formatDisplayDate(r.date)} · ${r.number} · balance ${formatSided(r.balance)}`,
        aside: (r) => h('span', { className: 'whitespace-nowrap text-sm font-semibold tabular-nums', text: amount(r.debit) ? `${amount(r.debit)} Dr` : `${amount(r.credit)} Cr` }),
      },
      empty: { icon: 'file-text', title: 'No Postings', text: 'Nothing was posted in these months.' },
      onLoaded: ({ meta, error }) => {
        print.disabled = !!error;
        if (error) { tiles.replaceChildren(); return; }
        tiles.replaceChildren(twoTiles([
          statTile({ money: true, label: 'Brought Forward', value: formatSided(meta.opening), icon: 'arrow-left', tone: 'secondary', sub: `Before ${monthLabel(meta.from)}` }),
          statTile({ money: true, label: a.type === 'loan' ? 'Balance Owed' : 'Balance Held', value: formatSided(meta.closing), icon: 'database', tone: 'primary', sub: `At the end of ${monthLabel(meta.to)}` }),
        ]));
      },
    });
    box.replaceChildren(h('div', { className: 'mb-3 flex justify-end' }, print), filters, tiles, lv.el);
  }
}
