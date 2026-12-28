# Components

The kit in `public/js/ui/`. Build screens from it; each file's header says more.

```js
import { pageHeader, button, listView, openDialog, toast } from '../ui/index.js';
```

Text passed to these is always text, never HTML.

## Page

| Component | Use |
|---|---|
| `pageHeader({ title, subtitle, actions, phoneActions })` | The page's `<h1>` and buttons. The subtitle is hidden on a phone |
| `card({ title, actions, body, padded })` | The panel content sits on; `padded: false` for tables and lists |
| `emptyState({ icon, title, text, action })` | Nothing to show |
| `statTile({ label, value, icon, tone, foot, href })` | A dashboard figure |
| `inPageTabs({ tabs, active, onChange })` | Parts of one page. A module's screens are tabs in `core/nav.js`, not this |
| `stepper({ steps, current, onStep })` | Steps of one long form |

## Lists and records

| Component | Use |
|---|---|
| `toolbar({ search, filters, onChange, noun })` | Search, filters and the count; a "Filter" sheet on a phone |
| `listView({ columns, load, card, onPick, empty, onLoaded })` | A server-paged list: table on desktop, cards on a phone, pager |
| `listRecordView({ list, renderRecord, recordTitle })` | A list whose record shows beside it (1280 px and up), else in a dialog or sheet |
| `pager({ meta, onPage })` | Only for a list `listView` does not draw |
| `facts(rows)`, `factPanels(panels)` | A record's labels and values |
| `pill(text, tone)` | Status: `success`, `warning`, `info`, `error`, `neutral` |
| `avatar({ name, size })` | Initials in a round badge |
| `completeness({ percent })` | How much of a record is filled in |

## Actions and forms

| Component | Use |
|---|---|
| `button({ label, icon, variant, onClick, href })` | `primary` (the main action), `blue` (a second one, such as Print), `danger`, `outline`, `ghost` |
| `actionGroup(buttons, { stackOnPhone })` | A row of buttons |
| `field({ label, control, optional, hint, error })` | A labelled control |
| `textInput(attrs)`, `selectInput({ options, value, placeholder })` | Inputs; a select becomes a searchable dropdown on the page |
| `setFieldErrors(form, err.fields)`, `clearFieldErrors(form)` | The API's errors, under their fields |
| `openDialog({ title, body, footer, size })` | Every add, edit and preview; a bottom sheet on a phone. Sizes `sm` to `2xl` |
| `confirmDialog({ title, message, confirmLabel, danger })` | Ask before what cannot be undone; resolves `true` or `false` |
| `attachMenu(trigger, items)` | A short list of actions; a sheet on a phone |
| `toast(message, tone)` | Confirm or warn |
| `openPdfPreview({ url, title, filename })` | A printout, with Download and Print |

## Helpers

| Helper | Use |
|---|---|
| `h(tag, attrs, children)`, `cx(...)`, `fill(node, content)` | Building DOM |
| `CARD`, `INPUT`, `LABEL`, `TH`, `TD` | The shared class strings |
| `isPhone()`, `isWide()`, `onLayout(fn)` | When the markup differs between layouts |
| `scrollRow(el)` | A row of tabs or chips that scrolls sideways |
| `PAGE_SIZE` | 25 |
| `icon(name, className)` (`core/icons.js`) | A sprite icon |
| `formatMoney(value)` (`core/money.js`) | An amount for the screen |
| `formatDisplayDate`, `parseDisplayDate`, `wireDateField` (`core/dates.js`) | dd/mm/yyyy |
| `can(screen, action)` (`core/access.js`) | Show a control only with its privilege; the server checks again |

## A list screen

`public/js/sections/static-table.js` is the pattern: `pageHeader` with its actions, `toolbar`, `listView`,
and `openDialog` for Add and Edit, with `confirmDialog` for Delete and `toast` for the result.
