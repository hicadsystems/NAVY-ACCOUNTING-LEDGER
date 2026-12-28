#!/usr/bin/env node
/*
 * Builds docs/design/demo.html, the approved layout demo, from demo-src.html.
 * The CSS is compiled with the project's own Tailwind config and tokens
 * (public/css/input.css), and the icon sprite, both crests and js/core/choices.js are
 * inlined, so the one file opens offline in any browser.
 *
 * The accounts screens are in demo/ (one script, in file order). The build also inlines the app's own money and
 * period helpers, and the printout templates with their stylesheet and fonts, so that Print shows the printout
 * the app would make.
 *
 *   npm run demo:build
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const HERE = __dirname;
const at = (...p) => path.join(ROOT, ...p);

const cssOut = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-demo-')), 'demo.css');
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const PARTS = fs.readdirSync(path.join(HERE, 'demo')).filter((f) => f.endsWith('.js')).sort();
const dataParts = PARTS.filter((f) => f < '10');
const screenParts = PARTS.filter((f) => f >= '10');

execFileSync(at('node_modules', '.bin', 'tailwindcss'), [
  '-c', at('tailwind.config.js'),
  '--content', [path.join(HERE, 'demo-src.html'), ...PARTS.map((f) => path.join(HERE, 'demo', f)), at('public', 'js', 'core', 'choices.js')].join(','),
  '-i', at('public', 'css', 'input.css'),
  '-o', cssOut, '--minify',
], { cwd: ROOT, stdio: 'pipe' });
const css = fs.readFileSync(cssOut, 'utf8');

// The project's sprite, plus the phone icon only the demo's Phone Preview uses; ids get an i- prefix.
const symbol = (name) => {
  const svg = fs.readFileSync(at('node_modules', 'lucide-static', 'icons', `${name}.svg`), 'utf8');
  const inner = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>')).split('\n').map((l) => l.trim()).join('');
  return `<symbol id="${name}" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g></symbol>`;
};
const sprite = fs.readFileSync(at('public', 'assets', 'icons.svg'), 'utf8')
  .replace('<svg xmlns="http://www.w3.org/2000/svg">', '<svg xmlns="http://www.w3.org/2000/svg" hidden>')
  .replace('</svg>\n', `${['smartphone', 'shield-check', 'upload', 'hand-coins', 'trending-up', 'graduation-cap', 'chart-column', 'calendar-check', 'school', 'banknote'].map(symbol).join('')}</svg>\n`)
  .replace(/<symbol id="/g, '<symbol id="i-');

const crest = `data:image/png;base64,${fs.readFileSync(at('public', 'assets', 'navy-logo.png')).toString('base64')}`;
const crestLarge = `data:image/webp;base64,${fs.readFileSync(at('public', 'assets', 'navy-crest.webp')).toString('base64')}`;
const choices = fs.readFileSync(at('public', 'js', 'core', 'choices.js'), 'utf8');

// the printouts: the app's stylesheet, fonts and partials, and the templates of this package
const TEMPLATES = at('src', 'templates', 'printouts');
const data64 = (file) => fs.readFileSync(file).toString('base64');
const printCss = read(TEMPLATES, 'printout.css')
  .replace(/url\('fonts\/([^']+)'\)/g, (_, f) => `url(data:font/woff2;base64,${data64(path.join(TEMPLATES, 'fonts', f))})`)
  .replace(/url\('assets\/navy-logo\.png'\)/g, "url('__CREST__')");
const inlinePrint = (html) => html.replace('<link rel="stylesheet" href="printout.css">', '<style>/*__PRINTCSS__*/</style>').replace(/assets\/navy-logo\.png/g, '__CREST__');
const hbsIn = (dir) => Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.hbs')).map((f) => [f.slice(0, -4), inlinePrint(read(dir, f))]));
const printSources = {
  partials: hbsIn(path.join(TEMPLATES, 'partials')),
  templates: { 'static-table-list': inlinePrint(read(TEMPLATES, 'static-table-list.hbs')), ...hbsIn(path.join(HERE, 'printouts')) },
  css: printCss,
};
delete printSources.partials.footer;
const json = (v) => JSON.stringify(v).replace(/<\//g, '<\\/');
const print = `const PRINT = (() => {
  const hbs = window.Handlebars.create();
  // helpers.js is a Node module that requires the money helper: give it a module and a require of its own
  const helpers = { exports: {} };
  ((module, require) => {
${read(TEMPLATES, 'helpers.js')}
  })(helpers, ((shared) => () => shared)(money));
  helpers.exports(hbs);
  const source = ${json(printSources)};
  Object.entries(source.partials).forEach(([name, text]) => hbs.registerPartial(name, text));
  return {
    // the printout's page, filled; on a narrow screen it is scaled to fit, as a PDF viewer does
    html(name, data, width) {
      const page = hbs.compile(source.templates[name])(data);
      // an A4 page at 96 dots to the inch, on its side where the template says so
      const sheet = /size: A4 landscape/.test(page) ? 1123 : 794;
      const zoom = Math.min(1, width / sheet);
      return page.replace('/*__PRINTCSS__*/', () => source.css).replace('</head>', () => '<style>@media screen{html{background:var(--page);zoom:' + zoom.toFixed(3) + '}body{width:' + sheet + 'px;margin:0 auto;padding:45px}body::before{display:none}}</style></head>');
    },
  };
})();`;

const script = (files) => files.map((f) => read(HERE, 'demo', f)).join('\n');
const out = read(HERE, 'demo-src.html')
  .replace('/*__CSS__*/', () => css)
  .replace('/*__HANDLEBARS__*/', () => read(at('node_modules', 'handlebars', 'dist', 'handlebars.min.js')))
  .replace('/*__MONEY__*/', () => read(at('src', 'shared', 'money.js')))
  .replace('/*__PERIOD__*/', () => read(at('src', 'shared', 'period.js')))
  .replace('/*__DATA__*/', () => script(dataParts))
  .replace('/*__PARTS__*/', () => `${print}\n${script(screenParts)}`)
  .replace('<!--__SPRITE__-->', () => sprite)
  .replace('/*__CHOICES__*/', () => choices)
  .replace(/__CREST_LARGE__/g, () => crestLarge)
  .replace(/__CREST__/g, () => crest);
const left = out.match(/__[A-Z_]+__/g);
const unfilled = (left || []).filter((x) => x !== '__PRINTCSS__');
if (unfilled.length) throw new Error(`Unfilled placeholders: ${unfilled.join(', ')}`);
// every icon the screens name must be in the sprite
const named = new Set([...out.matchAll(/(?:\bic\('|icon: '|href="#i-)([a-z0-9-]+)/g)].map((m) => m[1]).filter((n) => !n.endsWith('-')));
const missing = [...named].filter((n) => !out.includes(`<symbol id="i-${n}"`));
if (missing.length) throw new Error(`Icons missing from the sprite: ${missing.join(', ')}`);
fs.writeFileSync(path.join(HERE, 'demo.html'), out);
console.log(`Wrote docs/design/demo.html (${Math.round(out.length / 1024)} KB)`);
