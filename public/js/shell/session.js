/*
 * session: who is signed in, and signing out. The shell fills it from
 * /api/auth/me before the first page draws.
 *
 *   getUser()   { username, fullName, initials, photo, role, roleId, fullAccess } or null
 *   updateUser(changes)   keeps what My Profile changed (the photo); onUserChange(fn) hears of it, to draw again
 *   roleLabel(user)   the role's name ('Administrator', 'Accountant', ...)
 *   signOut()   ends the session on the server, signs out the other tabs and returns to the sign-in page
 *   accountItems()   the account menu, in three groups: My Profile, Change Password, Lock Screen;
 *                    Dark Mode / Light Mode, User Guide, Download App (only when the browser offers it); Sign Out
 */
import { api } from '../core/api.js';
import { letGo } from '../core/unfinished.js';
import { currentTheme, toggleTheme } from '../core/theme.js';
import { lockScreen, announceSignOut } from './lock.js';
import { openChangePassword } from './password.js';
import { canInstall, promptInstall } from '../core/pwa.js';
import { mayLeave } from '../ui/leave.js';

let user = null;
const listeners = new Set();

export const getUser = () => user;
export function setUser(u) { user = u; }

export function onUserChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function updateUser(changes) {
  user = { ...user, ...changes };
  listeners.forEach((fn) => fn(user));
}

export function roleLabel(u) {
  return String((u && u.role) || 'User');
}

export async function signOut() {
  try {
    await api.post('/api/auth/logout', undefined, { skipAuthRedirect: true });
  } catch (_) {
    // the session ends on this side either way
  }
  announceSignOut();
  letGo();
  window.location.href = '/index.html';
}

export function accountItems() {
  return [
    { label: 'My Profile', icon: 'circle-user', href: '#profile' },
    { label: 'Change Password', icon: 'key-round', onSelect: () => openChangePassword() },
    { label: 'Lock Screen', icon: 'lock-keyhole', onSelect: () => lockScreen('manual') },
    { divider: true },
    currentTheme() === 'dark'
      ? { label: 'Light Mode', icon: 'sun', onSelect: toggleTheme }
      : { label: 'Dark Mode', icon: 'moon', onSelect: toggleTheme },
    { label: 'User Guide', icon: 'book-open', href: '#guide' },
    canInstall() ? { label: 'Download App', icon: 'download', onSelect: promptInstall } : null,
    { divider: true },
    { label: 'Sign Out', icon: 'log-out', onSelect: async () => { if (await mayLeave({ label: 'Sign Out Anyway', icon: 'log-out' })) signOut(); } },
  ].filter(Boolean);
}
