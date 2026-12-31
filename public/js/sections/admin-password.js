/*
 * admin-password (admin.password): Manage Password. An administrator finds an account by its user name
 * and resets its password: a random one-time password is made and shown once, the person's sessions end
 * now, and they must choose a new password at next sign-in. (A person with an e-mail address on their
 * account can also use Forgot Password on the sign-in page.) For a lost phone it resets the account's
 * two-step sign-in (Reset 2FA), and it unlocks an account locked by failed sign-ins (with admin.users edit).
 *
 *   mountAdminPassword(outlet, { info })      (the page's `view` in core/nav.js)
 *
 * Needs admin.password view to open and edit to reset. Nobody resets their own password or 2FA here: the
 * password is Change Password in the account menu, and another administrator resets your 2FA. Only an
 * administrator resets an administrator's account, and nobody else resets or unlocks one whose role holds a privilege
 * their own role lacks (the account's mayChange).
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { icon } from '../core/icons.js';
import { getUser } from '../shell/session.js';
import { h } from '../ui/html.js';
import { pageHeader } from '../ui/page-header.js';
import { card } from '../ui/card.js';
import { button } from '../ui/button.js';
import { facts } from '../ui/facts.js';
import { field, textInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { confirmDialog } from '../ui/confirm.js';
import { toast } from '../ui/toast.js';
import {
  accountHead, showOneTimePassword, stamp, twoFactorText, lockedUntil, resetTwoFactor, unlockAccount, outOfReach,
} from './admin-common.js';

export function mountAdminPassword(outlet, { info } = {}) {
  const canReset = can('admin.password', 'edit');
  const canUnlock = can('admin.users', 'edit');
  const me = getUser() || {};

  const input = textInput({ name: 'q', maxlength: 50, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const find = button({ label: 'Find', icon: 'search', variant: 'primary', type: 'submit' });
  const form = h('form', { className: 'flex items-start gap-2', dataset: { lookup: '' }, novalidate: true, autocomplete: 'off' }, [
    field({ label: 'User Name', control: input, className: 'min-w-0 flex-1' }),
    h('div', { className: 'pt-6' }, find),
  ]);
  const result = h('div', { className: 'mt-5 border-t border-border/70 pt-5', dataset: { result: '' }, 'aria-live': 'polite' });
  result.hidden = true;

  const notice = h('div', { className: 'space-y-3 text-sm' }, [
    h('p', { className: 'text-muted-foreground', text: 'Use this when someone cannot sign in because they forgot their password.' }),
    h('ul', { className: 'space-y-2.5' }, [
      'A one-time password is made and shown to you once. It is kept nowhere.',
      'The person’s sessions end now.',
      'At their next sign-in they choose their own password before anything else opens.',
      'Their two-step sign-in stays. For a lost phone, use Reset 2FA: they set it up again at their next sign-in.',
    ].map((t) => h('li', { className: 'flex items-start gap-2.5' }, [
      h('span', { className: 'mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-success-soft text-success' }, icon('check', 'icon h-3 w-3')),
      t,
    ]))),
  ]);

  outlet.replaceChildren(
    pageHeader({ title: info ? info.title : 'Manage Password', subtitle: info ? info.subtitle : '' }),
    h('div', { className: 'grid grid-cols-5 gap-4 phone:grid-cols-1' }, [
      card({ className: 'col-span-3 phone:col-span-1', body: [form, result] }),
      card({ title: 'How a Reset Works', className: 'col-span-2 self-start phone:col-span-1', body: notice }),
    ])
  );

  // a result belongs to the name it was asked for: typing another one puts it away
  input.addEventListener('input', () => { result.hidden = true; clearFieldErrors(form); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    result.hidden = true;
    const wanted = input.value.trim();
    try {
      const res = await api.get(`/api/users/lookup?q=${encodeURIComponent(wanted)}`);
      if (input.value.trim() === wanted) showAccount(res.data);
    } catch (err) {
      if (input.value.trim() !== wanted) return;
      setFieldErrors(form, err.fields || { q: err.message || 'Could not find the account.' });
    }
  });

  function showAccount(u) {
    const isSelf = u.id === me.id;
    let why = null;
    const reach = u.mayChange;
    if (!reach) why = outOfReach(u);
    else if (!canReset) why = 'You may look accounts up but not reset passwords.';
    else if (isSelf) why = 'This is your own account. Use Change Password in the account menu.';
    else if (!u.isActive) why = 'This account is deactivated. Reactivate it in Manage Users before resetting its password.';
    const resetBtn = button({ label: 'Reset Password', icon: 'key-round', variant: 'primary', disabled: !!why, onClick: () => reset(u) });
    const locked = lockedUntil(u);
    const after = (changed) => { if (changed) showAccount(changed); };
    const others = [
      locked && canUnlock && reach ? button({ label: 'Unlock', icon: 'lock-keyhole-open', variant: 'outline', onClick: async () => after(await unlockAccount(u)) }) : null,
      !why && u.twoFactorEnabled ? button({ label: 'Reset 2FA', icon: 'shield-check', variant: 'outline', onClick: async () => after(await resetTwoFactor(u)) }) : null,
    ];
    result.replaceChildren(...[
      accountHead(u),
      h('div', { className: 'mt-4' }, facts([
        ...(locked ? [['Locked Until', locked]] : []),
        ['Role', u.role],
        ['Last Sign In', stamp(u.lastLoginAt)],
        ['Password', u.mustChangePassword ? 'Must be chosen at next sign-in' : 'Chosen by the person'],
        ['Two-Step Sign-In', twoFactorText(u)],
      ])),
      why ? h('p', { className: 'mt-4 rounded-card bg-info-soft px-4 py-3 text-sm text-info', role: 'note', text: why }) : null,
      h('div', { className: 'mt-4 flex flex-wrap justify-end gap-2 phone:flex-col-reverse' }, [...others, resetBtn]),
    ].filter(Boolean));
    result.hidden = false;
  }

  async function reset(u) {
    const ok = await confirmDialog({
      title: 'Reset Password',
      message: `Reset the password of ${u.fullName} (${u.username})? A one-time password is made, their sessions end now, and they choose a new password at next sign-in.`,
      confirmLabel: 'Reset Password',
      icon: 'key-round',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.post(`/api/users/${u.id}/reset-password`);
      showAccount(res.data.user);
      await showOneTimePassword({ title: 'Password Reset', username: u.username, password: res.data.oneTimePassword });
    } catch (err) {
      toast(err.message || 'Could not reset the password.', 'error');
    }
  }
}
