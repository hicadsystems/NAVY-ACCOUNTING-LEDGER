/*
 * My Profile, from the account menu: the photo, own phone and e-mail, the linked member, password, two-step
 * sign-in and recovery codes, light or dark, and the sessions that are open. A linked account takes its name and
 * photo from the member.
 */
const profile = {
  codesLeft: 8, twoStepSince: '26/12/2026', crop: null,
  sessions: [
    { id: 1, device: 'Chrome on Windows', since: '28/12/2026 10:12', used: 'Now', current: true },
    { id: 2, device: 'Safari on iPhone', since: '27/12/2026 18:40', used: '27/12/2026 19:05' },
    { id: 3, device: 'Edge on Windows', since: '26/12/2026 08:15', used: '26/12/2026 16:50' },
  ],
};
const meUser = () => USERS.find((u) => u.username === ME.username);

// the menu, the lock card and the header follow who is signed in and their photo
function syncMe() {
  const u = meUser();
  Object.assign(ME, { fullName: u.fullName, photo: userPhoto(u) });
  const face = $('#lock-initials');
  face.innerHTML = ME.photo ? `<img src="${esc(ME.photo)}" alt="" class="h-full w-full rounded-full object-cover" />` : esc(initialsOf(u.fullName));
}

function viewProfile() {
  const u = meUser();
  const m = u.member && !isEmpty() ? BOOK.member(u.member) : null;
  const fromPayroll = !!(m && m.photo);
  const photoActions = fromPayroll
    ? '<p class="text-xs text-muted-foreground">Your photo comes from your member record. It is changed in payroll.</p>'
    : `<div class="flex w-full flex-wrap justify-center gap-2">${b(u.photo ? 'Change Photo' : 'Upload Photo', 'primary', 'data-act="photo-upload"', 'upload')}${u.photo ? b('Remove Photo', 'outline', 'data-act="photo-remove"', 'trash-2') : ''}</div>`;
  const who = `<div class="${CARD} flex flex-col items-center gap-3 p-5 text-center">
      ${avatar(u.fullName, 'h-32 w-32 text-4xl', '', userPhoto(u))}
      <div><div class="break-words text-xl font-semibold leading-tight">${esc(u.fullName)}</div><div class="text-sm text-muted-foreground">${esc(u.username)}</div><div class="mt-1.5 flex justify-center">${rolePill(u)}</div></div>
      ${photoActions}</div>`;
  const contact = panel('My Contact Details', `<form class="grid grid-cols-2 gap-4 phone:grid-cols-1" novalidate>${field('Phone', input('my-phone', u.phone, 'type="tel"'))}${field('E-mail', input('my-email', u.email, 'type="email"'), { hint: 'Forgot Password sends its code here.' })}
      <div class="col-span-2 flex justify-end phone:col-span-1">${b('Save', 'primary', 'data-act="profile-save"', 'check')}</div></form>`);
  const member = panel('My Member Record', m
    ? `${facts([['Service Number', m.svc], ['Name', memberFull(m)], ['Rank', rankName(m.rank)], ['Class', className(m.cls)]])}<div class="mt-3 flex justify-end">${can('members.register') ? `<a href="#members/${m.id}" class="${btn.outline}">${ic('users')}Open My Record</a>` : ''}</div>`
    : '<p class="text-sm text-muted-foreground">No member is linked to this account. An administrator links one on Users.</p>');
  const line = (title, sub, action) => `<div class="flex flex-wrap items-center gap-3 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0"><div class="min-w-0 flex-1"><b class="block text-sm font-semibold">${esc(title)}</b><span class="block text-xs text-muted-foreground">${esc(sub)}</span></div>${action}</div>`;
  const security = panel('Sign-In and Security', line('Password', 'Used with your authenticator code to sign in.', b('Change Password', 'outline', 'data-act="change-password"', 'key-round'))
    + line('Two-Step Sign-In', `On since ${profile.twoStepSince}. It cannot be turned off.`, b('Set Up Again', 'outline', 'data-act="twostep-again"', 'shield-check'))
    + line('Recovery Codes', `${profile.codesLeft} of 10 not used. One signs you in if you lose your phone.`, b('Make New Codes', 'outline', 'data-act="codes-new"', 'refresh-cw')));
  const theme = currentTheme();
  const mode = (k, t, icon) => `<button type="button" data-act="theme-set" data-to="${k}" aria-pressed="${theme === k}" class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium phone:h-tap ${theme === k ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}">${ic(icon)}${t}</button>`;
  const appearance = panel('Light or Dark', `<div class="flex max-w-xs gap-1 rounded-ctl bg-muted p-1">${mode('light', 'Light', 'sun')}${mode('dark', 'Dark', 'moon')}</div>`);
  const rows = isEmpty() ? profile.sessions.filter((s) => s.current) : profile.sessions;
  const out = (s) => (s.current ? pill('This Device', 'success') : `<button type="button" data-act="session-end" data-id="${s.id}" class="${btn.ghost} text-destructive">${ic('log-out')}Sign Out</button>`);
  const sessions = panel('Where I Am Signed In', lineTable({
    columns: [['Device', (s) => `<span class="font-medium">${esc(s.device)}</span>`], ['Signed In', (s) => s.since], ['Last Used', (s) => s.used], ['', out, 'text-right']],
    rows, phone: (s) => ({ title: s.device, subtitle: `Signed in ${s.since}`, amounts: [['Last Used', s.used], ['', out(s)]] }),
  }), { actions: rows.length > 1 ? `<button type="button" data-act="session-end-others" class="${btn.ghost} text-destructive">Sign Out All Others</button>` : '' });
  return pageHeader('My Profile', 'Your own account')
    + `<div class="grid grid-cols-3 items-start gap-4 phone:grid-cols-1">${who}<div class="col-span-2 min-w-0 space-y-4 phone:col-span-1">${contact}${member}${security}${appearance}${sessions}</div></div>`;
}

// ---- the photo: choose, move and zoom inside a circle ----------------------------------------------------
const CROP = 240; // the side of the crop area on screen
function photoUpload(error = '') {
  openDialog({
    title: 'Upload Photo', size: 'md',
    body: `<div class="space-y-4">${error ? warnLine(error, 'error') : ''}${dropZone('A JPG or PNG picture of yourself')}${demoFiles('photo-file', [['good', 'passport-photo.jpg', 'A picture'], ['bad', 'scanned-form.pdf', 'Not a picture']])}</div>`,
    foot: cancel(),
  });
}
function cropStyle() {
  const { zoom, x, y } = profile.crop;
  const side = CROP * zoom;
  return `width:${side}px;height:${side}px;max-width:none;left:${(CROP - side) / 2 + x}px;top:${(CROP - side) / 2 + y}px`;
}
function cropMove(dx, dy, zoom = profile.crop.zoom) {
  const c = profile.crop;
  c.zoom = Math.min(3, Math.max(1, zoom));
  const room = (CROP * c.zoom - CROP) / 2; // the picture always covers the circle
  c.x = Math.min(room, Math.max(-room, c.x + dx));
  c.y = Math.min(room, Math.max(-room, c.y + dy));
  const img = document.getElementById('crop-img');
  if (img) img.style.cssText = cropStyle();
}
function photoCrop(src) {
  profile.crop = { src, zoom: 1.3, x: 0, y: 0, drag: null };
  openDialog({
    title: 'Crop Photo', size: 'sm',
    body: `<div class="space-y-4"><div id="crop-area" tabindex="0" aria-label="Photo: drag it, or use the arrow keys, to move it inside the circle" class="relative mx-auto cursor-move touch-none select-none overflow-hidden rounded-card bg-muted" style="width:${CROP}px;height:${CROP}px">
        <img id="crop-img" src="${esc(src)}" alt="" draggable="false" class="absolute" style="${cropStyle()}" />
        <div class="pointer-events-none absolute inset-0 rounded-full" style="box-shadow:0 0 0 999px var(--scrim)"></div></div>
      ${field('Zoom', `<input id="crop-zoom" type="range" min="1" max="3" step="0.05" value="${profile.crop.zoom}" class="w-full accent-primary phone:h-tap" aria-label="Zoom" />`)}
      <p class="text-center text-xs text-muted-foreground">Drag the picture to place your face in the circle.</p></div>`,
    foot: cancel() + b('Use Photo', 'primary', 'data-act="photo-use"', 'check'),
  });
}
document.addEventListener('input', (e) => { if (e.target.id === 'crop-zoom') cropMove(0, 0, Number(e.target.value)); });
document.addEventListener('pointerdown', (e) => {
  const area = e.target.closest && e.target.closest('#crop-area');
  if (!area) return;
  area.setPointerCapture(e.pointerId);
  profile.crop.drag = [e.clientX, e.clientY];
});
document.addEventListener('pointermove', (e) => {
  const d = profile.crop && profile.crop.drag;
  if (!d) return;
  cropMove(e.clientX - d[0], e.clientY - d[1]);
  profile.crop.drag = [e.clientX, e.clientY];
});
document.addEventListener('pointerup', () => { if (profile.crop) profile.crop.drag = null; });
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'crop-area') return;
  const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
  if (step) { e.preventDefault(); cropMove(...step); }
});

// ---- two-step sign-in and recovery codes ----------------------------------------------------------------
const demoCodes = () => Array.from({ length: 10 }, (_, i) => Array.from({ length: 8 }, (_x, j) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[(i * 11 + j * 7 + 3) % 32]).join(''));
// a drawing that looks like a QR code and holds nothing
const fakeQr = () => `<svg viewBox="0 0 21 21" class="mx-auto h-40 w-40 rounded-card bg-paper p-2" role="img" aria-label="QR code (demo drawing)">${Array.from({ length: 441 }, (_, i) => [i % 21, Math.floor(i / 21)]).filter(([x, y]) => (x * 7 + y * 11 + x * y) % 5 < 2).map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="currentColor"/>`).join('')}</svg>`;
function twoStepSetUp(error = '') {
  openDialog({
    title: 'Set Up Two-Step Sign-In', size: 'sm',
    body: `<form class="space-y-3 text-center" novalidate>${error ? warnLine(error, 'error') : ''}<p class="text-sm">Scan this with your authenticator app, then enter the 6 digits it shows. The old phone stops working when you do.</p>
      <div class="text-login-accent">${fakeQr()}</div><p class="text-xs text-muted-foreground">Or type this key: <span class="font-mono">DEMO DEMO DEMO DEMO</span></p>
      <div class="text-left">${field('Code from Your Authenticator App', input('totp', '', 'inputmode="numeric" maxlength="6" placeholder="6 digits"'))}</div></form>`,
    foot: cancel() + b('Turn On', 'primary', 'data-act="twostep-done"', 'shield-check'),
  });
}

Object.assign(PART_ACT, {
  profile: () => { closeDialog(); $('#account-menu')?.classList.add('hidden'); go('profile'); },
  'profile-save': () => {
    const u = meUser();
    const phone = dlgPage('my-phone');
    const email = dlgPage('my-email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('That is not an e-mail address.', 'error'); return; }
    const save = () => { Object.assign(u, { phone, email }); render(); toast('Saved.'); };
    if (email !== u.email) confirmIdentity(`Change the e-mail of this account to ${email || 'none'}. Codes for a forgotten password go there.`, 'Change E-mail', save);
    else save();
  },
  'photo-upload': () => photoUpload(),
  'photo-file': (el) => { if (el.dataset.file === 'bad') photoUpload('scanned-form.pdf is not a picture. Choose a JPG or PNG.'); else photoCrop(portrait(meUser().username.length + 3, true)); },
  'photo-use': () => {
    const img = document.getElementById('crop-img');
    const { zoom, x, y } = profile.crop;
    const canvas = document.createElement('canvas');
    canvas.width = 192; canvas.height = 192;
    const k = 192 / CROP;
    const side = CROP * zoom;
    canvas.getContext('2d').drawImage(img, ((CROP - side) / 2 + x) * k, ((CROP - side) / 2 + y) * k, side * k, side * k);
    meUser().photo = canvas.toDataURL('image/png');
    profile.crop = null;
    syncMe();
    changed('Photo saved.');
  },
  'photo-remove': () => ask('Remove Photo', '<p>Remove your photo? Your initials are shown instead.</p>', 'Remove', () => { meUser().photo = ''; syncMe(); changed('Photo removed.'); }, { variant: 'danger', icon: 'trash-2' }),
  'twostep-again': () => confirmIdentity('Set up two-step sign-in again, for a new phone.', 'Continue', () => twoStepSetUp()),
  'twostep-done': () => { if (!/^\d{6}$/.test(dlgValue('totp'))) { twoStepSetUp('Enter the 6 digits from the app.'); return; } profile.twoStepSince = dmy(TODAY); changed('Two-step sign-in is set up on your new phone.'); },
  'codes-new': () => confirmIdentity('Make 10 new recovery codes. The old ones stop working.', 'Make New Codes', () => {
    profile.codesLeft = 10;
    openDialog({
      title: 'Your New Recovery Codes', size: 'sm',
      body: `<div class="space-y-3">${warnLine('Save these now: they are not shown again.')}<ul class="grid grid-cols-2 gap-2 text-center font-mono text-sm">${demoCodes().map((c) => `<li class="rounded-ctl border border-border bg-subtle py-1.5">${c}</li>`).join('')}</ul></div>`,
      foot: b('Copy Codes', 'outline', 'data-act="copy"', 'copy') + b('I Have Saved Them', 'primary', 'data-act="codes-saved"', 'check'),
    });
  }),
  'codes-saved': () => changed('New recovery codes made.'),
  'theme-set': (el) => { if (el.dataset.to !== currentTheme()) { toggleTheme(); render(); } },
  'session-end': (el) => { const s = profile.sessions.find((x) => x.id === Number(el.dataset.id)); ask('Sign Out That Device', `<p>Sign out ${esc(s.device)}, signed in ${s.since}?</p>`, 'Sign Out', () => { profile.sessions = profile.sessions.filter((x) => x !== s); changed('Signed out on that device.'); }, { variant: 'danger', icon: 'log-out' }); },
  'session-end-others': () => ask('Sign Out All Others', '<p>Sign out every device but this one?</p>', 'Sign Out', () => { profile.sessions = profile.sessions.filter((x) => x.current); changed('Signed out on every other device.'); }, { variant: 'danger', icon: 'log-out' }),
});
const dlgPage = (name) => (document.querySelector(`#view [name="${name}"]`) || {}).value?.trim() || '';
