/*
 * The one way the screens call the server. The session is an HttpOnly cookie the browser sends by itself; nothing
 * about it is kept in the page. Every request carries the header the server asks for against cross-site requests.
 *
 *   401                       back to the sign-in page (unless skipAuthRedirect)
 *   423 SESSION_LOCKED        the lock screen (shell/lock.js)
 *   403 REAUTH_REQUIRED       the Confirm It Is You dialog (shell/confirm-identity.js), then the request once more
 *   403 …_REQUIRED (set-up)   back to the sign-in page, which shows the step still to do
 */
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

/** What a person reads when the network or the server cannot be reached (a fetch TypeError, not an HTTP error). */
export const UNREACHABLE_MESSAGE = 'NAVY ACCOUNTING LEDGER cannot reach the server. Check your connection and try again.';

/** fetch(), with an unreachable server given a plain message and code NETWORK instead of the browser's "Failed to fetch". */
async function send(url, options) {
  try {
    return await fetch(url, options);
  } catch (err) {
    if (err && err.name === 'AbortError') throw err;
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

function onSignInPage() {
  return ['/', '/login', '/index.html'].includes(window.location.pathname);
}

async function request(url, options = {}) {
  const { method = 'GET', body = undefined, isFormData = false, skipAuthRedirect = false, signal = undefined, confirmed = false } = options;
  const headers = { ...REQUEST_HEADER, ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}) };

  const response = await send(url, {
    method,
    credentials: 'include',
    headers,
    signal,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (response.status === 401 && !skipAuthRedirect && !onSignInPage()) window.location.href = '/index.html';

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (response.status === 423 && payload?.error?.code === 'SESSION_LOCKED') reportLocked(payload);

  if (!response.ok) {
    const errInfo = payload?.error || {};
    if (response.status === 403 && SETUP_CODES.includes(errInfo.code) && !skipAuthRedirect && !onSignInPage()) {
      window.location.href = '/index.html';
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
  const response = await send(url, {
    method: 'GET',
    credentials: 'include',
    headers: REQUEST_HEADER,
  });

  if (response.status === 401) {
    window.location.href = '/index.html';
    throw new ApiClientError(401, 'UNAUTHORIZED', 'Session expired.');
  }

  if (!response.ok) {
    const ct = response.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const payload = await response.json();
      if (response.status === 423 && payload?.error?.code === 'SESSION_LOCKED') reportLocked(payload);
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
