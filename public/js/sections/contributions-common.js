/* What the contribution screens and a member's record share: how a month's money agrees with what was due. */
import { h } from '../ui/html.js';
import { pill } from '../ui/pill.js';

export const MONTH_STATUS = { matched: ['Matched', 'success'], short: ['Short', 'warning'], over: ['Over', 'info'], missing: ['Missing', 'error'], 'not-taken': ['Not Taken Yet', 'neutral'] };

const WHO = { everyone: 'Due in this fund: every active member.', sent: 'Due in this fund: those payroll sends, each from the first month it sent one.' };
/** Who is due in the fund, in a line under a page's title. */
export const whoLine = (who) => h('p', { className: 'mb-4 text-sm text-muted-foreground', dataset: { who }, text: WHO[who] });
/** The empty state of a fund of those payroll sends, before it sent anything. */
export const NOBODY_YET = { icon: 'database', title: 'Nobody Is Due Yet', text: 'Payroll has sent no contribution for this fund up to this month, so nothing is expected of anyone.' };

export const monthPill = (status) => pill(...MONTH_STATUS[status]);
