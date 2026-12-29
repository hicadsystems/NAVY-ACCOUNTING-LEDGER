/*
 * My Profile (account.profile): the signed-in person's own account, from the account menu. The photo, phone and
 * e-mail, the member record the account is linked to, password, two-step sign-in and recovery codes, light or dark, and where they are signed in. Every
 * signed-in person opens it; the server only ever acts on the account of the session.
 *
 *   mountProfile(outlet, { info })      (the page's `view` in core/nav.js)
 *
 * Phones: one column; the sessions are cards.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { currentTheme, setTheme, onThemeChange } from '../core/theme.js';
import { icon } from '../core/icons.js';
import { cx, h, fill } from '../ui/html.js';
import { CARD, TH } from '../ui/classes.js';
import { pageHeader } from '../ui/page-header.js';
import { card } from '../ui/card.js';
import { avatar } from '../ui/avatar.js';
import { pill } from '../ui/pill.js';
import { pager } from '../ui/pager.js';
import { button, buttonClass } from '../ui/button.js';
import { field, textInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { toast } from '../ui/toast.js';
import { confirmIdentity } from '../shell/confirm-identity.js';
import { openChangePassword } from '../shell/password.js';
import { getUser, updateUser } from '../shell/session.js';
import { openPhotoUpload } from './profile-photo.js';
import { notSent, refreshedLine } from './members-common.js';
import { stamp, dateOnly } from './admin-common.js';

const failed = (err, fallback) => toast(err.message || fallback, 'error');

export async function mountProfile(outlet, { info } = {}) {
  const me = (await api.get('/api/profile')).data;

  // ---- the photo, and who this is
  const who = h('div', { className: 'flex flex-col items-center gap-3 p-5 text-center', dataset: { panel: 'photo' } });
  function drawWho() {
    fill(who, [
      avatar({ name: me.fullName, initials: me.initials, src: me.photo, size: '3xl' }),
      h('div', { className: 'min-w-0 max-w-full' }, [
        h('div', { className: 'break-words text-xl font-semibold leading-tight', text: me.fullName }),
        h('div', { className: 'break-words text-sm text-muted-foreground', text: me.username }),
        h('div', { className: 'mt-1.5 flex justify-center' }, pill(me.role, (getUser() || {}).fullAccess ? 'warning' : 'info')),
      ]),
      h('div', { className: 'flex w-full flex-wrap justify-center gap-2' }, [
        button({ label: me.photo ? 'Change Photo' : 'Upload Photo', icon: 'upload', variant: 'primary', onClick: () => openPhotoUpload(photoChanged) }),
        me.photo ? button({ label: 'Remove Photo', icon: 'trash-2', variant: 'outline', onClick: removePhoto }) : null,
      ]),
    ]);
  }
  function photoChanged(photo) {
    me.photo = photo;
    updateUser({ photo });
    drawWho();
  }
  async function removePhoto() {
    const ok = await confirmDialog({ title: 'Remove Photo', message: 'Remove your photo? Your initials are shown instead.', confirmLabel: 'Remove', danger: true });
    if (!ok) return;
    try {
      await api.del('/api/profile/photo');
      photoChanged(null);
      toast('Photo removed.');
    } catch (err) {
      failed(err, 'Could not remove the photo.');
    }
  }

  // ---- phone and e-mail
  const phone = textInput({ name: 'phone', type: 'tel', value: me.phone, maxlength: 30, autocomplete: 'tel' });
  const email = textInput({ name: 'email', type: 'email', value: me.email, maxlength: 150, autocomplete: 'email' });
  const save = button({ label: 'Save', icon: 'check', variant: 'primary', type: 'submit' });
  const contact = h('form', { className: 'grid grid-cols-2 gap-4 phone:grid-cols-1', novalidate: true }, [
    field({ label: 'Phone', control: phone }),
    field({ label: 'E-mail', control: email, hint: 'Forgot Password sends its code here.' }),
    h('div', { className: 'col-span-2 flex justify-end phone:col-span-1' }, save),
  ]);
  contact.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(contact);
    const body = { phone: phone.value.trim(), email: email.value.trim() };
    if (body.email !== me.email) {
      const ok = await confirmIdentity({
        reason: `Change the e-mail of this account to ${body.email || 'none'}. Codes for a forgotten password go there.`,
        confirmLabel: 'Change E-mail',
      });
      if (!ok) return;
    }
    save.disabled = true;
    try {
      await api.put('/api/profile/contact', body);
      Object.assign(me, body);
      phone.value = body.phone;
      email.value = body.email;
      toast('Saved.');
    } catch (err) {
      if (err.fields) setFieldErrors(contact, err.fields);
      else failed(err, 'Could not save.');
    } finally {
      save.disabled = false;
    }
  });

  // ---- the member this account is linked to: payroll's record, to read
  function memberBody() {
    const m = me.member;
    if (!m) return h('p', { className: 'text-sm text-muted-foreground', text: 'No member is linked to this account. An administrator links one on Manage Users.' });
    const said = (key, value) => (m.notSent.includes(key) ? notSent() : value);
    return [
      facts([
        ['Service Number', m.serviceNumber], ['Name', m.name], ['Rank', m.rank], ['Class', m.class], ['Date Joined', said('joinedOn', formatDisplayDate(m.joinedOn))], ['Location', said('location', m.location)],
        ['Bank Name', said('bankCode', m.bank)], ['Account Number', said('bankAccount', m.accountNumber)],
      ]),
      h('div', { className: 'mt-3 flex flex-wrap items-center justify-between gap-2' }, [refreshedLine(m.refreshed), can('members.register') ? button({ label: 'Open My Record', icon: 'users', href: `#members/${m.id}` }) : null]),
    ];
  }

  // ---- password, two-step sign-in, recovery codes
  const line = (title, sub, action) => h('div', { className: 'flex flex-wrap items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0' }, [
    h('div', { className: 'min-w-0 flex-1' }, [
      h('b', { className: 'block text-sm font-semibold', text: title }),
      h('span', { className: 'block text-xs text-muted-foreground' }, sub),
    ]),
    action,
  ]);
  const twoStepText = h('span');
  const codesText = h('span');
  function drawSecurity() {
    twoStepText.textContent = `On${me.twoStepSince ? ` since ${dateOnly(me.twoStepSince)}` : ''}. It cannot be turned off.`;
    codesText.textContent = `${me.recoveryCodesLeft} of ${me.recoveryCodes} not used. One signs you in if you lose your phone.`;
  }
  const security = h('div', {}, [
    line('Password', 'Used with your authenticator code to sign in.', button({
      label: 'Change Password',
      icon: 'key-round',
      // a new password signs out the other devices, so the list below is read again
      onClick: async () => { if (await openChangePassword()) loadSessions(1); },
    })),
    line('Two-Step Sign-In', twoStepText, button({ label: 'Set Up Again', icon: 'shield-check', onClick: setUpAgain })),
    line('Recovery Codes', codesText, button({ label: 'Make New Codes', icon: 'refresh-cw', onClick: makeCodes })),
  ]);

  async function setUpAgain() {
    if (!(await confirmIdentity({ reason: 'Set up two-step sign-in again, for a new phone.', confirmLabel: 'Continue' }))) return;
    let enrolment;
    try {
      enrolment = (await api.post('/api/profile/two-step/start')).data;
    } catch (err) {
      failed(err, 'Could not start the set-up.');
      return;
    }
    const code = textInput({ name: 'code', inputmode: 'numeric', maxlength: 6, autocomplete: 'one-time-code', placeholder: '6 digits' });
    const form = h('form', { className: 'space-y-3 text-center', novalidate: true, autocomplete: 'off' }, [
      h('p', { className: 'text-sm', text: 'Scan this with your authenticator app, then enter the 6 digits it shows. The old phone stops working when you do.' }),
      h('img', { src: enrolment.qr, alt: 'QR code for your authenticator app', className: 'mx-auto h-44 w-44 rounded-card bg-paper p-1' }),
      h('p', { className: 'text-xs text-muted-foreground' }, ['Or type this key: ', h('span', { className: 'break-words font-mono', dataset: { key: '' }, text: enrolment.key })]),
      h('div', { className: 'text-left' }, field({ label: 'Code from Your Authenticator App', control: code })),
    ]);
    const dlg = openDialog({ title: 'Set Up Two-Step Sign-In', size: 'sm', body: form, initialFocus: code });
    const turnOn = button({ label: 'Turn On', icon: 'shield-check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }), turnOn]);
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      clearFieldErrors(form);
      if (!/^\d{6}$/.test(code.value.replace(/\s+/g, ''))) {
        setFieldErrors(form, { code: 'Enter the 6 digits from the app.' });
        return;
      }
      turnOn.disabled = true;
      try {
        await api.post('/api/profile/two-step/confirm', { code: code.value });
        dlg.close();
        toast('Two-step sign-in is set up on your new phone.');
      } catch (err) {
        turnOn.disabled = false;
        if (err.fields) setFieldErrors(form, err.fields);
        else failed(err, 'Could not turn it on.');
      }
    }
  }

  async function makeCodes() {
    if (!(await confirmIdentity({ reason: `Make ${me.recoveryCodes} new recovery codes. The old ones stop working.`, confirmLabel: 'Make New Codes' }))) return;
    let codes;
    try {
      codes = (await api.post('/api/profile/recovery-codes')).data.recoveryCodes;
    } catch (err) {
      failed(err, 'Could not make new codes.');
      return;
    }
    me.recoveryCodesLeft = codes.length;
    drawSecurity();
    // shown once: Esc or a tap beside it must not lose them
    const copy = button({
      label: 'Copy Codes',
      icon: 'copy',
      onClick: async () => {
        try {
          await navigator.clipboard.writeText(codes.join('\n'));
          toast('Copied.');
        } catch (_) {
          toast('Could not copy. Write the codes down.', 'error');
        }
      },
    });
    const dlg = openDialog({
      title: 'Your New Recovery Codes',
      size: 'sm',
      dismissible: false,
      initialFocus: copy,
      body: h('div', { className: 'space-y-3' }, [
        h('div', { className: 'flex items-start gap-2 rounded-card bg-warning-soft px-4 py-3 text-sm text-warning', role: 'note' }, [
          icon('triangle-alert', 'icon mt-0.5 flex-none'),
          h('span', { text: 'Save these now: they are not shown again.' }),
        ]),
        h('ul', { className: 'grid grid-cols-2 gap-2 text-center font-mono text-sm', dataset: { codes: '' } }, codes.map((c) => h('li', { className: 'rounded-ctl border border-border bg-subtle py-1.5', text: c }))),
      ]),
    });
    dlg.setFooter([
      copy,
      button({ label: 'I Have Saved Them', icon: 'check', variant: 'primary', onClick: () => { dlg.close(); toast('New recovery codes made.'); } }),
    ]);
  }

  // ---- light or dark
  const modes = [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']].map(([key, label, name]) => h('button', {
    type: 'button',
    dataset: { mode: key },
    onClick: () => setTheme(key),
  }, [icon(name), label]));
  function drawModes() {
    modes.forEach((b) => {
      const on = b.dataset.mode === currentTheme();
      b.setAttribute('aria-pressed', String(on));
      b.className = cx('inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium phone:h-tap', on ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground');
    });
  }
  const stopTheme = onThemeChange(drawModes);

  // ---- where I am signed in
  const sessionsBox = h('div');
  const endOthers = h('button', { type: 'button', className: cx(buttonClass('ghost'), 'hidden'), text: 'Sign Out All Others' });
  const pages = pager({ onPage: (n) => loadSessions(n) });
  let page = 1;

  const lastUsed = (s) => (s.current ? 'Now' : stamp(s.lastUsedAt));
  const out = (s) => (s.current
    ? pill('This Device', 'success')
    : h('button', {
      type: 'button',
      className: buttonClass('ghost'),
      dataset: { end: '' },
      onClick: () => endOne(s),
    }, [icon('log-out'), 'Sign Out']));

  function drawSessions(rows, meta) {
    const table = h('table', { className: 'w-full text-sm' }, [
      h('thead', { className: 'bg-subtle' }, h('tr', {}, ['Device', 'Signed In', 'Last Used', ''].map((t) => h('th', { className: TH, scope: 'col', text: t }, t ? [] : h('span', { className: 'sr-only', text: 'Sign Out' }))))),
      h('tbody', {}, rows.map((s) => h('tr', { className: 'border-t border-border', dataset: { session: s.current ? 'current' : 'other' } }, [
        h('td', { className: 'px-4 py-2.5 font-medium', text: s.device }),
        h('td', { className: 'px-4 py-2.5 text-muted-foreground', text: stamp(s.signedInAt) }),
        h('td', { className: 'px-4 py-2.5 text-muted-foreground', text: lastUsed(s) }),
        h('td', { className: 'px-4 py-1.5 text-right' }, out(s)),
      ]))),
    ]);
    const cards = rows.map((s) => h('div', { className: cx(CARD, 'p-3'), dataset: { session: s.current ? 'current' : 'other' } }, [
      h('b', { className: 'block text-sm font-semibold', text: s.device }),
      h('span', { className: 'block text-xs text-muted-foreground', text: `Signed in ${stamp(s.signedInAt)}` }),
      h('div', { className: 'mt-2 flex items-center justify-between gap-2' }, [
        h('span', { className: 'text-xs text-muted-foreground', text: `Last used: ${s.current ? 'now' : stamp(s.lastUsedAt)}` }),
        out(s),
      ]),
    ]));
    pages.update(meta);
    fill(sessionsBox, [
      h('div', { className: 'overflow-x-auto phone:hidden' }, table),
      h('div', { className: 'space-y-2 p-3 desk:hidden' }, cards),
      meta.totalPages > 1 ? pages : null,
    ]);
    endOthers.classList.toggle('hidden', meta.total < 2);
  }

  async function loadSessions(n = page) {
    try {
      const res = await api.get(`/api/profile/sessions?page=${n}`);
      page = res.meta.page;
      drawSessions(res.data, res.meta);
    } catch (err) {
      fill(sessionsBox, emptyState({ icon: 'wifi-off', title: 'Could Not Load the List', text: err.message || 'Try again in a moment.' }));
    }
  }

  async function endOne(s) {
    const ok = await confirmDialog({
      title: 'Sign Out That Device',
      message: `Sign out ${s.device}, signed in ${stamp(s.signedInAt)}?`,
      confirmLabel: 'Sign Out',
      danger: true,
      icon: 'log-out',
    });
    if (!ok) return;
    try {
      await api.post(`/api/profile/sessions/${encodeURIComponent(s.ref)}/end`);
      toast('Signed out on that device.');
    } catch (err) {
      failed(err, 'Could not sign it out.');
    }
    loadSessions();
  }

  endOthers.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Sign Out All Others', message: 'Sign out every device but this one?', confirmLabel: 'Sign Out', danger: true, icon: 'log-out' });
    if (!ok) return;
    try {
      await api.post('/api/profile/sessions/end-others');
      toast('Signed out on every other device.');
    } catch (err) {
      failed(err, 'Could not sign them out.');
    }
    loadSessions(1);
  });

  const panel = (name, options) => {
    const node = card(options);
    node.dataset.panel = name;
    return node;
  };

  drawWho();
  drawSecurity();
  drawModes();
  fill(sessionsBox, h('div', { className: 'flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground' }, [icon('loader-circle', 'icon animate-spin'), 'Loading']));
  outlet.replaceChildren(
    pageHeader({ title: info ? info.title : 'My Profile', subtitle: info ? info.subtitle : '' }),
    h('div', { className: 'grid grid-cols-3 items-start gap-4 phone:grid-cols-1' }, [
      h('section', { className: cx(CARD, 'overflow-hidden') }, who),
      h('div', { className: 'col-span-2 min-w-0 space-y-4 phone:col-span-1' }, [
        panel('contact', { title: 'My Contact Details', body: contact }),
        panel('member', { title: 'My Member Record', body: memberBody() }),
        panel('security', { title: 'Sign-In and Security', body: security }),
        panel('appearance', { title: 'Light or Dark', body: h('div', { className: 'flex max-w-xs gap-1 rounded-ctl bg-muted p-1' }, modes) }),
        panel('sessions', { title: 'Where I Am Signed In', actions: [endOthers], body: sessionsBox, padded: false }),
      ]),
    ]),
  );
  loadSessions(1);
  return stopTheme;
}
