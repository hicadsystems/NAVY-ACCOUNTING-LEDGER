/* What the contribution screens and a member's record share: how a month's money agrees with what was due. */
import { pill } from '../ui/pill.js';

export const MONTH_STATUS = { matched: ['Matched', 'success'], short: ['Short', 'warning'], over: ['Over', 'info'], missing: ['Missing', 'error'], 'not-taken': ['Not Taken Yet', 'neutral'] };
export const monthPill = (status) => pill(...MONTH_STATUS[status]);
