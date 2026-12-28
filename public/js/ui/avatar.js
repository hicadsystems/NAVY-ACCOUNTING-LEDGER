/*
 * avatar: a round badge with a person's initials (or a picture).
 *
 *   avatar({ name, initials, src, size })
 *     name      "Ibrahim Danjuma": initials are taken from its first two words
 *     initials  given directly instead
 *     src       a picture's URL (an account's `photo`); shown instead of the initials, which come back if it
 *               cannot be loaded
 *     size      'xxs' (20 px, beside a name in a line) | 'xs' (32 px, search rows) | 'sm' (36 px, dashboard rows)
 *               | 'md' (40 px, list cards) | 'base' (44 px, default) | 'lg' (48 px, record card)
 *               | 'xl' (64 px, the record head) | '2xl' (80 px, the lock screen) | '3xl' (128 px, My Profile)
 *
 * Same on a phone, except 'xl' drops to 56 px.
 */
import { cx, h } from './html.js';

const SIZES = {
  xxs: 'h-5 w-5 text-[0.5625rem]',
  xs: 'h-8 w-8 text-2xs',
  sm: 'h-9 w-9 text-xs',
  base: 'h-11 w-11 text-sm',
  md: 'h-10 w-10 text-xs',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-xl phone:h-14 phone:w-14 phone:text-lg',
  '2xl': 'h-20 w-20 text-2xl',
  '3xl': 'h-32 w-32 text-4xl',
};

export function initialsOf(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

export function avatar({ name = '', initials, src, size = 'base', className = '' } = {}) {
  const cls = cx(
    'flex flex-none items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-fill to-brand-deep font-semibold text-on-fill shadow-sm ring-2 ring-background',
    SIZES[size] || SIZES.base,
    className
  );
  const face = h('span', { className: cls, 'aria-hidden': 'true' });
  if (!src) {
    face.textContent = initials || initialsOf(name);
    return face;
  }
  const img = h('img', { src, alt: '', className: 'h-full w-full object-cover' });
  img.addEventListener('error', () => { face.textContent = initials || initialsOf(name); });
  face.appendChild(img);
  return face;
}
