/*
 * leave: asks before what is unfinished is left (core/unfinished.js): the fund, the page (core/router.js), the session.
 *
 *   if (!(await mayLeave({ label }))) return;            the whole page: nothing is asked when nothing is unfinished
 *     label   what leaving is, on the button ('Change Fund Anyway')
 *   await mayClose(panel)                                 one dialog, closed by Esc, its X or a press beside it
 *
 * Resolves true to go on. Same on a phone, as a sheet.
 */
import { h } from './html.js';
import { confirmDialog } from './confirm.js';
import { typedIn, unfinished } from '../core/unfinished.js';

const LINES = {
  typed: 'What you typed on this page is not saved. It will be lost.',
  saving: 'Something is still being saved or checked. It may still go through, but you will not see the result here.',
  file: 'A file is still being prepared. Wait for it if you need it.',
};

export async function mayLeave({ label = 'Leave Anyway', icon = 'refresh-cw' } = {}) {
  const now = unfinished();
  const lines = Object.keys(LINES).filter((k) => now[k]).map((k) => LINES[k]);
  if (!lines.length) return true;
  return confirmDialog({
    title: 'This Page Is Not Finished',
    message: h('div', { className: 'space-y-2 text-sm leading-relaxed', dataset: { unfinished: '' } }, lines.map((text) => h('p', { text }))),
    confirmLabel: label, cancelLabel: 'Stay on This Page', danger: true, icon,
  });
}

export async function mayClose(panel) {
  if (!typedIn(panel)) return true;
  return confirmDialog({
    title: 'Close Without Saving', message: unfinished(panel).saving ? LINES.saving : 'What you typed is not saved.',
    confirmLabel: 'Close Without Saving', cancelLabel: 'Go On Typing', danger: true, icon: 'x',
  });
}
