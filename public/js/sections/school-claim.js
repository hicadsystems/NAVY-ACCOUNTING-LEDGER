/*
 * One claim (#school/claims/<id>): why it was granted and for how much, each school fee paid from it and what is left. The
 * second person sees the posting before granting it; it can be reversed while nothing is paid from it.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { icon } from '../core/icons.js';
import { formatMoney } from '../core/money.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { toast } from '../ui/toast.js';
import { signed } from './accounts-common.js';
import { printButton } from './school-common.js';
import { BASE, documentsOf, paperNotes, paperPill, reverseButton, waitingCard } from './school-money.js';
import { paidTable } from './school-claims.js';

const SCREEN = 'school.claims';

export async function mountClaim(outlet, { params }) {
  const url = `${BASE}/claims/${encodeURIComponent(params.id)}`;
  let left = false;
  const back = () => h('a', { href: '#school/claims', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap' }, [icon('arrow-left'), 'Student Claims']);
  let c;
  try { c = (await api.get(url)).data; } catch (err) {
    if (err.status !== 404) throw err;
    outlet.replaceChildren(back(), h('div', { className: `${CARD} overflow-hidden` }, emptyState({ icon: 'graduation-cap', title: 'No Such Claim', text: err.message })));
    return null;
  }
  draw();
  return () => { left = true; };

  async function load() {
    try { c = (await api.get(url)).data; } catch (err) { if (!left) toast(err.message || 'Could not load the claim.', 'error'); return; }
    if (!left) draw();
  }

  function draw() {
    const granted = c.status === 'granted';
    outlet.replaceChildren(h('div', { dataset: { claim: c.status } }, [
      back(),
      pageHeader({ title: c.number, subtitle: `${c.name} · ${c.school}`, actions: [reverseButton(c, { what: c.number, url, onDone: load, text: `${c.name} is no longer on claim after it.` }), granted ? printButton('Print Claim Summary', 'Claim Summary', () => `${BASE}/claims/of/${c.studentId}/print`, `claim-summary_${c.number}`) : null].filter(Boolean) }),
      h('div', { className: 'mb-4 space-y-3 empty:hidden' }, paperNotes(c, SCREEN)),
      waitingCard(c, { screen: SCREEN, url, title: 'Claim', label: 'Approve and Post', onDone: load, post: `Put ${c.name}, ${c.regNumber}, on claim for ${formatMoney(c.amount)}. The whole of it is a cost now, and no premium is charged from the next term.`, undo: `Reverse ${c.number}. ${c.name} is no longer on claim.`, reject: 'Nothing is posted, and the student stays as before.' }),
      h('div', { className: 'grid grid-cols-2 items-start gap-4 phone:grid-cols-1' }, [
        card({ title: 'The Claim', body: facts([
          ['Student', can('school.students') ? h('a', { href: `#school/students/${c.studentId}`, className: 'font-semibold text-secondary hover:underline', text: c.name }) : c.name], ['Registration Number', c.regNumber], ['School', c.claimedSchool], ['Class', c.claimedClass], ['Session and Term', c.termLabel], ['Claim Amount', formatMoney(c.amount)],
          ['Why Eligible', c.basis], ['Reason', c.reason], ...(c.file ? [['File', c.file]] : []), ['Status', paperPill(c)], ['Student Now', c.studentStatus], ['Entered By', signed(c.enteredBy, c.enteredAt)], ['Approved By', ['granted', 'reversed'].includes(c.status) ? signed(c.decidedBy, c.decidedAt) : ''],
          ['Document', c.origin === 'brought' ? 'Brought in with the opening balances' : documentsOf(c, load)],
        ]) }),
        card({ title: 'Paid From the Claim', body: h('div', { className: 'space-y-4' }, [facts([['Claim Amount', formatMoney(c.amount)], ['Paid to Date', granted ? formatMoney(c.paidOut) : ''], ['Left', granted ? formatMoney(c.left) : '']]), paidTable(c.paid, c.paidOut)]) }),
      ]),
    ]));
  }
}
