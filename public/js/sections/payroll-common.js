/*
 * What the Payroll screens share: a month's state, amounts with more decimals than two (payroll keeps four), and the
 * moment of waiting while payroll is read or a month is posted.
 */
import { formatMoney } from '../core/money.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { openDialog } from '../ui/dialog.js';
import { pill } from '../ui/pill.js';
import { attempt } from './accounts-common.js';

export const MONTHS = 'payroll.months';
export const CODES = 'payroll.codes';

const STATE = {
  ready: ['Ready to Take In', 'info'], 'not-ready': ['Not Ready', 'warning'], 'not-published': ['Not Published', 'neutral'], none: ['No One in This Class', 'neutral'], 'not-looked': ['Not Looked At', 'neutral'],
  checking: ['Being Checked', 'warning'], waiting: ['Waiting for Approval', 'warning'], posted: ['Posted', 'success'], reversed: ['Reversed', 'info'],
};
const NOW = { changed: ['Changed by Payroll', 'error'], withdrawn: ['Withdrawn by Payroll', 'error'] };

/** The pills of a month: where it stands, and what is asked of it or payroll did to it since. */
export const statePills = ({ state, payrollNow = 'same', reversalAsked = false }) => [
  pill(...STATE[state]), NOW[payrollNow] && state !== 'reversed' ? pill(...NOW[payrollNow]) : null, reversalAsked && state === 'posted' ? pill('Reversal Waiting', 'warning') : null,
].filter(Boolean);

/** An amount of payroll's: as money, and as it is when it has more than two decimals. */
export function sum(value, { symbol = true } = {}) {
  if (value === null || value === undefined || value === '') return 'N/A';
  const [whole, rest = ''] = value.split('.');
  if (rest.length <= 2) return formatMoney(value, { symbol });
  return `${formatMoney(whole, { symbol }).replace(/\.00$/, '')}.${rest}`;
}
/** How much of a sum comes from where. Said of both, so that nothing from IPPIS is seen as that. */
export const parts = ({ navy, ippis }) => `Navy ${sum(navy)} · IPPIS ${sum(ippis)}`;
export const bare = (value) => sum(value, { symbol: false });

/** Runs work under a dialog that says what is going on and cannot be closed: reading or posting a whole class takes a while. */
export async function whileWaiting({ title, text, work, buttons = [] }) {
  const dlg = openDialog({ title, size: 'sm', dismissible: false, body: h('div', { className: 'flex flex-col items-center gap-3 py-6 text-center', role: 'status', dataset: { waiting: '' } }, [icon('loader-circle', 'icon h-8 w-8 animate-spin text-brand'), h('p', { className: 'text-sm', text })]) });
  try {
    return await attempt(buttons, work);
  } finally {
    dlg.close();
  }
}
