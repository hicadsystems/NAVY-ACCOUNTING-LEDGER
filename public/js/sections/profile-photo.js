/*
 * The photo on My Profile: choose a picture, move and zoom it inside a circle, save it. The browser draws the part
 * chosen onto a canvas and only that new square JPEG is sent, so nothing else the file held (where it was taken,
 * the camera) leaves the device. The server checks the result again.
 *
 *   openPhotoUpload(onSaved)   the Upload Photo dialog, then Crop Photo; onSaved(photoUrl) once it is stored
 *
 * Phones: both are bottom sheets; drag with a finger, the slider zooms.
 */
import { api } from '../core/api.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { field } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { button } from '../ui/button.js';
import { toast } from '../ui/toast.js';

const MAX_BYTES = 5 * 1024 * 1024;
// the side of the crop area on screen, and of the picture that is saved
const CROP = 240;
const SAVED = 512;
const STEP = 8;

const starts = (bytes, at, list) => list.every((b, i) => bytes[at + i] === b);

/** By what the file holds, never by its name: a JPEG, PNG or WebP picture. */
async function looksLikePicture(file) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  return starts(bytes, 0, [0xff, 0xd8, 0xff])
    || starts(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    || (starts(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, 8, [0x57, 0x45, 0x42, 0x50]));
}

/** The chosen file as a loaded image (turned the way the camera held it), or an error to show. */
async function readPicture(file) {
  const no = () => new Error(`${file.name} is not a picture. Choose a JPG, PNG or WebP.`);
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 5 MB. Choose a smaller picture.`);
  if (!(await looksLikePicture(file))) throw no();
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (_) {
    URL.revokeObjectURL(url);
    throw no();
  }
  return { img, url };
}

export function openPhotoUpload(onSaved) {
  const error = h('div', { className: 'hidden items-start gap-2 rounded-card bg-error-soft px-4 py-3 text-sm text-error', role: 'alert' });
  const input = h('input', { type: 'file', name: 'photo', accept: 'image/jpeg,image/png,image/webp', className: 'sr-only' });
  const zone = h('label', { className: 'block cursor-pointer rounded-card border-2 border-dashed border-border bg-subtle/60 px-4 py-6 text-center transition-colors focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/15 hover:border-ring/50' }, [
    h('span', { className: 'mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground' }, icon('upload', 'icon h-5 w-5')),
    h('span', { className: 'block text-sm font-medium', text: 'Choose a File' }),
    h('span', { className: 'block text-xs text-muted-foreground', text: 'A JPG, PNG or WebP picture of yourself' }),
    input,
  ]);
  const dlg = openDialog({ title: 'Upload Photo', size: 'md', body: h('div', { className: 'space-y-4' }, [error, zone]) });
  dlg.setFooter(button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }));

  async function take(file) {
    if (!file) return;
    error.classList.replace('flex', 'hidden');
    try {
      const picture = await readPicture(file);
      dlg.close();
      openCrop(picture, onSaved);
    } catch (err) {
      error.replaceChildren(icon('circle-alert', 'icon mt-0.5 flex-none'), h('span', { text: err.message }));
      error.classList.replace('hidden', 'flex');
      input.value = '';
    }
  }
  input.addEventListener('change', () => take(input.files[0]));
  // a file dropped anywhere on the dialog is taken, and never opens in the browser instead
  dlg.panel.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('border-ring'); });
  dlg.panel.addEventListener('dragleave', () => zone.classList.remove('border-ring'));
  dlg.panel.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('border-ring');
    take(e.dataTransfer.files[0]);
  });
}

function openCrop({ img, url }, onSaved) {
  // at zoom 1 the picture's shorter side fills the area
  const base = CROP / Math.min(img.naturalWidth, img.naturalHeight);
  const at = { zoom: 1.3, x: 0, y: 0 };
  let drag = null;

  const place = () => {
    const width = img.naturalWidth * base * at.zoom;
    const height = img.naturalHeight * base * at.zoom;
    return { width, height, left: (CROP - width) / 2 + at.x, top: (CROP - height) / 2 + at.y };
  };
  img.alt = '';
  img.draggable = false;
  img.className = 'absolute max-w-none';
  const draw = () => {
    const p = place();
    Object.assign(img.style, { width: `${p.width}px`, height: `${p.height}px`, left: `${p.left}px`, top: `${p.top}px` });
  };
  // the picture always covers the circle
  function move(dx, dy, zoom = at.zoom) {
    at.zoom = Math.min(3, Math.max(1, zoom));
    const { width, height } = place();
    const hold = (v, size) => Math.min((size - CROP) / 2, Math.max(-(size - CROP) / 2, v));
    at.x = hold(at.x + dx, width);
    at.y = hold(at.y + dy, height);
    draw();
  }

  const area = h('div', {
    tabindex: '0',
    'aria-label': 'Photo: drag it, or use the arrow keys, to move it inside the circle',
    className: 'relative mx-auto h-60 w-60 cursor-move touch-none select-none overflow-hidden rounded-card bg-muted focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15',
    dataset: { crop: '' },
  }, [img, h('div', { className: 'pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_var(--scrim)]' })]);
  area.addEventListener('pointerdown', (e) => {
    area.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY];
  });
  area.addEventListener('pointermove', (e) => {
    if (!drag) return;
    move(e.clientX - drag[0], e.clientY - drag[1]);
    drag = [e.clientX, e.clientY];
  });
  ['pointerup', 'pointercancel'].forEach((name) => area.addEventListener(name, () => { drag = null; }));
  area.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(...step);
  });

  const zoom = h('input', { type: 'range', name: 'zoom', min: '1', max: '3', step: '0.05', value: String(at.zoom), className: 'w-full rounded-full accent-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15 phone:h-tap' });
  zoom.addEventListener('input', () => move(0, 0, Number(zoom.value)));

  const dlg = openDialog({
    title: 'Crop Photo',
    size: 'sm',
    body: h('div', { className: 'space-y-4' }, [
      area,
      field({ label: 'Zoom', control: zoom }),
      h('p', { className: 'text-center text-xs text-muted-foreground', text: 'Drag the picture to place your face in the circle.' }),
    ]),
    onClose: () => URL.revokeObjectURL(url),
  });
  const use = button({ label: 'Use Photo', icon: 'check', variant: 'primary', onClick: save });
  dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }), use]);
  draw();

  /** The square seen in the area, drawn afresh: a clear part of a PNG comes out paper white. */
  function square() {
    const canvas = document.createElement('canvas');
    canvas.width = SAVED;
    canvas.height = SAVED;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--paper').trim().split(/\s+/).join(',')})`;
    ctx.fillRect(0, 0, SAVED, SAVED);
    ctx.imageSmoothingQuality = 'high';
    const k = SAVED / CROP;
    const p = place();
    ctx.drawImage(img, p.left * k, p.top * k, p.width * k, p.height * k);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be prepared.'))), 'image/jpeg', 0.9));
  }

  async function save() {
    use.disabled = true;
    try {
      const form = new FormData();
      form.append('photo', await square(), 'photo.jpg');
      const res = await api.upload('/api/profile/photo', form);
      dlg.close();
      toast('Photo saved.');
      onSaved(res.data.photo);
    } catch (err) {
      use.disabled = false;
      toast(err.message || 'Could not save the photo.', 'error');
    }
  }
}
