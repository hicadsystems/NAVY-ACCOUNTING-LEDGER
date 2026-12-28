# Frontend

A single-page application in plain HTML, Tailwind CSS and JavaScript ES modules: no framework and no bundler. The
server serves `public/` as it is.

## Layout of `public/`

| Area | Location |
|---|---|
| Sign in and forgotten password | `index.html`, `js/sections/auth.js` |
| The application shell | `app.html` |
| Navigation catalogue, router, API client, privileges | `js/core/` (`nav.js`, `router.js`, `api.js`, `access.js`) |
| Money, dates, lookups, icons, theme | `js/core/` |
| Rail, module tabs, phone bars, search, session, lock, guide panel | `js/shell/` |
| Reusable components | `js/ui/` |
| One file per screen | `js/sections/` |
| Design tokens and built stylesheet | `css/input.css`, `css/output.css` (generated, committed) |
| Icon sprite | `assets/icons.svg` (generated, committed) |
| Installable app | `manifest.webmanifest`, `sw.js`, `offline.html`, `assets/icons/` |

## How screens are served

**A screen is not an HTML file.** It is a function that builds its own elements and draws them into the shell.

```text
/       public/index.html   the sign-in page
/app    public/app.html     the shell: rail, header, tabs and an empty #app-main

#tables/states              the part after "#" is the route
js/core/router.js           matches it against PAGES in js/core/nav.js
PAGES entry                 { pattern, screen, view: { file, mount } }
js/sections/static-table.js imported on demand; its mount function draws into #app-main
```

If the person lacks the page's `screen` privilege, the router shows "You Do Not Have Access to This Page". An unknown
route goes to the Dashboard. When the person leaves a page, the router calls the cleanup function its mount returned,
if it returned one.

So a new screen is an entry in `nav.js` (`AREAS` for the menu, `PAGES` for the route) and a file in `js/sections/`.
[Creating and Maintaining Modules](modules.md) does it step by step. Do not handle the hash yourself; use
`navigate()` from `core/router.js`.

In development, files are served without caching. Changing only the part after `#` does not reload the page: use
`Ctrl+Shift+R` after a code change.

## Components

Use the components in `js/ui/` before writing a new one. Each file's header documents it, and
[components.md](../design/components.md) shows them.

- Build elements with `h()` from `ui/html.js`; pass data as text, never as raw HTML.
- Show the server's field errors with `setFieldErrors(form, err.fields)`.
- `openDialog` is a dialog on a desktop and a bottom sheet on a phone.
- Every `<select>` becomes a searchable dropdown (`js/core/choices.js`, never edited). Read one with
  `querySelector('[name="..."]')`.

## API calls and privileges

```js
import { api, downloadFile } from '../core/api.js';
import { can } from '../core/access.js';

const res = await api.get('/api/tables/states?page=1');   // { data, meta }
await api.post('/api/tables/states', { name, code });
if (can('tables.states', 'add')) { /* show the button */ }
```

`api.get`, `post`, `put`, `del` and `upload` throw `ApiClientError` with `status`, `code`, `message` and `fields`.
Hiding a button helps the person; the server checks every request.

Amounts arrive as text. Show them with `formatMoney()` from `core/money.js` and do no arithmetic in the browser.
Dates are shown with `formatDisplayDate()` (dd/mm/yyyy).

## Look

- Phone: 760 px and below. Desktop: 761 px and above. Check at 390 and 1440 px, in light and dark.
- Colour tokens only, defined in `css/input.css`: no hex value and no white in the markup. `npm run check` enforces it.
- Lists are 25 a page from the server and never scroll sideways.
- No inline `<script>` and no `on*` attributes: the Content Security Policy blocks them.

The approved design is [docs/design/](../design/README.md); `npm run demo:build` rebuilds its demo.

## Tailwind CSS

```bash
npm run css:build     # after a new class, or a change to input.css or tailwind.config.js
npm run css:watch     # while working
```

Commit `css/output.css` with your change. Tailwind only makes the classes it finds, so write each class in full; never
join class names from strings.

## Icons

Only the icons listed in `scripts/build-icons.js` are in the sprite. **An icon that is not in it draws as nothing,
without an error.** Add its [Lucide](https://lucide.dev/icons) name to `ICONS`, run `npm run icons:build`, and commit
`assets/icons.svg`.

```js
import { icon } from '../core/icons.js';
icon('search');
```

## The installable app

`sw.js` keeps only the app's own static files and the offline page: never `/api/`, PDFs or uploads. The server puts a
version made from the static files into it, so a changed file brings a new worker, and the app then offers **Reload**.
It never reloads by itself. `npm run icons:pwa` rebuilds the app's icons. Installing needs HTTPS (or `localhost`).

## The User Guide

The guide reads the chapters in `docs/manual/`. A screen change also changes its chapter and pictures
([manual README](../manual/README.md)).
