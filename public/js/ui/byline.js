/*
 * byline: who did something, in a line: their picture (or initials) and user name. The audit trail uses it, and so
 * does any "entered by".
 *
 *   byline({ username, name, initials, photo })
 *     name, initials, photo   as the API gives them for an account (fullName, initials, photo); all optional
 *
 * Same on a phone.
 */
import { h } from './html.js';
import { avatar } from './avatar.js';

export function byline({ username = '', name = '', initials, photo } = {}) {
  return h('span', { className: 'inline-flex min-w-0 max-w-full items-center gap-2 align-middle' }, [
    avatar({ name: name || username, initials, src: photo, size: 'xxs', className: 'shadow-none ring-0' }),
    h('span', { className: 'min-w-0 truncate', text: username }),
  ]);
}
