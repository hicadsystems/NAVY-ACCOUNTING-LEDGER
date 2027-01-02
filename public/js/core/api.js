/*
 * The one way the screens call the server. The session is an HttpOnly cookie the browser sends by itself; nothing
 * about it is kept in the page. Every request carries the header the server asks for against cross-site requests.
 *
 *   401                       back to the sign-in page (unless skipAuthRedirect)
 *   423 SESSION_LOCKED        the lock screen (shell/lock.js)
 *   403 REAUTH_REQUIRED       the Confirm It Is You dialog (shell/confirm-identity.js), then the request once more
 *   403 …_REQUIRED (set-up)   back to the sign-in page, which shows the step still to do
 *   409 FUND_CHANGED          the person changed fund in another tab: shell/fund.js loads the page again
 *
 * setPageFund(id): the fund the screens are drawn for. Every request carries it (X-Fund), so that the server can refuse
 * one drawn for a fund the session has left. It never chooses the fund: the session does.
 */
import { letGo, saved, working } from './unfinished.js';

const REQUEST_HEADER = { 'X-Requested-With': 'navy-ledger' };
const SETUP_CODES = ['PASSWORD_CHANGE_REQUIRED', 'TWO_FACTOR_SETUP_REQUIRED'];

// The session lock (shell/lock.js) registers here: a 423 SESSION_LOCKED answer shows it.
let lockedHandler = null;
export function setLockedHandler(fn) {
  lockedHandler = typeof fn === 'function' ? fn : null;
}
function reportLocked(payload) {
  if (lockedHandler) lockedHandler((payload && payload.error && payload.error.fields && payload.error.fields.reason) || 'idle');
}

let pageFund = null;
let fundChangedHandler = null;
export function setPageFund(id) { pageFund = id || null; }
export function setFundChangedHandler(fn) { fundChangedHandler = fn; }
const headersNow = () => (pageFund ? { ...REQUEST_HEADER, 'X-Fund': String(pageFund) } : REQUEST_HEADER);
const reportFund = (payload) => {
  if (payload?.error?.code === 'FUND_CHANGED' && fundChangedHandler) fundChangedHandler(payload.error.message);
};

/** What a person reads when the network or the server cannot be reached (a fetch TypeError, not an HTTP error). */
export const UNREACHABLE_MESSAGE = 'NAVY ACCOUNTING LEDGER cannot reach the server. Check your connection and try again.';

/** fetch(), with an unreachable server given a plain message and code NETWORK instead of the browser's "Failed to fetch". */
async function send(url, options) {
  try {
    return await fetch(url, options);
  } catch (err) {
    if (err && err.name === 'AbortError') throw err;
    window.dispatchEvent(new Event('ledger:unreachable')); // core/pwa.js asks the server itself, and says so when it does not answer
    throw new ApiClientError(0, 'NETWORK', UNREACHABLE_MESSAGE);
  }
}

export class ApiClientError extends Error {
  constructor(status, code, message, fields = null) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** The session has ended: nothing typed can be saved any more. */
function toSignIn() {
  letGo();
  window.location.href = '/index.html';
}

function onSignInPage() {
  return ['/', '/login', '/index.html'].includes(window.location.pathname);
}

// what is being saved is known while it runs (core/unfinished.js); signing in, staying signed in and changing fund are no work of a page
async function request(url, options = {}) {
  if ((options.method || 'GET') === 'GET' || options.confirmed || url.startsWith('/api/auth/')) return ask(url, options);
  const end = working('save');
  try {
    const payload = await ask(url, options);
    saved();
    return payload;
  } finally {
    end();
  }
}

async function ask(url, options) {
  const { method = 'GET', body = undefined, isFormData = false, skipAuthRedirect = false, signal = undefined, confirmed = false } = options;
  const headers = { ...headersNow(), ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}) };

  const response = await send(url, {
    method,
    credentials: 'include',
    headers,
    signal,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (response.status === 401 && !skipAuthRedirect && !onSignInPage()) toSignIn();

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (response.status === 423 && payload?.error?.code === 'SESSION_LOCKED') reportLocked(payload);
  if (response.status === 409) reportFund(payload);

  if (!response.ok) {
    const errInfo = payload?.error || {};
    if (response.status === 403 && SETUP_CODES.includes(errInfo.code) && !skipAuthRedirect && !onSignInPage()) {
      toSignIn();
    }
    // a sensitive action: the person confirms who they are and the request goes once more
    if (response.status === 403 && errInfo.code === 'REAUTH_REQUIRED' && !confirmed) {
      const { confirmIdentity } = await import('../shell/confirm-identity.js');
      if (await confirmIdentity()) return request(url, { ...options, confirmed: true });
    }
    throw new ApiClientError(
      response.status,
      errInfo.code || 'REQUEST_FAILED',
      errInfo.message || `Request failed with status ${response.status}.`,
      errInfo.fields || null
    );
  }

  return payload;
}

function parseFilenameFromDisposition(disposition) {
  if (!disposition) return null;
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return match ? match[1] : null;
}

export async function fetchBlob(url) {
  const end = working('file');
  try {
    return await blobOf(url);
  } finally {
    end();
  }
}

async function blobOf(url) {
  const response = await send(url, {
    method: 'GET',
    credentials: 'include',
    headers: headersNow(),
  });

  if (response.status === 401) {
    toSignIn();
    throw new ApiClientError(401, 'UNAUTHORIZED', 'Session expired.');
  }

  if (!response.ok) {
    const ct = response.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const payload = await response.json();
      if (response.status === 423 && payload?.error?.code === 'SESSION_LOCKED') reportLocked(payload);
      if (response.status === 409) reportFund(payload);
      throw new ApiClientError(
        response.status,
        payload?.error?.code || 'DOWNLOAD_FAILED',
        payload?.error?.message || 'Unable to retrieve file.'
      );
    }
    throw new ApiClientError(response.status, 'DOWNLOAD_FAILED', 'Unable to retrieve file.');
  }

  const blob = await response.blob();
  const mimeType = response.headers.get('content-type') || blob.type || 'application/octet-stream';
  const fileName = parseFilenameFromDisposition(response.headers.get('content-disposition'));

  return { blob, mimeType, fileName };
}

export async function downloadFile(url, fallbackName = 'download') {
  const { blob, fileName } = await fetchBlob(url);
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
}

export const api = {
  get: (url, opts) => request(url, { ...opts, method: 'GET' }),
  post: (url, body, opts) => request(url, { ...opts, method: 'POST', body }),
  put: (url, body, opts) => request(url, { ...opts, method: 'PUT', body }),
  del: (url, opts) => request(url, { ...opts, method: 'DELETE' }),
  upload: (url, formData, opts) => request(url, { ...opts, method: 'POST', body: formData, isFormData: true }),
  fetchBlob,
  downloadFile,
};
