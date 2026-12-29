/*
 * admin-users (admin.users): Manage Users. Search and filter the accounts (by role and by active
 * state), 25 a page from the server; a row opens the account in a dialog (a bottom sheet on a phone)
 * with its full details and, with the grants, Edit, Reset Password, Reset 2FA, Unlock and Deactivate or
 * Reactivate. Only an administrator changes an administrator's account or gives the Administrator role, and nobody else
 * changes an account, or gives a role, holding a privilege their own role lacks: the server says which (mayChange,
 * givable), and neither is offered.
 * An administrator may link an account to a member of Personnel, one account each: the name is then the member's.
 * Add User and Edit User are a dialog too. A new account gets a random one-time password, shown once.
 * Nothing is deleted: an account is deactivated, which ends its sessions.
 *
 *   mountAdminUsers(outlet, { info })      (the page's `view` in core/nav.js)
 *
 * Buttons show only with the grant: Add, Edit and Unlock (admin.users), Reset Password and Reset 2FA (admin.password edit).
 * The server refuses the rest: nobody deactivates or changes the role of their own account, and the
 * last active administrator cannot be deactivated or moved to another role.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { getUser } from '../shell/session.js';
import { h } from '../ui/html.js';
import { pageHeader } from '../ui/page-header.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { avatar } from '../ui/avatar.js';
import { button } from '../ui/button.js';
import { pill } from '../ui/pill.js';
import { facts } from '../ui/facts.js';
import { field, textInput, selectInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { toast } from '../ui/toast.js';
import { memberSelect } from './members-common.js';
import {
  accountHead, rowTooltip, showOneTimePassword, stamp, dateOnly, statusPill, twoFactorText, lockedUntil, resetTwoFactor, unlockAccount, outOfReach,
} from './admin-common.js';

export async function mountAdminUsers(outlet, { info, intent = null } = {}) {
  const allow = { add: can('admin.users', 'add'), edit: can('admin.users', 'edit'), reset: can('admin.password', 'edit') };
  const me = getUser() || {};
  const meta = (await api.get('/api/users/meta')).data;
  // the roles this person may give (the Administrator role is an administrator's to give)
  const givable = meta.roles.filter((r) => r.givable);

  const addBtn = allow.add ? button({ label: 'Add User', icon: 'user-plus', variant: 'primary', onClick: () => openForm(null) }) : null;
  const header = pageHeader({ title: info ? info.title : 'Manage Users', subtitle: info ? info.subtitle : '', actions: addBtn ? [addBtn] : null });

  const tb = toolbar({
    search: { placeholder: 'Search accounts', name: 'q' },
    filters: [
      { name: 'roleId', label: 'Role', options: meta.roles.map((r) => ({ value: r.id, label: r.name })), placeholder: 'All Roles', width: 'w-52' },
      { name: 'active', label: 'Status', options: [{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }], placeholder: 'All Accounts', width: 'w-44' },
    ],
    noun: ['account', 'accounts'],
    onChange: () => lv.reload({ resetPage: true }),
  });

  const lv = listView({
    columns: [
      { key: 'username', label: 'User Name', className: 'font-semibold text-foreground' },
      {
        key: 'fullName',
        label: 'Name',
        render: (u) => h('span', { className: 'inline-flex items-center gap-2' }, [
          avatar({ name: u.fullName, initials: u.initials, src: u.photo, size: 'xs', className: 'shadow-none ring-0' }),
          h('span', { text: u.fullName }),
        ]),
      },
      { key: 'role', label: 'Role', render: (u) => pill(u.role, u.fullAccess ? 'warning' : 'info') },
      { key: 'isActive', label: 'Status', render: (u) => statusPill(u.isActive) },
    ],
    load: ({ page }) => {
      const v = tb.values();
      const qs = new URLSearchParams({ page: String(page) });
      if (v.q) qs.set('q', v.q);
      if (v.roleId) qs.set('roleId', v.roleId);
      if (v.active) qs.set('active', v.active);
      return api.get(`/api/users?${qs}`);
    },
    onPick: (u) => openAccount(u),
    card: {
      avatarNode: (u) => avatar({ name: u.fullName, initials: u.initials, src: u.photo, size: 'md' }),
      title: (u) => u.fullName,
      subtitle: (u) => `${u.username} · ${u.role}`,
      aside: (u) => statusPill(u.isActive),
    },
    empty: { icon: 'users', title: 'No Accounts Found', text: 'Change the search or the filters.' },
    onLoaded: ({ meta: m }) => tb.setCount(m.total),
  });
  rowTooltip(lv.el);
  outlet.replaceChildren(header, tb.el, lv.el);
  // Search Screens: Add User opens its form
  if (intent && intent.open && allow.add) openForm(null);
  // a member's record opens the account linked to it
  if (intent && intent.find) {
    const found = (await api.get(`/api/users?q=${encodeURIComponent(intent.find)}`)).data.find((u) => u.username === intent.find);
    if (found) openAccount(found);
  }

  // ---- the account's dialog
  function openAccount(u) {
    const isSelf = u.id === me.id;
    // an administrator's account, or one whose role holds more than yours, is not yours to change
    const reach = u.mayChange;
    const locked = lockedUntil(u);
    const rows = [
      ['Personnel', u.member ? `${u.member.serviceNumber} · ${u.member.name}` : 'Not linked'],
      ['Role', u.role],
      ['Email', u.email],
      ['Phone', u.phone],
      ['Last Sign In', stamp(u.lastLoginAt)],
      ['Password', u.mustChangePassword ? 'Must be chosen at next sign-in' : (u.passwordChangedAt ? `Chosen ${dateOnly(u.passwordChangedAt)}` : 'Chosen by the person')],
      ['Two-Step Sign-In', twoFactorText(u)],
      ['Created', dateOnly(u.createdAt)],
    ];
    if (locked) rows.unshift(['Locked Until', locked]);
    const body = h('div', { className: 'space-y-4' }, [
      accountHead(u),
      facts(rows),
      isSelf ? h('p', { className: 'rounded-card bg-info-soft px-4 py-3 text-sm text-info', role: 'note', text: 'This is your own account: you cannot deactivate it or change its role.' }) : null,
      reach ? null : h('p', { className: 'rounded-card bg-info-soft px-4 py-3 text-sm text-info', role: 'note', text: outOfReach(u) }),
    ]);
    const dlg = openDialog({ title: 'Account', size: 'md', body });
    const actions = [];
    // what was done shows in a fresh dialog for the account
    const again = (changed) => {
      if (!changed) return;
      dlg.close();
      lv.reload();
      openAccount(changed);
    };
    if (allow.edit && reach && locked) {
      actions.push(button({ label: 'Unlock', icon: 'lock-keyhole-open', variant: 'outline', onClick: async () => again(await unlockAccount(u)) }));
    }
    if (allow.edit && reach && !isSelf) {
      actions.push(u.isActive
        ? button({ label: 'Deactivate', icon: 'lock-keyhole', variant: 'outline', className: 'text-destructive', onClick: () => deactivate(u, dlg) })
        : button({ label: 'Reactivate', icon: 'lock-keyhole-open', variant: 'outline', onClick: () => reactivate(u, dlg) }));
    }
    if (allow.reset && reach && !isSelf && u.isActive) {
      if (u.twoFactorEnabled) actions.push(button({ label: 'Reset 2FA', icon: 'shield-check', variant: 'outline', onClick: async () => again(await resetTwoFactor(u)) }));
      actions.push(button({ label: 'Reset Password', icon: 'key-round', variant: 'blue', onClick: () => reset(u, dlg) }));
    }
    if (allow.edit && reach) actions.push(button({ label: 'Edit', icon: 'pencil', variant: 'primary', onClick: () => { dlg.close(); openForm(u); } }));
    else actions.push(button({ label: 'Close', variant: 'outline', onClick: () => dlg.close() }));
    dlg.setFooter(actions);
  }

  async function deactivate(u, dlg) {
    const ok = await confirmDialog({
      title: 'Deactivate Account',
      message: `Deactivate ${u.fullName} (${u.username})? Their sessions end now and they cannot sign in until the account is reactivated. Nothing is deleted.`,
      confirmLabel: 'Deactivate',
      icon: 'lock-keyhole',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.post(`/api/users/${u.id}/deactivate`);
      dlg.close();
      toast(`${u.username} deactivated.`);
      lv.reload();
    } catch (err) {
      toast(err.message || 'Could not deactivate the account.', 'error');
    }
  }

  async function reactivate(u, dlg) {
    const ok = await confirmDialog({
      title: 'Reactivate Account',
      message: `Reactivate ${u.fullName} (${u.username})? They can sign in again with their current password.`,
      confirmLabel: 'Reactivate',
      icon: 'lock-keyhole-open',
    });
    if (!ok) return;
    try {
      await api.post(`/api/users/${u.id}/reactivate`);
      dlg.close();
      toast(`${u.username} reactivated.`);
      lv.reload();
    } catch (err) {
      toast(err.message || 'Could not reactivate the account.', 'error');
    }
  }

  async function reset(u, dlg) {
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
      dlg.close();
      lv.reload();
      await showOneTimePassword({ title: 'Password Reset', username: u.username, password: res.data.oneTimePassword });
    } catch (err) {
      toast(err.message || 'Could not reset the password.', 'error');
    }
  }

  // ---- Add User (u null) and Edit
  function openForm(u) {
    const isSelf = !!u && u.id === me.id;
    // the user name is chosen once, when the account is added
    const userName = u
      ? field({ label: 'User Name', control: h('div', { className: 'rounded-ctl border border-border bg-subtle px-3 py-2 text-sm font-semibold', text: u.username }), hint: 'The user name cannot be changed.' })
      : field({ label: 'User Name *', control: textInput({ name: 'username', maxlength: 50, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }), hint: 'What the person types to sign in: letters, digits, dots, hyphens or underscores.' });
    // linked to a member, the account takes the member's name, and every refresh keeps it
    const fullName = textInput({ name: 'fullName', value: u ? u.fullName : '', maxlength: 150, autocomplete: 'off', disabled: !!(u && u.member) });
    const linked = u ? u.member : null;
    const pick = me.fullAccess ? memberSelect({ name: 'memberId', label: 'Personnel', value: linked, onPick: named }) : null;
    function named(m) {
      if (m) fullName.value = m.name;
      fullName.disabled = !!m;
    }
    const unlink = button({ label: 'Take Off', variant: 'ghost', icon: 'x', onClick: () => { pick.set(null); named(null); } });
    const personnel = pick
      ? field({ label: 'Personnel', optional: true, control: h('div', { className: 'flex items-center gap-1' }, [h('div', { className: 'min-w-0 flex-1' }, pick.el), unlink]), hint: 'The member this account belongs to. The name is then the member’s.' })
      : field({ label: 'Personnel', control: h('div', { className: 'rounded-ctl border border-border bg-subtle px-3 py-2 text-sm', text: linked ? `${linked.serviceNumber} · ${linked.name}` : 'Not linked' }), hint: 'An administrator links an account to a member.' });
    // the old form's boxes in its order: email, user name, full name, the person, role; the phone is new
    const form = h('form', { className: 'grid grid-cols-2 gap-4 phone:grid-cols-1', novalidate: true, autocomplete: 'off' }, [
      field({ label: 'Email', optional: true, control: textInput({ name: 'email', type: 'email', value: u ? u.email || '' : '', maxlength: 150 }), hint: 'Forgot Password sends its code here.' }),
      userName,
      field({ label: 'Full Name *', control: fullName }),
      personnel,
      field({
        label: 'Role *',
        control: selectInput({ name: 'roleId', options: (isSelf ? meta.roles : givable).map((r) => ({ value: r.id, label: r.name })), value: u ? u.roleId : '', disabled: isSelf }),
        hint: isSelf ? 'You cannot change the role of your own account.' : '',
      }),
      field({ label: 'Phone', optional: true, control: textInput({ name: 'phone', type: 'tel', value: u ? u.phone || '' : '', maxlength: 30 }) }),
      u ? null : h('div', { className: 'col-span-2 flex items-start gap-2 rounded-card bg-info-soft px-4 py-3 text-sm text-info phone:col-span-1', role: 'note' }, [
        'A one-time password is shown once the account is saved. The person chooses their own at first sign-in.',
      ]),
    ]);
    const dlg = openDialog({ title: u ? 'Edit User' : 'Add User', size: 'lg', body: form, initialFocus: u ? undefined : 'input[name="email"]' });
    const save = button({ label: u ? 'Save' : 'Add User', icon: 'check', variant: 'primary', onClick: () => submit() });
    dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }), save]);
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

    const val = (name) => {
      const el = form.querySelector(`[name="${name}"]`);
      return el ? el.value : '';
    };
    async function submit() {
      clearFieldErrors(form);
      const body = {
        username: u ? u.username : val('username'),
        fullName: val('fullName'),
        roleId: isSelf ? u.roleId : val('roleId'),
        phone: val('phone'),
        email: val('email'),
        ...(pick ? { memberId: pick.value() ? pick.value().id : null } : {}),
      };
      save.disabled = true;
      dlg.setDismissible(false);
      try {
        const res = u ? await api.put(`/api/users/${u.id}`, body) : await api.post('/api/users', body);
        dlg.setDismissible(true);
        dlg.close('saved');
        lv.reload({ resetPage: !u });
        if (u) {
          toast('Account updated.');
        } else {
          toast('Account added.');
          await showOneTimePassword({ title: 'Account Added', username: res.data.user.username, password: res.data.oneTimePassword });
        }
      } catch (err) {
        save.disabled = false;
        dlg.setDismissible(true);
        if (err.fields) setFieldErrors(form, err.fields);
        toast(err.message || 'Could not save the account.', 'error');
      }
    }
  }
}
