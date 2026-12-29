/*
 * The sign-in page's background (auth.login): a sea chart under the sky. In light mode it
 * is day, a white sky deepening to pale blue with a warm sun glow; in dark mode night, a
 * black sky with twinkling stars and a moon glow over deep navy. Over it, very faint:
 * depth lines, a compass and plotted courses, drawn once and standing still so that
 * nothing swims behind the words, and three small ships that move slowly along the
 * courses. Every colour is a --login-* token in css/input.css (light in :root, dark under
 * data-theme="dark"), so nothing here holds a colour, and the chart changes with the
 * light / dark switch.
 *
 * The chart keeps clear of the words that lie straight on the sea (the elements marked
 * data-quiet in index.html): it is left out under each of their lines and a ship fades as
 * it nears one, so that the text keeps its contrast whatever the window's size.
 *
 * It stays still for people who ask for reduced motion, pauses with the tab (the browser
 * stops animation frames in a hidden tab), and draws sharp on high-density screens.
 */
import { onThemeChange } from '../core/theme.js';

const canvas = document.getElementById('login-canvas');
const ctx = canvas ? canvas.getContext('2d') : null;

// a token, "R G B" or "R G B / A", as channels and alpha
function token(name) {
  const [rgb, alpha] = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).split('/');
  return { rgb: rgb.trim().split(/\s+/).join(', '), a: alpha === undefined ? 1 : parseFloat(alpha) };
}
// the token's colour, its alpha scaled by k
const rgba = (c, k = 1) => `rgba(${c.rgb}, ${c.a * k})`;

// the three courses, each a curve from one edge to another (shares of the width and height:
// start, two handles, end), and where its ship sets out
const COURSES = [
  [0.02, 0.86, 0.35, 0.98, 0.62, 0.70, 0.99, 0.93, 0],
  [0.42, 1.02, 0.50, 0.60, 0.55, 0.35, 0.99, 0.30, 0.45],
  [0.0, 0.16, 0.2, 0.02, 0.5, 0.20, 0.62, 0.98, 0.7],
];
const FAINT = { day: 0.14, night: 0.18 }; // the strength of the whole chart

// the current theme's colours, read once and again on every switch
let paint = null;
function readPaint() {
  paint = {
    sky: ['login-from', 'login-via', 'login-to'].map(token),
    glow: token('login-glow'),
    star: token('login-star'),
  };
  paint.night = paint.star.a > 0; // by day the stars' alpha is 0
  paint.ink = token(paint.night ? 'login-dot' : 'login-link'); // what the chart is drawn in
}
const ink = (a) => `rgba(${paint.ink.rgb}, ${a})`;

let width = 0;
let height = 0;
let stars = [];
let chart = null; // the still part, drawn off screen
let shown = null; // the chart with the places under the words taken out
let words = []; // the lines of the data-quiet text, as they are on screen
let wordsKey = '';
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

function resize() {
  const ratio = window.devicePixelRatio || 1;
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  // about one star per 9,000 px² of sky, between 50 and 160
  const count = Math.max(50, Math.min(160, Math.round((width * height * 0.68) / 9000)));
  stars = Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height * 0.68,
    size: Math.random() * 1.2 + 0.3,
    base: Math.random() * 0.45 + 0.15,
    phase: Math.random() * Math.PI * 2,
    rank: Math.random() * 0.0015 + 0.0005,
  }));
  drawChart();
}

// a point of a course, u from 0 to 1
function along(r, u) {
  const m = 1 - u;
  const z = (o) => m * m * m * r[o] + 3 * m * m * u * r[o + 2] + 3 * m * u * u * r[o + 4] + u * u * u * r[o + 6];
  return [z(0) * width, z(1) * height];
}

// depth lines: the level lines of a smooth made-up sea bed
function drawDepths(c) {
  const step = 14;
  const cols = Math.ceil(width / step) + 1;
  const rows = Math.ceil(height / step) + 1;
  const depth = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const x = i * step * 0.0036;
      const y = j * step * 0.0046;
      depth[j * cols + i] = Math.sin(x * 1.3 + Math.sin(y * 1.1)) + Math.sin(y * 1.9 + Math.sin(x * 0.9) * 1.3) + 0.6 * Math.sin((x + y) * 2.2);
    }
  }
  for (let n = 0; n < 8; n += 1) {
    const level = -2.1 + n * 0.58;
    c.beginPath();
    for (let j = 0; j < rows - 1; j += 1) {
      for (let i = 0; i < cols - 1; i += 1) {
        // the four corners of one square, and where the level crosses its sides
        const [p, q, r, s] = [depth[j * cols + i], depth[j * cols + i + 1], depth[(j + 1) * cols + i + 1], depth[(j + 1) * cols + i]].map((d) => d - level);
        const x = i * step;
        const y = j * step;
        const cut = [];
        if (p * q < 0) cut.push(x + (step * p) / (p - q), y);
        if (q * r < 0) cut.push(x + step, y + (step * q) / (q - r));
        if (r * s < 0) cut.push(x + (step * s) / (s - r), y + step);
        if (s * p < 0) cut.push(x, y + (step * p) / (p - s));
        for (let k = 0; k + 3 < cut.length; k += 4) {
          c.moveTo(cut[k], cut[k + 1]);
          c.lineTo(cut[k + 2], cut[k + 3]);
        }
      }
    }
    c.strokeStyle = ink(n % 4 === 0 ? 0.55 : 0.35);
    c.lineWidth = 1;
    c.stroke();
  }
}

// the compass, behind the crest
function drawCompass(c) {
  const phone = width < 760;
  const R = phone ? 88 : Math.min(width * 0.19, height * 0.33);
  c.save();
  c.translate(phone ? width / 2 : width * 0.25, phone ? 96 : height * 0.5);
  c.strokeStyle = ink(0.6);
  c.lineWidth = 1.2;
  [1.02, 1.12].forEach((k) => {
    c.beginPath();
    c.arc(0, 0, R * k, 0, Math.PI * 2);
    c.stroke();
  });
  c.beginPath();
  for (let i = 0; i < 72; i += 1) {
    const a = (i * Math.PI) / 36;
    const from = R * (i % 6 === 0 ? 1.02 : 1.08);
    c.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    c.lineTo(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12);
  }
  c.stroke();
  // eight points, each half light and half dark
  for (let i = 0; i < 8; i += 1) {
    c.save();
    c.rotate((i * Math.PI) / 4);
    const l = R * (i % 2 ? 1.1 : 1.18);
    const w = R * (i % 2 ? 0.1 : 0.15);
    [[w, 0.5], [-w, 0.22]].forEach(([side, a]) => {
      c.fillStyle = ink(a);
      c.beginPath();
      c.moveTo(0, -l);
      c.lineTo(side, -w * 2);
      c.lineTo(0, 0);
      c.fill();
    });
    c.restore();
  }
  c.fillStyle = ink(0.75);
  c.font = `700 ${Math.round(R * 0.11)}px ${getComputedStyle(document.body).fontFamily}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  ['N', 'E', 'S', 'W'].forEach((s, i) => {
    const a = (i * Math.PI) / 2;
    c.fillText(s, Math.sin(a) * R * 1.24, -Math.cos(a) * R * 1.24);
  });
  c.restore();
}

function drawChart() {
  const ratio = window.devicePixelRatio || 1;
  chart = document.createElement('canvas');
  chart.width = canvas.width;
  chart.height = canvas.height;
  const c = chart.getContext('2d');
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawDepths(c);
  drawCompass(c);
  c.setLineDash([3, 8]);
  c.strokeStyle = ink(0.8);
  c.lineWidth = 1.3;
  COURSES.forEach((r) => {
    c.beginPath();
    for (let i = 0; i <= 60; i += 1) c.lineTo(...along(r, i / 60));
    c.stroke();
  });
  wordsKey = ''; // the new chart still has to be cleared under the words
}

// where the lines of the data-quiet text are now: they move with the view, the window and a scroll
function readWords() {
  const out = [];
  const range = document.createRange();
  document.querySelectorAll('[data-quiet]').forEach((el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (!node.textContent.trim()) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) out.push({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
    }
  });
  return out;
}

// the chart with a soft-edged hole under each line of words; made again only when a line has moved
function clearUnderWords() {
  words = readWords();
  const key = words.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join(' ');
  if (key === wordsKey) return;
  wordsKey = key;
  const ratio = window.devicePixelRatio || 1;
  shown = document.createElement('canvas');
  shown.width = chart.width;
  shown.height = chart.height;
  const c = shown.getContext('2d');
  c.drawImage(chart, 0, 0);
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = rgba(paint.sky[0]); // any solid colour: only its alpha takes the chart away
  c.shadowColor = c.fillStyle;
  c.shadowBlur = 16 * ratio;
  words.forEach((r) => c.fillRect(r.x - 10, r.y - 6, r.w + 20, r.h + 12));
}

// 1 in the open, down to 0 as a point comes within a ship's length of the words
function clearness(x, y) {
  return words.reduce((least, r) => {
    const away = Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
    return Math.min(least, Math.max(0, Math.min(1, (away - 16) / 32)));
  }, 1);
}

function draw(t) {
  // the sky, from the top down
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, rgba(paint.sky[0]));
  sky.addColorStop(0.55, rgba(paint.sky[1]));
  sky.addColorStop(1, rgba(paint.sky[2]));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // the sun or the moon: a soft glow, high on the right
  const mx = width * 0.82;
  const my = height * 0.16;
  const glow = ctx.createRadialGradient(mx, my, 0, mx, my, Math.max(width, height) * 0.35);
  glow.addColorStop(0, rgba(paint.glow));
  glow.addColorStop(0.3, rgba(paint.glow, 0.375));
  glow.addColorStop(1, rgba(paint.glow, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // stars, at night only
  if (paint.night) {
    for (const s of stars) {
      const twinkle = s.base * (0.6 + 0.4 * Math.sin(s.phase + t * s.rank));
      ctx.fillStyle = rgba(paint.star, twinkle);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // the chart, and on it the ships, a little stronger
  const faint = paint.night ? FAINT.night : FAINT.day;
  clearUnderWords();
  ctx.globalAlpha = faint;
  ctx.drawImage(shown, 0, 0, width, height);
  COURSES.forEach((r) => {
    const u = (t * 0.000012 + r[8]) % 1;
    const [x, y] = along(r, u);
    const [x2, y2] = along(r, Math.min(1, u + 0.01));
    ctx.save();
    ctx.globalAlpha = Math.min(1, faint * 1.5) * clearness(x, y);
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(y2 - y, x2 - x));
    ctx.fillStyle = ink(1);
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.quadraticCurveTo(3, -5, -9, -4);
    ctx.lineTo(-9, 4);
    ctx.quadraticCurveTo(3, 5, 11, 0);
    ctx.fill();
    ctx.restore();
  });
  ctx.globalAlpha = 1;
}

let frame = null;
function loop(t) {
  draw(t);
  frame = window.requestAnimationFrame(loop);
}

function start() {
  if (frame !== null) window.cancelAnimationFrame(frame);
  frame = null;
  if (still.matches) draw(0);
  else frame = window.requestAnimationFrame(loop);
}

if (ctx) {
  readPaint();
  resize();
  start();
  window.addEventListener('resize', () => { resize(); if (still.matches) draw(0); });
  still.addEventListener('change', start);
  // a still chart is drawn again when the words move: another view, an error shown, a scroll
  const moved = () => { if (still.matches) window.requestAnimationFrame(() => draw(0)); };
  new MutationObserver(moved).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  window.addEventListener('scroll', moved, { passive: true });
  // day or night: the tokens have changed, so read them again and draw the chart in them
  onThemeChange(() => { readPaint(); drawChart(); if (still.matches) draw(0); });
}
