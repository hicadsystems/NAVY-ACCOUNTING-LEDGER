/*
 * confirm-identity: Confirm It Is You. The dialog that asks the signed-in person for their password, or a code from
 * their authenticator app, before something sensitive (Reset 2FA; later, approving and posting).
 *
 * A route guarded by requireConfirmed answers 403 REAUTH_REQUIRED without a fresh confirmation; core/api.js opens
 * this dialog and sends the request again, so a screen has nothing to do. Call it directly only to ask first:
 *
 *   const ok = await confirmIdentity({ reason, confirmLabel });
 *
 * Resolves true once POST /api/auth/confirm has stamped the session, false when the person cancels. Nothing typed is
 * kept.
 */
import { api } from '../core/api.js';
import { h, cx } from '../ui/html.js';
import { field, textInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { button } from '../ui/button.js';

const TAB = 'flex-1 rounded-[0.375rem] px-3 py-1.5 phone:h-tap';

export function confirmIdentity({ reason = 'This needs your password or a code from your authenticator app.', confirmLabel = 'Confirm' } = {}) {
  let useCode = false;
  let done = false;
  let resolveDone;
  const finished = new Promise((r) => { resolveDone = r; });

  const pass = textInput({ name: 'password', type: 'password', autocomplete: 'current-password' });
  const code = textInput({ name: 'code', inputmode: 'numeric', maxlength: 6, autocomplete: 'one-time-code', placeholder: '6 digits' });
  const passField = field({ label: 'Your Password', control: pass });
  const codeField = field({ label: 'Code from Your Authenticator App', control: code });
  codeField.classList.add('hidden');
  const tabPass = h('button', { type: 'button', role: 'tab', 'aria-selected': 'true', text: 'Password' });
  const tabCode = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', text: '2FA Code' });
  function syncTabs() {
    tabPass.setAttribute('aria-selected', String(!useCode));
    tabCode.setAttribute('aria-selected', String(useCode));
    tabPass.className = cx(TAB, useCode ? 'text-muted-foreground' : 'bg-background font-medium shadow-sm');
    tabCode.className = cx(TAB, useCode ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground');
    passField.classList.toggle('hidden', useCode);
    codeField.classList.toggle('hidden', !useCode);
  }
  const form = h('form', { className: 'mt-4 grid gap-4', novalidate: true, autocomplete: 'off' }, [
    h('div', { className: 'flex gap-1 rounded-ctl bg-muted p-1 text-sm', role: 'tablist' }, [tabPass, tabCode]),
    passField,
    codeField,
  ]);
  const choose = (wantCode) => {
    useCode = wantCode;
    syncTabs();
    clearFieldErrors(form);
    (useCode ? code : pass).focus();
  };
  tabPass.addEventListener('click', () => choose(false));
  tabCode.addEventListener('click', () => choose(true));
  syncTabs();

  const dlg = openDialog({
    title: 'Confirm It Is You',
    size: 'sm',
    body: h('div', {}, [h('p', { className: 'text-sm text-muted-foreground', text: reason }), form]),
    initialFocus: 'input[name="password"]',
    onClose: () => { if (!done) resolveDone(false); },
  });
  const ok = button({ label: confirmLabel, icon: 'shield-check', variant: 'primary', onClick: () => submit() });
  dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }), ok]);
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  async function submit() {
    clearFieldErrors(form);
    ok.disabled = true;
    try {
      await api.post('/api/auth/confirm', useCode ? { code: code.value } : { password: pass.value });
      done = true;
      pass.value = '';
      code.value = '';
      dlg.close('confirmed');
      resolveDone(true);
    } catch (err) {
      ok.disabled = false;
      const msg = err.message || 'That did not work.';
      setFieldErrors(form, useCode ? { code: msg } : { password: msg });
    }
  }
  return finished;
}
