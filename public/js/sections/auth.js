/*
 * Sign In (auth.login, public/index.html): signs in, then opens the app, one step at a time:
 *
 *   signin     user name, password and the fund to work in (Forgot password? beside the password)
 *   2fa        Two-Step Check: the 6-digit code from the authenticator app, or a recovery code
 *   password   a new or reset account, step 1: the one-time password, a new one with its rules ticking, again
 *   enrol      step 2: the QR picture, the key as text with Copy, the first code
 *   codes      the ten recovery codes, shown once, with Copy, Download and "I have saved my recovery codes"
 *
 * The server decides the order: with two-step sign-in on there is no session until the code is right; a new account,
 * or one whose 2FA an administrator reset, gets a session that opens only the set-up steps, which this page finishes
 * before the app opens. A reload resumes the step the session (or the sign-in ticket) is at. The session lives in an
 * HttpOnly cookie: nothing is kept here, and a code, a key or a password is never stored.
 *
 * Already signed in goes straight to the dashboard. The eye shows or hides a password; the button at
 * the top right switches light and dark, the same setting the app uses.
 *
 * Forgot password? opens the reset in place on the sign-in card: the user name and Send Code,
 * then the e-mailed code with a new password (the rules shown as it is typed). The page says the same
 * words whether or not the user name has an account, and never shows a hint of the e-mail address. On
 * success it returns to Sign In with a toast.
 */
import '../core/pwa.js';
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { h, cx } from '../ui/html.js';
import { bindThemeButton } from '../core/theme.js';
import { toast } from '../ui/toast.js';
import { PASSWORD_RULES } from '../shell/password.js';

const $ = (id) => document.getElementById(id);

const form = $('login-form');
const usernameInput = $('username');
const passwordInput = $('password');
const errorBox = $('login-error');
const errorText = $('login-error-text');
const submitBtn = $('login-submit');
const submitText = $('login-submit-text');

const forgotForm = $('forgot-form');
const resetForm = $('reset-form');
const forgotInput = $('forgot-username');
const resetRules = $('reset-rules');

const title = $('auth-title');
const lead = $('auth-lead');
const heading = $('auth-icon');

bindThemeButton($('theme-toggle'));

const year = $('year');
if (year) year.textContent = String(new Date().getFullYear());

// ---- the screens of the card ----

const stepHost = $('step-host');
// the three forms written in index.html; every other step is drawn into step-host
const SCREENS = {
  signin: { form, icon: 'circle-user', title: 'Welcome Back', lead: 'Sign in to NAVY ACCOUNTING LEDGER.', focus: usernameInput },
  forgot: { form: forgotForm, icon: 'key-round', title: 'Forgot Password', lead: 'Enter your user name and we will e-mail you a one-time code.', focus: forgotInput },
  reset: { form: resetForm, icon: 'key-round', title: 'Reset Your Password', lead: 'Type the code from the e-mail and choose a new password.', focus: $('reset-code') },
};

let screen = 'signin';

function setHead(iconName, heading1, leadText) {
  title.textContent = heading1;
  lead.textContent = leadText;
  heading.setAttribute('href', `/assets/icons.svg#${iconName}`);
}

function show(name) {
  screen = name;
  stepHost.classList.add('hidden');
  stepHost.replaceChildren();
  Object.entries(SCREENS).forEach(([key, s]) => s.form.classList.toggle('hidden', key !== name));
  const s = SCREENS[name];
  setHead(s.icon, s.title, s.lead);
  s.focus.focus();
}

function showBox(box, msg) {
  const text = box.querySelector('[data-error-text]') || box.querySelector('span:last-child');
  text.textContent = msg;
  box.classList.remove('hidden');
  box.classList.add('flex');
}

function hideBox(box) {
  box.classList.add('hidden');
  box.classList.remove('flex');
}

function showError(msg) { showBox(errorBox, msg); }
function hideError() { hideBox(errorBox); }

/** Messages under the fields of a reset form, from the server's `fields`. */
function setFieldErrors(root, fields) {
  root.querySelectorAll('[data-field-error]').forEach((p) => {
    const msg = fields && fields[p.dataset.fieldError];
    p.textContent = msg || '';
    p.classList.toggle('hidden', !msg);
  });
}

// the eye on a password box
document.querySelectorAll('[data-password-toggle]').forEach((btn) => {
  const input = $(btn.dataset.passwordToggle);
  const label = btn.getAttribute('aria-label').replace(/^Show /, '');
  btn.addEventListener('click', () => {
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(reveal));
    btn.setAttribute('aria-label', `${reveal ? 'Hide' : 'Show'} ${label}`);
    btn.querySelector('use').setAttribute('href', `/assets/icons.svg#${reveal ? 'eye-off' : 'eye'}`);
  });
});

// ---- the fund to work in ----

const fundSelect = $('login-fund');

/** The last fund worked in is what the server opens when none is chosen, so that is the first choice offered. */
async function fillFunds() {
  try {
    const { data } = await api.get('/api/auth/funds', { skipAuthRedirect: true });
    if (!data.length) return;
    const options = [{ id: '', name: 'The Fund I Last Worked In' }, ...data];
    fundSelect.replaceChildren(...options.map((f) => h('option', { value: String(f.id), text: f.name, className: 'bg-background text-foreground' })));
    $('login-fund-row').classList.remove('hidden');
  } catch (_) {
    // sign-in works without it: the fund last worked in opens
  }
}
fillFunds();

// ---- sign in ----

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideError();

  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  if (!username || !password) {
    showError('Enter your username and password.');
    (username ? passwordInput : usernameInput).focus();
    return;
  }

  submitBtn.disabled = true;
  submitText.textContent = 'Signing In';

  try {
    const { data } = await api.post('/api/auth/login', { username, password, fundId: fundSelect.value || undefined }, { skipAuthRedirect: true });
    passwordInput.value = '';
    if (data.step === '2fa') showCodeStep(data.who);
    else await nextStep(data.step);
  } catch (err) {
    showError(messageOf(err));
    passwordInput.select();
  } finally {
    submitBtn.disabled = false;
    submitText.textContent = 'Sign In';
  }
});

// ---- the steps after the password ----

const L_INPUT = 'w-full rounded-ctl border border-login-ink/15 bg-login-ink/5 px-3 py-2.5 text-sm text-login-ink transition placeholder:text-login-ink/70 focus:border-login-dot focus:bg-login-ink/10 focus:outline-none focus:ring-4 focus:ring-login-dot/30 phone:h-tap';
const L_LABEL = 'mb-1 block text-xs font-semibold text-login-ink/80';
const L_BTN = 'inline-flex h-11 w-full items-center justify-center gap-2 rounded-ctl bg-gradient-to-r from-login-accent to-login-accent-deep px-4 text-sm font-semibold text-on-fill shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-login-dot/40 active:translate-y-0 disabled:pointer-events-none disabled:opacity-60 phone:h-tap';
const L_LINK = 'inline-flex items-center gap-1.5 rounded-ctl px-1 text-sm font-semibold text-login-link hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-login-dot/30 phone:h-tap';
const L_SMALL = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-ctl border border-login-ink/15 px-3 text-sm font-semibold hover:bg-login-ink/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-login-dot/30 phone:h-tap';
const L_NOTE = 'rounded-card border border-login-ink/10 bg-login-ink/5 px-3.5 py-2.5 text-sm text-login-ink/80';
const SETUP_RULES = [...PASSWORD_RULES, { key: 'differ', text: 'Not the one you were given', ok: (v, given) => v.length > 0 && v !== given }];
const pad = (n) => String(n).padStart(2, '0');

const enterApp = () => window.location.replace('/app.html#dashboard');

/** The message for a refused step; a locked account says when it opens again, on the person's own clock. */
function messageOf(err) {
  const seconds = err && err.code === 'ACCOUNT_LOCKED' && err.fields && Number(err.fields.retryAfterSeconds);
  if (seconds) {
    const at = new Date(Date.now() + seconds * 1000);
    const today = at.toDateString() === new Date().toDateString();
    const when = `${pad(at.getHours())}:${pad(at.getMinutes())}${today ? '' : ` on ${pad(at.getDate())}/${pad(at.getMonth() + 1)}/${at.getFullYear()}`}`;
    return `Too many failed attempts. This account is locked until ${when}. Try again then, or ask an administrator to unlock it.`;
  }
  return (err && err.message) || 'That did not work. Try again.';
}

/** A labelled field; a password gets the eye. */
function loginField(label, id, { type = 'text', attrs = {} } = {}) {
  const input = h('input', { id, name: id, type, className: cx(L_INPUT, type === 'password' && 'pr-11'), ...attrs });
  let eye = null;
  if (type === 'password') {
    eye = h('button', {
      type: 'button',
      className: 'absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-ctl text-login-ink/70 hover:text-login-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-login-dot/30 phone:w-tap',
      'aria-label': `Show ${label}`,
      'aria-pressed': 'false',
    }, icon('eye'));
    eye.addEventListener('click', () => {
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      eye.setAttribute('aria-pressed', String(reveal));
      eye.setAttribute('aria-label', `${reveal ? 'Hide' : 'Show'} ${label}`);
      eye.replaceChildren(icon(reveal ? 'eye-off' : 'eye'));
    });
  }
  return h('div', {}, [h('label', { className: L_LABEL, for: id, text: label }), h('div', { className: 'relative' }, [input, eye])]);
}

const errorLine = () => h('div', { className: 'hidden items-start gap-2 rounded-card border border-error/40 bg-error-soft px-3.5 py-2.5 text-sm font-medium text-error', role: 'alert', dataset: { stepError: '' } }, [
  icon('circle-alert', 'icon mt-0.5 flex-none'),
  h('span', { dataset: { errorText: '' } }),
]);

const submitButton = (id, iconName, label) => h('button', { id, type: 'submit', className: L_BTN }, [icon(iconName), h('span', { text: label })]);
const linkButton = (id, label, onClick) => h('button', { id, type: 'button', className: L_LINK, onClick }, label);

/** Draws one step into the card: a form whose submit runs `work`; an error shows above the fields. */
function drawStep(name, children, work) {
  screen = name;
  Object.values(SCREENS).forEach((s) => s.form.classList.add('hidden'));
  const box = errorLine();
  const stepForm = h('form', { id: `${name}-form`, className: 'space-y-4 p-6', novalidate: true, dataset: { step: name } }, [box, ...children]);
  stepForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideBox(box);
    const btn = stepForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await work(stepForm);
    } catch (err) {
      // the session or the sign-in ran out, or the account was locked: back to the start with the reason
      if (['SIGN_IN_EXPIRED', 'ACCOUNT_LOCKED', 'SESSION_LOCKED'].includes(err.code) || err.status === 401) {
        await startAgain(err.code === 'SESSION_LOCKED' ? 'The sign-in timed out. Sign in again.' : messageOf(err));
      } else {
        const fields = err.fields || {};
        showBox(box, fields.currentPassword || fields.newPassword || fields.confirmPassword || messageOf(err));
      }
    } finally {
      btn.disabled = false;
    }
  });
  stepHost.replaceChildren(stepForm);
  stepHost.classList.remove('hidden');
  const first = stepForm.querySelector('input:not([type="checkbox"])');
  if (first) first.focus();
  return { form: stepForm, fail: (message) => showBox(box, message) };
}

async function startAgain(message = '') {
  try { await api.post('/api/auth/logout', undefined, { skipAuthRedirect: true }); } catch (_) { /* ends on this side anyway */ }
  hideError();
  passwordInput.value = '';
  show('signin');
  if (message) showError(message);
}

/** The next step after a sign-in or a set-up step, as the server says. */
async function nextStep(step) {
  if (!step) { enterApp(); return; }
  const { data } = await api.get('/api/auth/me', { skipAuthRedirect: true });
  if (step === 'password') showPasswordStep(data.user);
  else await showEnrolStep(data.user);
}

function showCodeStep(who, useRecovery = false) {
  setHead('shield-check', 'Two-Step Check', useRecovery ? 'Enter one of your recovery codes. Each works once.' : 'Enter the 6-digit code from your authenticator app.');
  drawStep('code', [
    h('p', { className: 'text-sm text-login-ink/80' }, ['Signing in as ', h('b', { text: who.fullName }), ` (${who.username})`]),
    useRecovery
      ? loginField('Recovery Code', 'recovery-code', { attrs: { placeholder: 'XXXX-XXXX', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '11' } })
      : loginField('Code', 'code', { attrs: { placeholder: '6 digits', autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: '7' } }),
    submitButton('code-submit', 'shield-check', 'Verify'),
    h('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      linkButton('recovery-toggle', useRecovery ? 'Use my authenticator app' : 'Use a recovery code instead', () => showCodeStep(who, !useRecovery)),
      linkButton('code-back', 'Back to Sign In', () => startAgain()),
    ]),
    h('p', { className: L_NOTE, text: 'Lost your phone and your recovery codes? Ask an administrator to reset your 2FA; you set it up again at your next sign-in.' }),
  ], async (stepForm) => {
    const typed = stepForm.querySelector('input').value.trim();
    if (!typed) throw new Error(useRecovery ? 'Enter one of your recovery codes.' : 'Enter the 6-digit code from your authenticator app.');
    const { data } = await api.post('/api/auth/login/verify', useRecovery ? { recoveryCode: typed } : { code: typed }, { skipAuthRedirect: true });
    if (data.recoveryCodesLeft !== null && data.recoveryCodesLeft !== undefined) showRecoveryUsed(data.recoveryCodesLeft, data.step);
    else await nextStep(data.step);
  });
}

/** Signed in with a recovery code: say how many are left before the app opens. */
function showRecoveryUsed(left, step) {
  setHead('shield-check', 'Recovery Code Used', 'It cannot be used again.');
  drawStep('recovery-used', [
    h('p', { className: 'rounded-card border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-sm font-medium text-warning', role: 'status' },
      `You have ${left} recovery ${left === 1 ? 'code' : 'codes'} left.`),
    h('p', { className: L_NOTE, text: 'If you have lost your phone, ask an administrator to reset your 2FA; you then set it up again and get ten new codes.' }),
    submitButton('recovery-continue', 'chevron-right', 'Continue to the App'),
  ], () => nextStep(step));
}

function showPasswordStep(user) {
  const enrolAfter = !user.twoFactorEnabled;
  setHead('key-round', 'Choose Your Password', enrolAfter ? 'Step 1 of 2. The password you were given works once.' : 'The password you were given works once.');
  const rules = h('ul', { className: 'grid grid-cols-2 gap-1.5 text-xs', 'aria-label': 'Password rules' }, SETUP_RULES.map((r) => h('li', {
    dataset: { rule: r.key },
    className: 'flex items-center gap-1.5 text-login-ink/70',
  }, [h('span', { className: 'flex h-4 w-4 flex-none items-center justify-center rounded-full bg-login-ink/10' }, icon('check', 'icon h-2.5 w-2.5')), r.text])));
  const step = drawStep('password', [
    loginField('One-Time Password', 'setup-current', { type: 'password', attrs: { autocomplete: 'current-password' } }),
    loginField('New Password', 'setup-new', { type: 'password', attrs: { autocomplete: 'new-password' } }),
    rules,
    loginField('Confirm New Password', 'setup-confirm', { type: 'password', attrs: { autocomplete: 'new-password' } }),
    submitButton('password-submit', 'key-round', enrolAfter ? 'Set Password and Continue' : 'Set Password'),
    h('div', { className: 'text-center' }, linkButton('setup-sign-out', 'Sign Out', () => startAgain())),
  ], async () => {
    const { data } = await api.post('/api/auth/change-password', {
      currentPassword: $('setup-current').value,
      newPassword: $('setup-new').value,
      confirmPassword: $('setup-confirm').value,
    }, { skipAuthRedirect: true });
    await nextStep(data.setupStep);
  });
  step.form.addEventListener('input', () => {
    const value = $('setup-new').value;
    SETUP_RULES.forEach((r) => {
      const li = rules.querySelector(`[data-rule="${r.key}"]`);
      const ok = r.ok(value, $('setup-current').value);
      li.className = cx('flex items-center gap-1.5', ok ? 'font-medium text-login-ink' : 'text-login-ink/70');
      li.firstElementChild.className = cx('flex h-4 w-4 flex-none items-center justify-center rounded-full', ok ? 'bg-success text-on-fill' : 'bg-login-ink/10');
    });
  });
}

async function copyText(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied.`);
  } catch (_) {
    toast('Could not copy: select the text and copy it.', 'info');
  }
}

async function showEnrolStep(user) {
  let setup;
  try {
    setup = (await api.post('/api/auth/enrol/start', undefined, { skipAuthRedirect: true })).data;
  } catch (err) {
    if (err.code === 'ALREADY_ENROLLED') { enterApp(); return; }
    await startAgain(messageOf(err));
    return;
  }
  setHead('smartphone', 'Set Up Two-Step Sign-In', 'Step 2 of 2. Every account uses an authenticator app.');
  drawStep('enrol', [
    h('ol', { className: 'list-decimal space-y-1 pl-5 text-sm text-login-ink/80' }, [
      h('li', { text: 'Open an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or another).' }),
      h('li', { text: 'Scan this picture, or type the key below.' }),
      h('li', { text: 'Enter the 6-digit code it shows.' }),
    ]),
    h('img', { id: 'enrol-qr', src: setup.qr, alt: 'QR code for your authenticator app', className: 'mx-auto h-44 w-44 rounded-card shadow-card' }),
    h('div', {}, [
      h('span', { className: L_LABEL, text: 'Or type this key' }),
      h('div', { className: 'flex items-center gap-2 rounded-ctl border border-login-ink/15 bg-login-ink/5 px-3 py-2' }, [
        h('code', { id: 'enrol-key', className: 'min-w-0 flex-1 font-mono text-sm tracking-wider', text: setup.key }),
        h('button', { type: 'button', id: 'enrol-copy', className: L_LINK, onClick: () => copyText(setup.key.replace(/\s+/g, ''), 'The key') }, [icon('copy', 'icon h-3.5 w-3.5'), 'Copy']),
      ]),
    ]),
    loginField('Code from the App', 'enrol-code', { attrs: { placeholder: '6 digits', autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: '7' } }),
    submitButton('enrol-submit', 'shield-check', 'Turn On Two-Step Sign-In'),
    h('div', { className: 'text-center' }, linkButton('setup-sign-out', 'Sign Out', () => startAgain())),
  ], async () => {
    const code = $('enrol-code').value.trim();
    if (!code) throw new Error('Enter the 6-digit code from the app.');
    const { data } = await api.post('/api/auth/enrol', { code }, { skipAuthRedirect: true });
    showCodes(data.recoveryCodes, user.username);
  });
}

function showCodes(codes, username) {
  setHead('list-checks', 'Save Your Recovery Codes', 'They are shown only now. Each works once, if you lose your phone.');
  const asText = () => [
    'NAVY ACCOUNTING LEDGER: recovery codes',
    `Account: ${username}`,
    'Each code works once. Keep them apart from your phone.',
    '',
    ...codes.map((c, i) => `${pad(i + 1)}  ${c}`),
    '',
  ].join('\n');
  const download = () => {
    const url = URL.createObjectURL(new Blob([asText()], { type: 'text/plain' }));
    const a = h('a', { href: url, download: 'ledger-recovery-codes.txt' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const step = drawStep('codes', [
    h('div', { id: 'recovery-codes', className: 'grid grid-cols-2 gap-2 rounded-card border border-login-ink/10 bg-login-ink/5 p-3 font-mono text-sm tracking-wider' },
      codes.map((c, i) => h('span', {}, [h('span', { className: 'mr-2 text-login-ink/70', text: pad(i + 1) }), h('span', { dataset: { recoveryCode: '' }, text: c })]))),
    h('div', { className: 'grid grid-cols-2 gap-2' }, [
      h('button', { type: 'button', id: 'codes-copy', className: L_SMALL, onClick: () => copyText(codes.join('\n'), 'The codes') }, [icon('copy'), 'Copy']),
      h('button', { type: 'button', id: 'codes-download', className: L_SMALL, onClick: download }, [icon('download'), 'Download']),
    ]),
    h('p', { className: L_NOTE, text: 'Keep them somewhere safe and apart from your phone: a password manager or a printed copy. Anyone with a code and your password can sign in as you.' }),
    h('label', { className: 'flex items-start gap-2 text-sm phone:min-h-tap' }, [
      h('input', { type: 'checkbox', id: 'codes-saved', className: 'mt-0.5 h-4 w-4 accent-login-accent' }),
      h('span', { text: 'I have saved my recovery codes.' }),
    ]),
    submitButton('codes-submit', 'chevron-right', 'Continue to the App'),
  ], async () => {
    if (!$('codes-saved').checked) {
      step.fail('Tick "I have saved my recovery codes" to continue.');
      return;
    }
    enterApp();
  });
}

// ---- Forgot password ----

let resetFor = '';

PASSWORD_RULES.forEach((r) => {
  const li = document.createElement('li');
  li.dataset.rule = r.key;
  li.className = 'flex items-center gap-2 text-login-ink/70';
  li.innerHTML = '<span class="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-login-ink/10"><svg class="icon h-3 w-3" aria-hidden="true"><use href="/assets/icons.svg#check"></use></svg></span><span></span>';
  li.lastElementChild.textContent = r.text;
  resetRules.appendChild(li);
});

function syncRules() {
  const v = $('reset-new').value;
  const c = $('reset-confirm').value;
  PASSWORD_RULES.forEach((r) => {
    const li = resetRules.querySelector(`[data-rule="${r.key}"]`);
    const ok = r.ok(v);
    li.className = `flex items-center gap-2 ${ok ? 'font-medium text-login-ink' : 'text-login-ink/70'}`;
    li.firstElementChild.className = `flex h-5 w-5 flex-none items-center justify-center rounded-full ${ok ? 'bg-success text-on-fill' : 'bg-login-ink/10'}`;
  });
  $('reset-mismatch').classList.toggle('hidden', !c || c === v);
}
resetForm.addEventListener('input', syncRules);

function clearResetForm() {
  resetForm.reset();
  hideBox($('reset-error'));
  setFieldErrors(resetForm, null);
  syncRules();
  ['reset-new', 'reset-confirm'].forEach((id) => {
    const input = $(id);
    if (input.type !== 'password') {
      const btn = document.querySelector(`[data-password-toggle="${id}"]`);
      if (btn) btn.click();
    }
  });
}

$('forgot-link').addEventListener('click', () => {
  forgotInput.value = usernameInput.value.trim();
  hideBox($('forgot-error'));
  setFieldErrors(forgotForm, null);
  show('forgot');
});

document.querySelectorAll('[data-back-to-sign-in]').forEach((btn) => {
  btn.addEventListener('click', () => {
    clearResetForm();
    if (resetFor) usernameInput.value = resetFor;
    hideError();
    show('signin');
  });
});

$('reset-again').addEventListener('click', () => {
  clearResetForm();
  forgotInput.value = resetFor;
  show('forgot');
});

forgotForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideBox($('forgot-error'));
  setFieldErrors(forgotForm, null);
  const username = forgotInput.value.trim();
  if (!username) {
    setFieldErrors(forgotForm, { username: 'Enter your user name.' });
    forgotInput.focus();
    return;
  }
  const btn = $('forgot-submit');
  btn.disabled = true;
  $('forgot-submit-text').textContent = 'Sending';
  try {
    const res = await api.post('/api/auth/forgot-password', { username }, { skipAuthRedirect: true });
    resetFor = username;
    if (res?.data?.message) $('reset-notice').textContent = res.data.message;
    clearResetForm();
    show('reset');
  } catch (err) {
    if (err.fields) setFieldErrors(forgotForm, err.fields);
    else showBox($('forgot-error'), err.message || 'Something went wrong. Try again.');
  } finally {
    btn.disabled = false;
    $('forgot-submit-text').textContent = 'Send Code';
  }
});

resetForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideBox($('reset-error'));
  setFieldErrors(resetForm, null);
  const body = {
    username: resetFor,
    code: $('reset-code').value.trim(),
    newPassword: $('reset-new').value,
    confirmPassword: $('reset-confirm').value,
  };
  const btn = $('reset-submit');
  btn.disabled = true;
  $('reset-submit-text').textContent = 'Resetting';
  try {
    await api.post('/api/auth/reset-password', body, { skipAuthRedirect: true });
    clearResetForm();
    usernameInput.value = resetFor;
    passwordInput.value = '';
    hideError();
    show('signin');
    passwordInput.focus();
    toast('Your password has been changed. Sign in with your new password.');
  } catch (err) {
    if (err.fields) setFieldErrors(resetForm, err.fields);
    else showBox($('reset-error'), err.message || 'Something went wrong. Try again.');
  } finally {
    btn.disabled = false;
    $('reset-submit-text').textContent = 'Reset Password';
  }
});

// ---- where to start: an open session (with or without set-up left), a sign-in in the middle, or the form ----

// never take the form from someone who has begun to type in it
const untouched = () => screen === 'signin' && !usernameInput.value && !passwordInput.value;

async function start() {
  try {
    const { data: status } = await api.get('/api/auth/status', { skipAuthRedirect: true });
    if (status.signedIn) {
      await nextStep(status.setupStep);
      return;
    }
    const { data } = await api.get('/api/auth/login/ticket', { skipAuthRedirect: true });
    if (data.who && untouched()) showCodeStep(data.who);
  } catch (err) {
    // a session that can no longer be used is closed; a server that cannot be reached says so at Sign In
    if (err.code === 'SESSION_LOCKED') await startAgain('The sign-in timed out. Sign in again.');
  }
}

start();
