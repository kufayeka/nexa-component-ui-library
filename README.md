# @kufayeka/nexa-component-ui-library — Nexa UI

A themed component library for **Nexa Dashboard**: 43 form, display, feedback, navigation, layout and chart components. It is a normal Nexa plugin, built only on the Nexa component SDK, so it is also the example to follow when you **build your own UI library**.

- **Form**: Button, Menu (nested dropdown button menu in 4 layouts: Cascading flyout, Accordion tree, Rich cascading, Miller columns), Input, Textarea, Number Input, Password Input, Date Time, Date Range, Checkbox, Switch, Radio Group, Segmented Control, Select, Combobox, Slider, Tags Input, Pin Input, Rating, and **Form**: a container that makes them one form (rules, errors, On Submit).
- **Display & feedback**: Text, Heading, Marquee (horizontal / vertical scrolling text & multi-message ticker with seamless loop, scroll-across, bounce, overflow-only mode, edge fade, and Play/Pause/Reset actions), Badge, Tag, Card, Avatar, Stat, Alert, Progress (a bar or a circle), Spinner, Skeleton, Separator, Empty State, Timeline, Fieldset.

- **Layout & Navigation**: Tabs — each tab has a panel you drop components into (the SDK's *slots*); Accordion, Collapsible and Steps — sections that open and close (their height can follow their content); Pagination — IBM Carbon-inspired pagination bar.
- **Embed**: Iframe — another web page (Grafana, a camera, a report), with Logic both ways.
- **Charts**: Line Chart (time series, an axis per series or axes the series share, thresholds, 1 M+ points), State Timeline (machine states, statistics), Bar Chart (grouped / dempet, stacked, 100% stacked, and Pareto 80/20 analysis), Pie / Donut Chart (categorical proportions, center KPI, auto "Others" grouping), Radial & Linear Gauge (dial / linear meter, needle pointer, bounds, threshold zones, target marker), Area & Stacked Area Chart (cumulative volume/flow, 100% stacked, time ruler), Sparkline (compact KPI trend indicator for cards and tables), and Chart (the Cartesian chart: columns / bars / lines / areas / points, stacked or side by side, rows split by a field), and Histogram (statistical distribution and frequency analysis, Freedman-Diaconis binning, normal Gaussian curve overlay, and Six Sigma Cp/Cpk tolerance limits). All are driven item by item from Logic, export CSV / Excel / PNG, and print as they look.

**Letter case.** Two different props, both bindable like any other prop:
- **Text case** (group Style: As typed / UPPERCASE / lowercase / Capitalize) changes only how the words a component *shows* look (CSS `text-transform`; the data is never touched). It is on Text, Heading, Badge, Tag, Button, Stat, Alert, Empty State, Card, Fieldset, Collapsible, Separator, Spinner, Progress, Checkbox, Switch and Pagination. The default is *As typed*, except Badge, whose default stays UPPERCASE (its look before this prop existed). Numbers, units and changes are never transformed: a Stat's value, unit and change stay as they are (`kW` stays `kW`).
- **Case of what is typed** (group Data: As typed / UPPERCASE / lowercase / Title Case) is on **Input** and **Textarea** only. It changes the text while it is typed or pasted, so the value that is checked and written is in that case. Title Case makes every word start with a capital and the rest lower case. The caret stays where the person is typing, an IME composition is left alone, and a value arriving from a tag is not rewritten. Password, Number and Slider do not have it (a password must never be changed silently).

In the editor they are in the palette under **UI · Form**, **UI · Display**, **UI · Layout** and **UI · Charts**.

### Menu

A button trigger (`nexa-ui-menu`) that opens a nested dropdown menu with arbitrary depth.

- **Layouts (`menuStyle`)**: `cascading` (Classic Carbon flyout), `tree` (inline accordion tree with live search filter), `rich` (icon tiles + descriptions + badges flyout), and `columns` (Miller multi-pane card with breadcrumb bar).
- **Items**: native nested list directly in the Inspector's Properties Tree (**Content → Menu items** — click `+` on any item to add nested children, or drag-and-drop onto another item to nest), or bind a nested `{ id, label, description, icon, shortcut, badge, danger, disabled, children: [...] }` array to **Data → Menu items from data**.
- **Design preview**: toggle **Preview open (editor)** on the Menu or on any parent item to preview nested submenus live on the Design canvas (ignored on deployed pages).
- **Two-way value**: `Value (read)` / `Value (write)` holds and writes the selected leaf item's `id`.
- **Events**: `select` (`{ id, label, path, item }`), `change` (`{ value, id, label, path, item }`), `open`, `close`, `writeError`.
- **Actions**: `openMenu`, `closeMenu`, `toggleMenu`.

### Iframe

**Content**
- URL, plus **URL parameters** (a list; each value can be bound, e.g. `{line}` or a tag). An empty value leaves the URL's own value alone.
- **Auto-convert embed URL** (on by default): automatically converts standard URLs of YouTube, Vimeo, Google Docs/Sheets/Slides/Drive, Figma, Loom, Spotify, CodePen into their official embed format so they bypass `X-Frame-Options` blocks.
- **URL converter template**: optional template (e.g. `https://converter.local/?url={url}`) to wrap any URL via a converter or proxy.
- Or **HTML instead of a URL** (`srcdoc`).
- Title (screen readers) and name.

**Grafana preset** (the URL parameters Grafana understands)
- Kiosk mode: off / TV / full.
- Theme: *follow the app's colour mode*, light, dark, or Grafana's own.
- From / To, Refresh, orgId, time zone.
- Dashboard variables (`var-…`).

**Loading**
- `loading` Lazy (loads when near the view) or Eager (loads now); fetch priority.
- "Loading…" until it has loaded.
- A timeout (fires **On Timeout**).
- Reload every N seconds.
- Whether the editor shows the page live or a placeholder.

**Security**
- Sandbox on/off, with every `allow-*` token as a checkbox.
- Referrer policy, `csp`, credentialless.

**Permissions** (`allow=`)
- fullscreen, autoplay, clipboard, camera, microphone, geolocation, screen capture…
- A field for any other permission.

**Messages**
- *Accept messages from*: origins. Empty = the embedded page's own origin; `*` = any.
- *Send messages to origin*.

**Logic events**
- **On Load** (`url`, `count`; it fires again on each navigation inside it).
- **On Message**: `data` and `origin` of a `postMessage` from the page.
- **On Error** and **On Timeout**.

**Logic actions** (Update Component → *Run:*)
- **Reload**.
- **Open URL** (`{ url }`).
- **Send a message** (`{ data, targetOrigin }`, or just the payload), sent with `postMessage` into the page.
- **Set URL parameters** (`{ name: value }`; `null` removes one): e.g. a new Grafana time range without rebuilding the URL.
- **Back / Forward**: only for a page of the same origin; the browser allows nothing else.

Grafana must allow embedding: `allow_embedding = true` in `grafana.ini`, and anonymous or proxied auth for the viewers.

### Form (`nexa-ui-form`)

**The manual: [docs/form/](docs/form/README.md).** Sixteen chapters and a reference appendix, with a table of contents: what a form is, every setting of the Form and of each control that can be in it, rules, errors and state, buttons and sending, wiring with Logic, the Validate node and Zod, a cookbook of 15 worked examples with real pictures (the same screens are in `docs/examples/form-cookbook.nexa.json`, for the Import button of the Screens tab), and a chapter on what to do when something does not work. `test/docs-form.test.js` fails when a chapter is missing from the contents, a picture is missing or unused, or a property, event or action of a form control is not named in the manual; `node scripts/make-form-cookbook.js` makes the pictures and the example project again.

A container that makes the controls inside it one form: it knows their values, which of them are wrong, whether the form can be sent and whether anything changed since it started.

**Build it.** Drop a Form, then drop controls into its slot (its auto layout is a column). Give each control a **Name in the form** (Form tab of its inspector): `email`, or `owner.name` for an object. A control with no name is not part of the form. Every control joins: Input, Textarea, Number, Password, Checkbox, Switch, Radio, Segmented, Select, Combobox, Slider, Tags, Pin, Rating, Date Time and Date Range.

**Rules** (a control's own props, the Form tab): *Required* (and its message), *Shortest text*, *Max length* and *Pattern* (Data tab; inside a form they are rules), the Number's own *Minimum* / *Maximum*, and **Rule (JavaScript)**: the body of a function of `(value, values, form)`; return `true` (or nothing) when it is fine, `false` or a text (the message) when it is not. `values` is every field of the form by name, so a rule can compare fields: `return values.ok + values.reject === values.total || "Does not add up"`. A rule answers at once. What needs the server (is this order number taken?) is Logic's: **On Change** → API Call → the form's **Set errors** action.

**When an error is shown** is the form's *Show errors*: while the user types (the default), when a field is left, or only when sending. Whether the form is **valid** never waits: it is known from the first moment, so a button that waits for it is right even before any error shows. After a failed Send, errors always follow the typing.

**Events** (Logic): On Submit (only when every rule is met; `msg.payload = { values }`), On Invalid Submit (`{ errors, values }`), On Change (a field, after a pause of *On Change delay*: `{ name, value, values, valid, errors }`), On Valid Change, On Changed Change, On Reset.

**Outputs** (the Data tab: where the form writes; bind them to variables): `values` (an object by the fields' names), `errors` (`{ field: message }`), `valid`, `dirty` (differs from where it started) and `submitting`. A Text can read them (`valid={formValid}`), a button can wait for them.

**Actions** (an Update node on the form): Check every rule now, Send the form, Reset, **Set values** (`msg.payload` = `{ email: "a@b.co", owner: { name: "Ann" } }`: loads a record, which is where the form starts from, so it is not a change), **Set errors** (`{ po: "Already used" }`: the server refused an entry; it ends the sending, and the message goes when that field is edited), Clear errors, Focus a field, **Done** (sending is over; `{ reset: true }` also empties the form).

**The Send button.** A Button inside the form has *In a form, this button*: *Sends the form* (checks, then On Submit or On Invalid Submit, shows a spinner while the form is being sent, and can be *Disabled until the form is valid*) or *Resets the form*. *Enter in a field sends the form* is the form's choice.

The usual wiring: **On Submit** → API Call (or a Function) → Update Form **Done**; if the server refuses, API Call's error output → Update Form **Set errors**. Tests: `test/form-browser.test.js`, `test/form-e2e.test.js` (a real Node-RED with this wiring).

### Tabs

- Each tab (Content → Tabs: value, label, icon, disabled) has its own **panel**, a panel of the page. Click a tab header on the canvas to show its panel, then drop components into it. Double click the panel for its auto layout, padding and fill.
- **Value** is the value of the tab shown. Bind it (a variable, a tag) and it works both ways: the binding picks the tab, and a click writes the new value. **On Change** fires when the user switches tab.
- Logic actions: **Show a tab** (`value`), **Next tab**, **Previous tab**.
- Keyboard: ← → (↑ ↓ when the tabs are on the left or the right), Home, End.
- Variants: Line (Carbon), Contained (Carbon), Pills. **Tabs on** (Style) puts the strip on any of the four sides: *Top* (the default), *Bottom*, *Left* or *Right* — the panel always takes the rest. *Fill the width* makes all tabs the same width.
- **Tab area (%)** (Style, the tabs on the left or the right): how much of the width the strip takes, 5 % to 50 % (25 % by default). At 5 % the strip is a sliver: use it when the tabs are icons only.
- **Too many tabs for the width** (the height, with the tabs on the left or the right): they scroll by themselves (Style › *Scroll the tabs when they do not fit*, on by default). A button appears at the end that has more tabs behind it, the mouse wheel over the list moves it sideways (at an end, or with nothing to scroll, the page scrolls as usual), and the tab you choose (a click, the keys, Logic *Show a tab*) is always brought into view. With *Fill the width* a tab stays at least 96 px and the rest scroll, instead of many crushed tabs. Off: the tabs are as before.
- A tab's value names its panel. If you rename a value, that tab gets a new, empty panel. The old panel is kept but hidden until the value comes back. Moving a row up or down is safe: a row keeps its name wherever you put it.
- **A strip that also holds components of its own** — a navbar or a header with a logo, a search box and a user menu beside the tabs — is the **Nav Bar** component. Tabs once carried such rows itself (*Kind: Layout*); a screen saved with them keeps its tabs and loses those rows when it is opened.

### Nav Bar (`nexa-ui-navbar`)

A **navbar or a header**: one strip whose cells are either a **Tab** or a **Layout** frame, so a logo, a search box, a status light and a user menu can sit on the same strip as the tabs. A Tab shows its own panel; a Layout cell is a frame of the page drawn in the strip itself, which you fill by dropping components into it. With no tab at all it is a plain header with one panel below it.

- **Cells** (Content) is the strip, in order. Each row: *Cell* (Tab or Layout), *Value*, *Label*, *Icon* and *Disabled* (tabs), and **Size along the strip**.
- **Size along the strip** is on the cell's own row, for **both** kinds of cell — there is nowhere else to set it:
  - **hug**: as big as its content;
  - **fill**: an equal share of whatever the hugging cells leave. An **empty** Layout cell set to *fill* is a **spacer**: it pushes everything after it to the far end;
  - **a number**: that many px;
  - **a number with a %** (`25%`): that share of the strip’s whole length, so the cell grows and shrinks with the Nav Bar.
  It is the cell's width on a Top or Bottom strip and its height on a Left or Right one. Across the strip a cell always takes the whole of it.
- **The strip is uniform and grows.** Every cell is the same height as the rest, and a cell with more in it makes the whole strip taller — the strip is never a percentage of the component, so resizing the Nav Bar never changes the height of a tab.
- **Strip on** (Style): *Top* (the default), *Bottom*, *Left* or *Right*; the panel always takes the rest. **Strip width** (Style) is how wide a Left or Right strip is; a Top or Bottom strip has no such number, because its height is its tallest cell.
- **Strip shadow** (Style): *None* (the default), *Card*, *Raised* or *Floating* -- the same four a frame's Shadow field offers, under the same names. It is cast towards the content, not always downwards: a Top strip casts down, a Bottom strip up, a Left strip to the right, so the strip reads as lying over the page rather than beside it.
- **Variants**: *Underline* (the default), *Segmented*, *Folder*, *Plain* (a minimal header: no decoration, a line under the strip) and *Sidebar* (a filled block for the chosen row, meant for a Left or Right strip). A variant styles the **tabs only**: it never gives the strip a padding or a gap of its own, which is what keeps every cell the same height.
- **Accent thickness** (Style) is the thickness of Underline's line. **Label alignment** and **Wrap labels** work as they do in Tabs.
- **Value** is the value of the tab shown. Bind it and it works both ways. **On Change** fires when the tab changes. Logic actions: **Show a tab** (`value`), **Next tab**, **Previous tab** — all three walk the tabs and never stop on a Layout cell. Keyboard: ← → (↑ ↓ on a Left or Right strip), Home, End.
- A cell's value names its frame, and a cell keeps its name wherever you move it to, so reordering the strip never empties a frame.

**A small screen.** Nothing is ever moved into a shape you did not lay out:

- **Hide below (px)**, on a cell's row: the cell is left out once the Nav Bar itself is narrower than that number (its height, on a Left or Right strip). It measures the **Nav Bar**, not the screen, so one inside a narrow column behaves correctly too. In the editor the cell is still drawn, faded, so you can select it and change the number. On a page it is simply not there — nothing is re-arranged to replace it.
- **When the tabs do not fit** (Behaviour): *Scroll* (the default) or *Nothing*. It is about the strip only.
- Every property takes a binding, so a genuinely different small-screen navbar is a different **Cells** list at that breakpoint.

**Two navigations, not one.** A Nav Bar has a **strip** and a **drawer**, and each stands on its own:

| | Strip | Drawer |
|---|---|---|
| its cells | **Cells** | **Drawer cells** — its own list |
| its shape | along its side | down the left or the right |
| switched on by | **Show the strip** | **Show the drawer (☰)** |

Either can be off: a strip only, a drawer only, or both at once. The drawer is **not** where the strip's tabs go when they run out of room — what is in it is yours to decide, and it is reached by a **☰** button that floats in a corner.

**One chosen tab, two ways to choose it.** A Tab in the drawer and a Tab in the strip **with the same Value are the same tab**: both light up when it is chosen, and either one chooses it. The Nav Bar has one `value`, one `On Change` and one panel, however many surfaces offer it. Give a drawer tab a Value of its own and it is a tab the strip does not show.

- **Drawer on** (Behaviour): *Left* or *Right*. The ☰ goes to that same corner, and moves to the drawer's inner edge while it is open, so it can always shut it again.
- **Drawer width**: a number of px (`280`) or a **percentage of the Nav Bar** (`40%`), which keeps it in proportion however wide the Nav Bar is.
- **☰ icon**: three bars, three bars with the last one short, three dots, or a grid.
- The ☰ floats rather than sitting in the strip, so it never takes a cell's room — the strip you lay out is the strip you get.
- **Open, the ☰ becomes an ✕ inside the drawer.** While the drawer is what is on show the button belongs to it, so it moves into the drawer's own corner — which is also what keeps it off the strip's tabs.
- **Hide below** works in both lists, so either surface can drop a cell on a narrow Nav Bar.
- A layout cell of the drawer is as tall as what you put in it: the drawer is a column of cells, so one that grew would push the rest out of sight.
- The drawer covers only its own Nav Bar, never the page, so two Nav Bars on one screen do not fight.

Screenshots: `screenshots/navbar-light.png`, `screenshots/navbar-dark.png` (`node screenshots/scripts/navbar.js`) and `screenshots/navbar-responsive-light.png`, `screenshots/navbar-responsive-dark.png` (`node screenshots/scripts/navbar-responsive.js`).

### Accordion, Collapsible and Steps (`nexa-ui-accordion`, `nexa-ui-collapsible`, `nexa-ui-steps`)

Three components that show and hide parts of their content. Each part is a **slot**, a frame of the page: open it on the canvas (click its
header or its step) and drop components into it, as in a Tabs panel.

**Their height can follow their content.** In a Row, Column or Grid, set their Layout › *Height* to **Hug**: opening a section makes the
component taller and pushes what is below it down; closing it gives the room back. Set to *Fixed*, or in a free layout, the component
keeps its box: the open content shares it and scrolls.

**Accordion** — sections under one another.
- Content › *Sections*: value, label, disabled. A section's value names its content (renaming it gives the section a new, empty one; the
  old one is kept until the value comes back). *Several open at once*: off, opening a section closes the one that was open.
  *Open at first*: a section's value (several, with commas).
- **Value** (input / output, two-way with a binding): the open section's value; with *Several open at once*, the list of them.
  **On Change** fires when the user opens or closes a section.
- Logic actions: **Open a section**, **Close a section**, **Open or close a section** (each `value`), **Close every section**.
- Keyboard: Enter / Space on a header opens or closes it; ↑ ↓ Home End move between headers.
- Style: the arrow on the right or on the left; size, colour palette.

**Collapsible** — one section with a header (Content › *Header*).
- **Value**: `true` open, `false` closed (*Open at first*). **On Change** when the user opens or closes it.
- Logic actions: **Open**, **Close**, **Open or close**. On the canvas it is open, so its content can be filled.

**Steps** — numbered steps of a wizard; the current step's content shows under them (or beside them: Style › *Steps on the left*).
- Content › *Steps*: value, label, description, disabled. The steps before the current one show a check.
- **Value**: the current step's value (*Current at first*). **On Change** when the user goes to a step.
- *A click on a step*: goes back to it (a step already done; the default) / goes to it / does nothing (Logic only).
- Logic actions: **Next step**, **Previous step**, **Go to a step** (`value`): wire a Next button's On Click to an Update node with *Next step*.

### Date Time (`nexa-ui-datetime`)

Designed to solve the universal developer UTC bug and provide granular time unit control:
- **Granular Unit Selection**: Choose presets (`Date & Time`, `Date & Time with Seconds`, `Date Only`, `Time Only`, `Year & Month`) or toggle individual units on/off (`showYear`, `showMonth`, `showDay`, `showHours`, `showMinutes`, `showSeconds`).
- **Flexible Format Templating**: Tokenized formatting supporting `YYYY`, `YY`, `MMMM`, `MMM`, `MM`, `DD`, `HH`, `hh`, `mm`, `ss`, `A` (AM/PM), `Z` (offset).
- **Custom Parsing Regex**: Optional regex with capture groups (e.g. `(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})`) for non-standard legacy payloads.
- **Universal UTC & Local Handling**:
  - `timezoneMode: 'utc'`: Stores and presents values in UTC with an indicator badge, eliminating accidental browser local shifts.
  - `timezoneMode: 'local'`: Converts UTC timestamps to operator local time for human viewing and seamlessly converts back to UTC upon write.
  - `outputType`: Writes back as ISO-8601 string (`iso`), Unix epoch ms (`timestamp-ms`), Unix epoch seconds (`timestamp-s`), formatted template string (`formatted`), date only (`utc-date`), or time only (`utc-time`).
- **Carbon-styled Popover**: Flyout calendar grid with month navigation, time spinners, and quick actions ("Now", "Clear", "Done").

### Date Range (`nexa-ui-daterange`)

Built for SCADA historians, batch timeframes, reporting periods, and time-range filtering:
- **Dual-Month Calendar Grid**: Side-by-side synchronized month views (Month M and Month M+1) with month navigation and visual range highlighting (`range-start`, `in-range`, `range-end`, and real-time hover previews).
- **Quick Preset Ranges**: One-click selection sidebar for standard industrial timeframes:
  - *Today*, *Yesterday*, *Last 7 Days*, *Last 30 Days*, *This Month*, *Last Month*, *Year to Date*.
- **Flexible Two-Way Data Binding**:
  - Two individual bindings (`start` and `end`), or a single combined `range` object (`{ start, end }` or `[start, end]`).
  - Automatic error protection: automatically swaps start and end dates if an operator picks an end date earlier than start.
- **Granular Time Option**: Optional time controls (`enableTime: true`) with start & end `HH:mm` spinners for high-precision batch windowing.
- **Universal UTC & Local Handling**:
  - `timezoneMode: 'utc'`: Processes and displays dates in UTC with badge indicator, eliminating browser timezone shifts.
  - `timezoneMode: 'local'`: Converts timestamps to operator local time for human display while safely maintaining UTC on write.
  - `outputType`: Outputs as ISO-8601 strings (`iso`), Unix epoch milliseconds (`timestamp-ms`), Unix epoch seconds (`timestamp-s`), formatted strings (`formatted`), or date only (`utc-date`).
- **Logic Events & Actions**:
  - Events: `change` (with `start`, `end`, `range`, `startIso`, `endIso`, `text`), `open`, `close`.
  - Actions: `setPreset(name)`, `clear()`.

### Pagination (`nexa-ui-pagination`)

Modeled after the official IBM Carbon Design System Pagination specifications and refined for Nexa UI:
- **Variants**:
  - `bar` (Carbon Bar): Full status bar with items per page selector dropdown (`10`, `20`, `50`, `100`), divider line, item range label (`1–10 of 120 items`), page jump selector (`1 of 12 pages`), and icon navigation buttons.
  - `numeric` (Numeric Pages): Classic numbered page buttons (`[<] [1] [2] [3] ... [10] [>]`) with configurable `siblingCount`, active page highlighting, and ellipsis handling.
- **Two-Way Data Binding & Outputs**:
  - `page`: Current page number (1-based, two-way bound to `inputPage` / `outputPage`).
  - `pageSize`: Items per page (two-way bound to `inputPageSize` / `outputPageSize`).
  - `offset`: Computed starting offset `(page - 1) * pageSize` (written to `outputOffset`).
- **Logic Events**: Emits `change` (full payload with `page`, `pageSize`, `total`, `offset`, `limit`), `pageChange`, and `pageSizeChange`.
- **Keyboard & Action Controls**: `next()`, `prev()`, `first()`, `last()`, and `setPage(n)`.

### Data Grid (`nexa-ui-data-grid`)

A sheet like Excel, in the category **UI · Data**: columns **A … Z, AA … ZZ** (up to 702), rows **1 … 1000**, cells with addresses (`B7`). Only the cells in view are drawn (virtual scrolling), so 1000 rows scroll like ten. A new grid is one blank sheet.
- **Sheets (tabs):** a grid is a workbook: any number of sheets, each with its own **name**, **Shown as a tab** (a hidden sheet has no tab, but formulas can still read it and a message can still switch to it), **Mode** (read only or editable, per sheet) and everything a sheet has: its size, cells, rules of types and styles, merges, freeze, borders, locks, column and row sizes, populate rules, area shown, area to sort. What is the same for the whole grid stays one setting: how it saves, whether it can be sorted, found, exported, the formula bar, the tabs. The tabs sit under the sheet like Excel's (`Show the sheet tabs` turns them off; with one sheet shown there are none). **Switching:** the user clicks a tab; Logic sets `Sheet shown` (bind it to a message: a new value switches, and the user's own clicks stay until the next one) or calls the action `selectSheet` (`"Data"`, `{ sheet: "Data" }` or `{ index: 2 }`); `On Sheet Change` (`sheet`, `index`, `previous`) tells. Each sheet keeps its own selection, scroll position, sort and what the user typed while another is on show, and a populate rule fills its sheet whether it is on show or not. **Formulas across sheets:** `=Data!A1*2`, `=SUM('Raw data'!A1:A9)`, `=Data!B:B` (the name is not case sensitive; a name with a space or a quote goes in single quotes); a name that no sheet has is `#REF!`; a loop across sheets is `#CYCLE!`. Renaming a sheet in the Edit grid dialog rewrites the formulas that read it. Every event says which `sheet` it is about, and the actions `setCell`, `setRange`, `clearRange`, `sortColumn`, `getData` (and `selectCell`, `scrollToCell`) take an optional `sheet` (the one on show when it is left out).
- **Typing:** type straight into a cell (a character starts the edit, F2 or a double click edits, Enter commits and moves down, Tab right, Escape cancels, Delete empties). In the **Edit grid** dialog that is the design's content (the `cells` prop); on a page, where the mode allows, it is what the user typed (kept until the page is reloaded).
- **Populate from messages** (the `populate` list; each rule has its own tree: *Where*, *Data*, *Type*, *Text*, *Cell*): a rule starts at a cell (`B2`) and takes a **Value** from a message, a variable or a tag (a binding list, like any prop). One value fills one cell; a list fills the cells after it, **down** or **to the right**; a list of lists is a block; a list of objects is a table (a column per field, `Fields` to name and order them, `Field names first` for a heading row); `At most` caps the cells. A rule can be switched off. A new message covers what the user typed in the cells it fills.
- **Type and style from the message:** the fields of *Type*, *Text* and *Cell* of a rule are what it gives the cells it fills. An element of the value can be a **cell object** `{ value: 12, fill: "red", bold: true, type: "number" }`: the fields in it override the rule's, for that cell only. It can stand in a list, in a block, or as a field of a row of a table (`{ name: "Pump", temp: { value: 93, fill: "red" } }`). *Shape of the value* is automatic (a list of objects that all have a `value` and nothing but type / style fields is a list of cells; other objects are the rows of a table) or forced (a list of values, a table, a list of cell objects). The action `setRange` takes cell objects too. A new message replaces the values and the styles that came with them.
- **Types and styles** (the `cellRules` list, one rule per range, the last rule that sets a field wins for that field; an empty value is "back to the default"): the **cell type** (the default is *general*: what looks like a number is stored as a number; *text* keeps what is typed; number with decimals and a unit, checkbox, choice, date, badge `value:Label:palette`, progress, link, image, button, input) and the style (font, size, bold, italic, underline, strikethrough, text colour, fill, horizontal and vertical alignment, wrap).
- **Layout:** merged cells, frozen rows and columns (any number), borders per range (outer / inner lines, style, width, colour), column and row sizes by rules (`Column sizes`: `B:C`, a width, the smallest and largest it can be dragged to, whether it can be dragged; `Row sizes`: `2:5`, a height, the limits, adjustable, fits wrapped text), with `Column width` / `Row height` as what the rest have. **Area shown** (`viewArea`, e.g. `A1:H20`): the page shows only that area, with its own letters and numbers. The letters and numbers and the grid lines can be hidden. Ranges are Excel text: `B2`, `A1:C10`, whole columns `B:C`, whole rows `2:5`.
- **Editing on the live page:** `Mode` (a setting of each sheet) is **Read only** (the default) or **Editable**, and it can be bound. In an editable grid every cell can be edited unless a lock rule locks it (the last rule wins, so an "open" rule opens one cell of a locked range); a read-only grid edits nothing, a button still acts. Nothing is validated: a value is taken as typed. **Saving** (`saveMode`): *at once* (Enter saves the cell: `On Save` after each one, a paste or a fill once with all its cells), *a small box* under the grid (the changed cells wait, marked in the corner, with Save and Discard), or *when a message says* (the same waiting, no box: the action `save` keeps them, `discard` throws them away). `On Cell Change` tells every change in every mode; `On Save` is the one that means "keep this".
- **Sizes by dragging:** the line between two letters (or two numbers) is dragged like in a sheet (a double click fits the content; with whole columns selected they all follow). In the Edit grid dialog that makes a size rule; on a page it is the user's own view, kept until the page is reloaded, within the smallest and largest (`The user can drag the column widths`, `... the row heights`, and per rule), and tells Logic (`On Column Resize`, `On Row Resize`).
- **Wrap text** (a cell rule): the row grows to fit the text up to its largest height (`Rows grow to fit wrapped text`, per row `Grows to fit wrapped text`); past it, or in a row that cannot be adjusted, the text scrolls in the cell. A wrapped cell is typed in a text area: Enter is a new line, Ctrl+Enter, Tab or a click outside commits, and the row grows while you type.
- **Copy, cut, paste:** Ctrl+C puts the cells in the clipboard as tab-separated text (with quotes as Excel writes them) and as a copy with their values and styles; Ctrl+X also empties the editable ones; Ctrl+V pastes a copy of a grid (values; in the Edit grid dialog also the styles, as short rules) or text from Excel, from the selected cell on, into the cells the mode and the locks allow; one cell pasted over a selection fills it.
- **Fill handle:** the dot at the corner of the selection (in the dialog and on an editable page) is dragged down, up, to the right or to the left: the cells it passes get the values as a series (a number goes up by 1, or by the step between the selected cells; text that ends in a number too: `Item 1`, `Item 2`; everything else repeats) and, in the dialog, the styles. Ctrl held: copy as it is.
- **Sort and find:** with an **Area to sort** (`A1:F200`, the first row a heading or not), a small button appears on the letter of each column of the area on the page: ascending, descending, back to the order of the sheet (`On Sort Change`, or the action `sortColumn`). It is a view: the heading stays, empty cells are last, the cells keep their addresses (a message still fills the cell it was meant for, an edit and every event carry the cell's own address). In the Edit grid dialog **Sort A→Z / Z→A** physically moves the typed cells of the selected rows. **Ctrl+F** opens a search box over the grid: the cells that hold the text are marked, Enter goes to the next (round), Shift+Enter back, a case box, Esc closes.
- **Export to Excel:** the action `exportXlsx` (`{ name: "plant.xlsx" }`), the button in the corner of the letters and numbers (`A button in the corner exports to Excel`), and the **Export .xlsx** button of the Edit grid dialog download the whole workbook as an `.xlsx` (every sheet, in order, with its name and whether it is hidden; the sheet on show opens first), each sheet with: the values (numbers as numbers, checkboxes as booleans, dates as dates), formulas (kept as formulas, with their result next to them, as long as the sheet is not sorted and the area shown starts at A1; otherwise the results), number formats (decimals, units), fonts, colours, fills, alignment, wrap, borders, merged cells, column widths, row heights and frozen panes. It is what the view shows: a sorted column in its order, only the area shown. Not tried in Excel itself here: the files are checked as a zip, as XML, and for the parts of the package Excel needs.
- **Formulas:** a cell whose text starts with `=` is a formula, in any cell type, as in Excel: `=SUM(A1:A5)*2`, `=IF(B2>10,"high","low")`, `=VLOOKUP(A2,E1:F9,2,FALSE)`. They work out by themselves and at once: change a cell and every formula that reads it follows (only what is on show is worked out). Formulas are written in English, with `,` or `;` between the arguments, and can be nested as deep as you like. References: `A1`, `$A$1` (fixed), `A1:B5`, whole columns `B:B`, whole rows `2:2`. The result is drawn as the cell's type: `=A1+10` giving 50 in a *progress* cell is a half bar, in a *number* cell it gets its decimals and unit, in a *date* cell a serial number is a date, in a *choice* or *badge* cell it is the label of the value. A date-typed cell is a serial number to a formula (as in Excel), so `=B1-A1` is the days between two dates. Errors show as their code (`#DIV/0!`, `#VALUE!`, `#REF!`, `#NAME?`, `#N/A`, `#NUM!`, and `#CYCLE!` for a formula that depends on itself); `IFERROR` catches them. Editing a formula shows its text, the cell shows its result; copy, paste and the fill handle move the references like Excel does (a cut does not); a reference pushed off the sheet is `#REF!`. What a message populates is data and is never a formula, even when it starts with `=`; a formula typed, set by the action `setCell` or put in by the Edit grid is. `NOW()` and `TODAY()` keep ticking while a cell with one is on show. `Show the formula bar` puts a line above the sheet with the address and the formula of the selected cell, which can be typed in. The functions (104, `dist/data-grid/xlfuncs.js`): *math* SUM AVERAGE MIN MAX PRODUCT COUNT COUNTA COUNTBLANK ROUND ROUNDUP ROUNDDOWN INT TRUNC ABS SIGN SQRT POWER MOD CEILING FLOOR PI EXP LN LOG LOG10; *logic* IF IFS IFERROR IFNA SWITCH AND OR XOR NOT TRUE FALSE CHOOSE; *text* LEN LEFT RIGHT MID UPPER LOWER PROPER TRIM CONCAT CONCATENATE TEXTJOIN TEXT VALUE FIND SEARCH SUBSTITUTE REPLACE REPT EXACT; *date and time* TODAY NOW DATE TIME YEAR MONTH DAY HOUR MINUTE SECOND WEEKDAY EDATE DATEDIF; *lookup* VLOOKUP HLOOKUP XLOOKUP INDEX MATCH ROW COLUMN ROWS COLUMNS; *conditional and statistics* COUNTIF COUNTIFS SUMIF SUMIFS AVERAGEIF AVERAGEIFS MAXIFS MINIFS MEDIAN VAR VAR.S VAR.P STDEV STDEV.S STDEV.P LARGE SMALL RANK; *information* ISNUMBER ISTEXT ISBLANK ISERROR ISNA ISLOGICAL N. Not there, on purpose: array formulas and spilling, named ranges, other sheets, LET / LAMBDA, financial functions, OFFSET / INDIRECT (a formula reads only what its text says), random numbers. To use a tag or a variable in a formula, populate a cell from it and read that cell. Sorting works on the results; a formula keeps reading the cells of the sheet, not the places the sorted view shows them.
- **Import from Excel:** the **Import .xlsx…** button of the Edit grid dialog reads an `.xlsx` (also one that Excel saved): the choice next to the button says what it brings: **everything** (the default: the file's sheets replace the ones in the dialog, with their types and styles) or **the content only** (the cells and formulas go into the sheet of the same name, which keeps its types, styles, merges, sizes, freeze and populate rules, and is made as big as the content needs; a sheet the grid does not have is added with its content; the grid's other sheets stay). **Undo** takes either back; **Cancel** drops the lot. It takes, for every sheet, the name and whether it is hidden, the values (text, numbers, booleans, dates, errors), the **formulas** (kept when the grid has every function in them, also shared formulas and formulas across sheets; for any other the value Excel worked out stays), number formats (decimals, a unit, dates and times), fonts, colours, fills, alignment, wrap, borders, merged cells, column widths, row heights and frozen panes. What a grid has no place for is left out, and the dialog says what it saw: pictures and charts, conditional formatting, data validation, named ranges, percent formats. Cells beyond row 1000 or column ZZ are left out. The file is read here in the browser (no upload); a zip that would inflate to more than a few tens of megabytes is refused. Not tried against many files from Excel itself: it was tested with the files the grid writes and with a hand-made file written the way Excel writes it (shared strings, rich text, shared formulas, hidden sheets).
- **Selection and keyboard:** click, drag, Shift extends; a column letter selects the column, a row number the row; arrows, Tab, Home / End, PageUp / PageDown, Ctrl+A; Ctrl+C / X / V as above.
- **Events:** `On Sheet Change` (`sheet`, `index`, `previous`), `On Cell Change` (`address`, `old`, `new`, `staged`: a formula is its text), `On Save` (`cells`: `address`, `old`, `new`), `On Discard`, `On Selection Change` (`range`, `address`, `values` up to 400 cells), `On Cell Click`, `On Sort Change` (`column`, `direction`), `On Column Resize` (`columns`, `width`), `On Row Resize` (`rows`, `height`), `On Button Click` (`address`, `action`, `value`), `On Data`.
- **Actions:** `selectSheet`, `setCell` (`{ address, value }`), `setRange` (`{ at, values, direction, header, fields }`: what a populate rule does, from Logic), `clearRange`, `selectCell`, `scrollToCell`, `sortColumn` (`{ column: "B", direction: "desc" }`), `exportXlsx`, `save`, `discard`, `getData` (fires `On Data` with every cell that has a value, by address: `cells` the values (a formula gives its result), `formulas` the text of the formulas).
- **Edit grid…** (the first row of the inspector) opens the real grid in a dialog, with the tabs of the sheets under it (any sheet can be edited by clicking its tab) and a **Sheets** group in the toolbar (**Add**, **Copy**, **Delete**, ◀ ▶ to move the tab) and **Export / Import .xlsx** (the settings of a sheet: *Name*, *Shown as a tab*, *Mode*, its size ... are in the tree under *Sheet*, those of the whole grid under *Whole grid*): a toolbar (**Merge / Unmerge**, **B I U** and alignment, **Freeze** to the selection, **Lock / Open / Reset**, **Borders**) over the grid, and on the right **the same tree and property panel as the editor's Properties**: *Selection* (the type and the style of the selected cells, and the width and height of the selected columns and rows: a change puts a rule on them), the sheet's settings, the populate rules, and the lists of rules. It edits a draft: **Apply** sets only the props that changed, **Cancel** sets nothing; **Undo / Redo** (and Ctrl+Z / Ctrl+Y, 100 steps) take back and bring back any change, including what was typed in a cell and what was dragged. A freeze line that would cut a merge takes it apart, and says so.
- The model is plain functions in `dist/data-grid/` (address, cell-types, populate, sheet, sheets, layout, window, stage, selection, design; for the formulas xlvalue, xlfuncs, formula, calc; for Excel xlsx and xlsx-read), tested in Node: `node test/data-grid-pure.test.js`; the view is tested in Chrome: `node test/data-grid-browser.test.js`.
- Not yet: cells that render a template, saving what a user typed on the server, importing an Excel file on the page (the dialog does it), validation.

### Password Input (`nexa-ui-password-input`)

- **Strict IBM Carbon Alignment**: Styled identically to Text Input with subtle background fill (`var(--nexa-colors-bg-subtle)`), bottom border (`border-bottom: 1px solid var(--nexa-colors-border-emphasized)`), and 2px focus ring.
- **Flush Carbon Reveal Button**: The toggle visibility eye button stretches full height flush to the right border of the field (`margin-right: -var(--px)`), replacing clunky floating boxes.
- **Suppressed Native Browser Overlays**: Suppresses browser-native reveal overlays (`::-ms-reveal`, `::-ms-clear`, and webkit autofill buttons) to guarantee crisp, uncluttered rendering across Edge, Chrome, Safari, and Firefox.

### Line Chart (`nexa-ui-line-chart`)

A time-series chart driven by Logic.

**From Logic** (select the chart; the palette lists its nodes):
- **Line data** (blue): the values, and nothing else.
  - **This data: Append** (one point, an object `{ ts, line1, … }`, added after the points shown) or **Replace** (a list of points `[{ ts, line1, … }, …]`: everything shown is swapped).
  - **The points are in**: `msg.payload` by default.
  - **Inside each point**: type the field of the **time** (`ts`; empty = the moment the message arrives; ms, seconds or an ISO text) and of **each line** (`line1`; a dotted path `meter.kwh` works; empty = that line gets no point). A line never given a field reads its own name.
  - **Try it**: paste a message and the real chart is drawn from it, with "1 point · 3 of 3 lines filled" or what is wrong ("Shift 2: line2 not in the point").
  - Each kind of problem is warned once in the browser console, never once per message.
- **Line settings** (purple): its inspector; tick the settings a message changes.
- **Line actions** (grey): one command each time a message arrives: **Show the last …** (`span`: 15m, 1h, 8h), **Show a time range** (`from`, `to`), **Follow live**, **Clear every line**, **Clear one line** / **Show a line** / **Hide a line** (`series`: its name), **Export** (`format`: csv / xlsx / png), **Add annotation**, **Clear annotations**. A value left empty is read from `msg.payload`.
- The old Update node with **Append points** / **Replace points** per series still works for flows that use it.
- **Chart events:**
  - **On Range Change** {from, to, live, cause}: load what the time shown needs;
  - **On Live / Paused**;
  - **On Hover** / **On Hover End** {time, values}: a crosshair shared with other charts;
  - **On Click**;
  - **On Annotation Click** {id, time, label, color, description}: drill down or trigger workflows from event marker pins;
  - **On Range Select** (Shift + drag);
  - **On Series Toggle**.
- **Series events:**
  - **On Point Click**;
  - **On Threshold Crossed** {direction, value, threshold}: an alarm without a script;
  - **On Stale** / **On Resume**: a sensor went quiet, or came back.

**A series:**
- **Live value**: a tag or a variable; every new value is a point.
- **Data settings:** points kept, **When data is missing** (as the chart, or its own) and cut the line after N ms of silence, stale after N ms, and a **time shift** (yesterday over today).
- **Look:** interpolation (linear / smooth / step / **automatic** / bars / points), step mode (after / before / center), colour (a hex or a theme token), width, dash, opacity, fill, points.
- **Value texts** (its Axis › Numbers): `0=Off, 1=Run, 2=Fault`: the tooltip, the legend and the last value show the text, and the axis ticks are those values (Off / Run), not round numbers.
- **Its Y axis:** **Own axis** (its own scale and axis: position left / right / hidden, title, unit; Range: soft / hard min / max, **zero in the middle** for − and +; Numbers; Spine) or **an axis of the chart's Axes list** that other series share (below).
- **Tooltip:** simple (label, text before / after the value) or an **expression**:
  - `{value} {delta} {min} {max} {avg} {name} {unit} {time}`;
  - `[series]{s2}`: another series at that time, e.g. `round({value} / [series]{flow} * 100, 1) "%"`;
  - `fmt(x, "compact" | "si")`.
- **Id:** fixed (`s1`, `s2`…), the id its nodes use.

**Y axes: own, or shared (the Axes list):**
- By default every series has **its own axis and scale** (Own axis). Several on one side stand side by side; **the first series in the list is closest to the chart**.
- The chart's **Axes** list (its own group in the Inspector) holds axes **any number of series can share**. A series picks one in its **Axis › Y axis** (Own axis, or an axis by name). **Series that pick the same axis are one**: one scale that covers all of them, one drawn axis. Own and shared mix freely: two series on "Power kW", one on "Temperature", one Own.
- An axis has: Name, Id (fixed, `a1`, `a2`…), Colour, Position (left / right / hidden), Title, Unit, Range (soft / hard min / max, zero in the middle), Numbers (its ticks), Spine. Its limits win; a series' own limits are not used while it shares.
- A series that is on an axis shows its own axis fields (Position, Title, Range, Spine) no more; its **Unit, Numbers and Value texts** stay, they are what its tooltip and legend show. A series that names an axis the list no longer has is on its own axis again, nothing is lost.
- With more than one axis, an axis' labels (and its title) take the colour of its series; a shared axis takes its own Colour, else its series' colour when it has just one, else the text colour. A single axis stays neutral.
- A threshold follows the scale of the series it names (on a shared axis: the shared one). Hide every series of an axis and the axis goes.
- Column widths come from the widest label; `axisGap` (Style) is the space between columns.
- The Inspector: the series' **Axis** section (Y axis first; Range, Numbers and Spine inside it) and the chart's **Axes** group.
- Each series has its own Update node in Logic: its axis, range and style can change at runtime. Charts saved before the Axes list are unchanged (the list is empty, every series Own).
- Screenshots (own axes, one shared axis, mixed): [light](screenshots/line-shared-axes-light.png) · [dark](screenshots/line-shared-axes-dark.png).

**When data is missing** (Line, Area and the Column Chart's lines on a time x; the chart's **Data** group, a series can say its own):
- **A 0 is a value, `null` / `undefined` / `""` / a word is MISSING.** A machine that is off and sends 0 is drawn at 0. A value that is missing is no point (it never becomes a 0): the chart remembers when it was missing.
- The chart's **When data is missing**: **Connect** (the default: the line runs across the hole, as before), **Gap** (the line is cut there) or **Gap with a dashed bridge** (cut, and a thin dashed line across the hole says that data is missing).
- **Cut the line after silence (ms)**: with Gap / Bridge, no data for longer than this also cuts the line (a sensor that is switched off sends nothing, not a `null`). 0 = only a missing value cuts it. A series has its own value (0 = the chart's).
- A series can say **Connect**, **Gap** or **Bridge** itself (**As the chart** is the default). A series saved with a "break the line after" and no setting still cuts its line, as it did.
- A live value (a tag) that turns `null` / `undefined` after a value is missing from then on (once), and the next value is a point again. `{ "x": ..., "y": null }` in Append / Set points is missing at that time.
- Area, stacked: a series that is cut adds nothing to the stack in its hole.
- Stats, min / max, thresholds and exports use the points only: a missing value is not in them.
- Screenshots (Connect / Gap / Gap with a dashed bridge on a Line, an Area, a stacked Area and a Column line): [light](screenshots/missing-data-light.png) · [dark](screenshots/missing-data-dark.png).

**Numbers:** per series (its Axis › Numbers):
- as it is · short (1.2K 3.4M 5B) · engineering (k M G: 1 500 kW shows as **1.5 MW**, 0.002 s as **2 ms**) · scientific;
- decimals, the thousands separator, `1,234.5` or `1.234,5` (or the page's language).

**Time axis:**
- the ruler:
  - **two rows** (time + date; the default, and it shows it can be dragged);
  - **navigator** (the whole history small, a window to drag and resize with the mouse or a touch screen);
  - comb, labels only, or none;
- **show time** and **show date** checkboxes (toggle time and/or date independently);
- **date format**: Day D Mon Y (`Sat 03 Oct 2026`), ISO (`2026-10-03`), `DD/MM/YYYY`, or `MM/DD/YYYY`;
- **tick spacing**: Loose (spacious), Normal (balanced), or Dense;
- **ruler height**: percentage of chart height (auto ~12 %, customizable up to 50 %);
- 24 h / 12 h / relative to the newest point; local time or UTC.

**Annotations & Event Markers:**
- Event marker flags with down-pointing pins and vertical dashed lines at key timestamps (e.g. "Shift 1", "Trip", "Batch End");
- Configurable statically via `annotations` prop list or dynamically via actions (`addAnnotation({ time, label, color })`, `setAnnotations([{ time, label, color }])`, `clearAnnotations`);
- Hovering an annotation shows its details in the tooltip and changes cursor to pointer; clicking emits **On Annotation Click**.

**Interpolation Modes:**
- `line`: Direct linear segment between points;
- `step`: Digital square staircase wave (ideal for discrete signals, machine ON/OFF, alarms, recipe stages) with configurable transition point: `after` (standard), `before`, or `center`;
- `smooth`: Monotone cubic spline curve through points;
- `auto` (Automatic): a step while every value of the series is a whole number (on / off, counters, modes), else linear;
- Can be set per series (`variant` / `interpolation`) or chart-wide as default (`defaultInterpolation`).

**Range buttons** (Zoom & pan › *Range buttons above the chart*): a row of spans above the plot (`15m, 1h, 8h, 24h, 7d` by default, any list in *Buttons*); one click shows that span live. Zoomed or panned, a **Now** button brings the newest data back (live: a *Live* mark). The viewer's choice is not saved; Logic does the same with **Show the last …**.

**Zoom & pan:** zoom in / out to at most N, move only where there is data (or within the last N, or anywhere), room after the newest point.

**Gestures** (every time chart: Line, State Timeline). A page full of charts must still scroll:
- **Page first** (default): the mouse wheel and one finger scroll the page, also over a chart. **Ctrl / ⌘ + wheel** (or a trackpad pinch) zooms, a mouse drag pans. On a touchscreen **two fingers** pinch-zoom and pan, a **tap** shows the tooltip (a tap elsewhere hides it). A short hint says so when a plain wheel or one finger moved the page instead. The same rule as a Zoom frame in Nexa Dashboard.
- **Chart first**: the wheel zooms and one finger pans (the page does not scroll through the chart). For a chart that fills an HMI screen. Y axes have **soft** min / max (they grow with the data) and **hard** min / max (fixed).

**Legend** (a part every chart shares, `legend.js`):
- **where**: below, above, right, left, or **inside** the plot in a corner (it keeps to the plot, clear of the axes, the ruler, the ⋮ menu and the last values);
- **a list** (the name and one value: last / min / max / average) or **a table** (a row per series, columns Last / Min / Max / Average, each column on or off);
- min / max / average are over the time shown; click hides a series, Alt+click shows it alone; text size.

**Thresholds** (on the scale of the series each names):
- a **line** (a setpoint), an **upper** or a **lower limit** (a limit colours the values past it in Excel; *Shade past the limit* tints the area beyond it), a **band** from Value to To (a normal range, a target zone);
- the colour is a hex or a theme token; empty: the theme's status colour (limit: error, band: warning, setpoint: info);
- a series crossing a line, a limit or a band's edge fires its **On Threshold Crossed**.

**Last value** (Style › *Last value at the end of each line*): the newest value of each series in a label of its colour at the plot's right edge (ISA-101: the value is always readable); labels that meet move apart; only while the newest point is in view.

**Also:**
- **export** (the ⋮ menu, or Logic's Export action `{ format: "csv" | "xlsx" | "png", range: "visible" | "all", annotations, thresholds }`; each option left out comes from the Properties' Export group):
  - *what is shown* (zoom / pan applied) or *everything it holds*; hidden series are never exported;
  - CSV / Excel: a row per time (to the millisecond), a column per series, an **Annotation** column (each annotation its own row at its exact time);
  - Excel: a value past an **upper / lower limit** gets the limit's colour; an **Info** sheet (title, from / to, time zone, series, limits);
  - PNG: 2× sharp, a title and the time span above, the legend below;
  - which formats the menu offers (CSV / Excel / PNG) is set in the Properties;
- customizable download file name expression / template (`{title}`, `{date}`, `{time}`, `{format}`, `{range}`);
- every point kept (Float64), drawn at pixel accuracy (M4 + an LOD pyramid), 1 M points a series in a few ms;
- the canvas shows sample waves for series without data;
- v1 / v2 charts are migrated.

### State Timeline (`nexa-ui-state-timeline`)

Machine states along time (Running / Stopped / Idle…): one bar per machine, a coloured block per state. Use it for availability, downtime and the OEE of a line.

**States** are defined in the props: a label, a colour, and a match.
- The match is either an exact **value** (`"1"`) or a **range** (`min`–`max`, e.g. 80–1000 = "High").
- The colour is a hex or a theme token (the defaults: the theme's green / red / yellow); empty: the theme's chart palette.
- A value nobody defined shows in the theme's neutral colour, **hatched**, with its own text.

**One block per state.** The same state twice in a row is one block, from its first start to the next change:
- a repeated value is not stored again (Live state or **Append change** `run, run, run` = one Running block); a late change equal to the change after it takes that change's place (the block starts earlier); the first note is kept;
- values of the same state (81 and 85, both "High") draw as one block and count once.

**Rows** (one per machine) are Logic targets. Each row has its own Update node and its own events.
- **Live state:** a tag or a variable. Every *change* becomes a block; the same value again is ignored.
- **Set states** (`setStates`, replaces the row's history). Two shapes:
  - changes: `[{ time, state, note }, …]`, where a `state: null` ends the last block;
  - intervals: `[{ start, end, state, note }, …]`, where a gap between intervals stays empty.
- **Append change** (`appendChange`): `{ time, state, note }`. A late change goes into its place.
- **Clear.**
- **On State Change** `{ from, to, time, label }`, with the row as the target.

**The chart:**
- **Lanes:** one lane per row (combined), or one lane per row and state (split: every state on its own line).
- **Text in a bar** (when it fits): the state, the state and its duration (`Running · 2h 15m`), the duration, the value, or none.
- **Hide blips shorter than** N ms: a state shorter than that (a sensor chattering Run-Stop-Run) is drawn as part of the block before it. Only the drawing: statistics, the legend and exports keep every change.
- **Gaps and stale rows are hatched:** the time between intervals says *No data*; a row with **Stale after** N ms (its Data section) that got no value (or Append) for that long ends its state there and is hatched *Stale* up to now, instead of looking like it still runs. A source that sends changes only needs a heartbeat (an Append of the same state: it merges).
- **Current state chip** beside each row's name (`Stopped · 12m`, in the state's colour; *Stale* when stale). **The chip blinks in** a state you pick (Stopped, Fault): on a page, on screen, while a row is in it.
- **Statistics column** for each lane, over the time shown. Pick any of:
  - **%** of the time;
  - **total time**;
  - **count** (how often it entered the state);
  - **first** and **last**;
  - **now** (the current state and how long it has lasted);
  - a **share bar**: each state's part of the time, in its colour (availability at a glance).

  The state the statistics are about is selectable.
- **The look of the statistics:** the titles' size and colour, the figures' size and colour, and **a column's own look** (a list: pick a column, give it its size, weight and colour: the % big, bold and green as the focus point).
- **Widths:** the name column and the statistics as a % of the width (0 = as wide as their texts); the timeline takes the rest. **Show the timeline** off: only the names and the statistics, two columns (a table of availability per machine).
- **The names:** size, weight, colour, alignment (left / right), and **Wrap a long name** onto the next lines (as many as the lane is high; off: cut with …).
- **Tooltip** on a block: state, start → end, duration, note. On a touchscreen: a tap.
- **On Segment Click** `{ row, state, value, start, end, duration, note }` (the whole block), for drill-down.
- v1 charts: *The state's label in its bar* off becomes *Text in a bar: None*.
- **Legend** (the shared part): below / above / right / left / inside the plot; a list, or a **table of the states** with **%**, **Time** and **Count** over every row in the time shown. A click hides a state's blocks (Alt+click: only this one); the statistics keep it.
- **Range buttons** above the chart (15m … 7d) and **Now**, **annotations**, **zoom & pan**, the **time ruler / navigator**, **Follow live**: the same as the Line Chart.
- **Refresh:** On new data (the default), or Every 100 ms … 30 s. With a ticker, the current block keeps growing up to now. It pauses while you hover, zoom or pan, and when the chart is off screen.
- **Export:**
  - CSV: one row per block (row, state, value, start, end, duration in seconds, note);
  - Excel: the state cells in their colour, plus Summary, Annotations and Info sheets;
  - PNG.

Example: Inject (on open) → Function → Update (row *Filler*, **Set states**):

```js
const H = 3600000, now = Date.now();
msg.payload = [
    { start: now - 3 * H, end: now - 2 * H, state: 1 },
    { start: now - 2 * H, end: now - 1.5 * H, state: 0, note: "Jam" },
    { start: now - 1.5 * H, end: now, state: 1 }
];
return msg;
```

### Column / Bar Chart (`nexa-ui-column-chart`)

Columns (or horizontal bars), lines and target markers over categories, numbers or time: energy per floor, output per shift, plan vs actual, a combo of kWh columns and a temperature line.

**From Logic** (select the chart; the palette lists its nodes):
- **Column data** (blue): the values, and nothing else.
  - **This data: Append** (one point, an object `{ floor, kwh, … }`; a category already shown gets the new value, in its place) or **Replace** (a list of points `[{ floor, kwh, … }, …]`: everything shown is swapped).
  - **The points are in**: `msg.payload` by default.
  - **Inside each point: One value per series**: type the field of the **Category (X)** (`floor`; empty = 1, 2, 3 … as they come; times make a time X) and of **each series** (`kwh`; empty = that series gets no value). A series never given a field reads its own name.
  - **Inside each point: Each row is one value** (rows from a database): **Category** ← `floor`, **Series name** ← `reason`, **Value** ← `minutes`. A series name the chart does not have becomes a new series.
  - **Try it**: paste a message and the real chart is drawn from it, with "3 points · 2 of 2 series filled" or "3 rows · 2 categories · 2 series (Jam new)".
  - Each kind of problem is warned once in the browser console.
- **Column settings** (purple): its inspector (without its Rows); tick the settings a message changes.
- **Column actions** (grey): **Clear every series**, **Clear one series** / **Show a series** / **Hide a series** (`series`: its name), **Export**, and on a time X **Show the last …**, **Show a time range**, **Follow live**, **Add annotation**, **Clear annotations**.
- The Rows prop and the Update node per series (Set data, Set a point, Append a point) still work.

**A series is a Column, a Line or a Target**, on the **left** or the **right** axis. The chart's **Stack** is Off (side by side), Stacked or 100 %; each series says whether it is **In the stack**:
- a column in the stack sits on the ones before it (the first at the bottom); a column out of it stands **beside** the pile;
- a line in the stack is drawn at the **total so far** (the cumulative top); out of it, at its own value (a line has no width: it never stands "beside");
- a **target** is a short thick line across its category (the plan an actual column is compared with); it never stacks and its tooltip row says *(target)*.

**Data: rows, split by a field** (Power BI's legend field). Logic or a bound list gives rows `[{ hour, floor, kwh }]`; in *Data*: the **X field**, the **Y field** (several, comma separated: the wide form), **Split into series by** (`floor`). The x is detected: a category, a number or a **time**.
- A category x: **Category order** as they come / largest first / smallest first / A–Z / Z–A; **Show the top N** (by the total of the series) and **the rest as "Others"**.
- A time x: every point kept in Float64 rings (M4 + LOD, up to 2 000 000 a series); columns group the points into columns of the width the screen allows (average, sum, min, max, last); range buttons, the time ruler, zoom / pan, Live and annotations as the Line Chart.
- Per series (its own Update node): **Set data**, **Set a point**, **Append a point**, Clear, Show, Hide; a **Live value** (a tag). The chart: **Set rows**, **Append rows**, Clear every series, Export.

**The format pane:** Data · Series · Columns (default type, Stack, direction, fill solid / gradient, gaps, width, corner radius) · Lines (curve smooth / straight / step, width, markers) · Y axis · Secondary Y axis (title, log, soft / hard min / max, notation, decimals, gridlines, label colour) · X axis · Time axis · Title · Legend · Data labels · Tooltip · Thresholds · Zoom & pan · Annotations · General · Export.
- **Data labels:** the value, the % of its category (or of its stack), or both; outside / inside the end / centre / inside the base; **the total above a stack**.
- **Thresholds** (on the left or the right axis): a line, an upper / lower limit (*Shade past the limit*; **Colour the columns past it**: a column past the limit takes its colour), a band. Empty colour: the theme's status colour (limit: error, band: warning, line: info).
- **Legend** (the shared part): any position (also inside the plot), a value (Total, Average, Max, Min, Last) or a **table** of them; click hides a series (Alt+click: only this one), **On Series Toggle**.
- **Tooltip:** every series at that category (and the stack's total) or only the one under the cursor; a band or a dashed line behind the category.
- **Events:** On Point Click (a series' own, with the category and value), On Hover, On Series Toggle, and the time events.

Colours are a hex or a theme token; empty: the theme's chart palette. The editor shows sample data on an empty chart. It replaces the old Bar Chart and the layered Chart (2026-10-06, no migration: they were new); a Pareto chart comes later on the same engine.

### Pie / Donut (`nexa-ui-pie`)

Parts of a whole: downtime by reason, energy by area, output by product. **The rules of a good pie are its defaults** (each can be turned off):
- it starts at **12 o'clock** and runs clockwise, **the largest slice first**;
- past **the top N** (6 by default; 5 – 7 read well), and below **a share** you set, the rest is **one grey "Others" slice, always last**; a click on it **opens it** (its slices shown, a chip closes it); its tooltip lists what is in it;
- **a slice is never left without its label**: inside when it fits (the arc *and* the ring's thickness), else **outside on a leader line**; the labels are measured first and the pie sized to leave them room; on each side they move apart so they never overlap (the complaint about Power BI and Ignition pies);
- a **donut's centre** says **the total** (or a slice's %, or a text, with a line under it); **the slice under the pointer** while hovered.

**Data:** **slices**, the items of the shared value model (a Logic target each: Set value, a live tag, the figure over a window, stale; its colour, or a **status** colour: Running green, Stopped red), and/or **rows** from a query (`[{ reason, minutes }]`: the name and value fields, rows of one name added up / averaged / …); **a pie per (field)**: several pies side by side (the downtime of each machine). A listed slice styles the row of its name. **Set rows** from Logic.

**From Logic** (select the Pie; the palette lists its nodes):
- **Pie data:** the one way values go in. Point it at where the data is (`msg.payload`). It takes:
  - slice names with their values, `{ "Shift 1": 42, "Shift 2": 17 }`;
  - a list of rows `[{ name, value }]`;
  - or one number for a slice chosen under Advanced.

  Names are forgiving: `Shift1`, `shift_1` and `SHIFT 1` all fill *Shift 1*, and a slice's Id works too. A name no slice has becomes a slice of its own (Advanced: or is left out). Slices the message leaves out keep their last value (Advanced: or go to 0, or are taken out). A value that is not a number is skipped, with one warning in the browser console. Its dialog has a **Try it** box: a message, and the real Pie drawn from it ("3 of 3 slices filled").
- **Pie settings:** the Pie's inspector (slices' names and colours, legend, centre, …, not the rows: they are data). The settings changed there are applied when a message arrives; everything else stays as designed.
- **Pie actions:** a command each time a message arrives: **Export** (`format`: csv / xlsx / png; empty = `msg.payload`) or **Clear every slice**.
- **Events:** On Slice Click, On Slice Toggle, and each slice's On Click / On State Change / On Stale / On Resume under its name.
- The action behind Pie data, **Set data** `{ data, item, newNames, missing }`, answers `{ applied, skipped }`.

**Look:** donut or pie, the ring width, **a half** (180°, opening down), the space between slices, rounded corners, a hovered slice moving out; labels: name / % / value (any mix), auto / outside / inside, size, % decimals.

**Legend** (the shared part): any position, a list (the % or the value) or a **table** (Value, %); a click hides a slice and the % are of the rest (**On Slice Toggle**). **On Slice Click** `{ name, value, percent, group, id }` (a listed slice also fires its own On Click). Export CSV / Excel (a row per slice) / PNG. In the editor: sample slices (*Sample data*). It replaces the old Pie & Donut Chart (2026-10-06, no migration).

**Rose (Pie, Shape):** *Radius by value* makes a Nightingale rose (equal angles, the radius by the value) or a pie whose angle and radius both follow the value (largest first: a spiral). The **area** follows the value (the radius by its square root), so twice the value looks twice as big; *The smallest slice keeps* a minimum radius. Labels, Others, the legend and clicks work as on a pie.

### Pareto (`nexa-ui-pareto`)

Which causes to fix **first**: downtime by reason, defects by type, scrap by cause. The rules of a Pareto are built in, with no DAX:
- the bars **largest first** (else the cumulative line means nothing), **Others last** whatever its size (past the top N);
- the **cumulative %** on its own axis 0 – 100 %, **ending at exactly 100 %** (from the running sum over the total, the last point forced: no rounding drift);
- a **cut-off line** (80 % by default; the chart shows the real split, it does not assume 80/20) with **"4 of 12 causes = 89 %"**; the **vital few** (up to the cut-off) strong, the trivial many faded;
- the left axis **aligned** to the right one (0 .. the total = 0 .. 100 %, the classic Pareto) or fitted to the largest bar.

**Data:** **rows** from a query (`[{ reason, minutes }]`, added up per category) or an **event log** (`[{ time, defect }]` with no value field: **counted** per category), over a **window** when the rows have a time (this shift, 24 h, 7 days, 30 days; **window buttons** for the viewer; **Set the window** from Logic); **Set rows** / **Append rows** (a new event). Or the categories as items of the shared value model (Logic targets, live values; a category styles the rows' category of its name: its colour or status).
- **Stacked:** a field splits each bar in parts (the defects per shift, per machine), with a legend.
- **Before / after:** a field gives a Pareto per group side by side **in the same category order** (last week and this week: the fix shows).

**Look:** vertical or **horizontal** (long names), the bar / faded / Others colours, the gap, rounded corners; the cumulative line straight / smooth / step / none, an area under it, markers, its % at each point; labels on the bars (value / % / both); axis titles, gridlines, unit, decimals. **Tooltip:** value, %, cumulative %, rank (Others: what is in it; stacked: its parts). **On Bar Click** `{ name, value, percent, cumulative, rank, group }` (a listed category also its own On Click). Export CSV / Excel (rank, value, %, cumulative %, vital few) / PNG. In the editor an empty Pareto shows sample causes (*Sample data*).

**Screenshots:** every chart in light and dark is in [`screenshots/`](screenshots/); `npm run screenshots` draws them again from the current code (the scripts are in `screenshots/scripts/`, one per chart, on the dashboard testkit's harness browser).

### Radar (`nexa-ui-radar`)

Several measures of one thing at a glance, and where it leans: a line's OEE parts, a shift against its target, production per tariff period. The rules that keep a radar honest are built in:

- **The axes in your order** (the order changes the shape; it is never re-sorted to look better), clockwise from the top. From the Axes list, or the rows' fields (wide) / axis names (long) in their order.
- **A fixed scale from 0** (a radar that rescales itself, or does not start at 0, exaggerates): one scale for all (set Max 100 for percentages), or **each axis its own** min / max when the units differ (kWh, pcs, %).
- **Lower is better** on an axis (scrap, energy per piece, changeover): turned round, so **outward = good** on every axis.
- **A target**: one value for every axis, an axis' own, or a series named as the target: a dashed polygon; the points short of it are red, the tooltip shows the difference. An axis' **good band** (from / to): a green stroke along it.
- **Up to 3 series overlaid**; past that (or always) **small multiples**: a radar per series, the columns that give the largest radars.
- **Look:** polygon or circle grid, rings and their values, straight / smooth lines or points only, fill, value labels, colours; at each axis its name, or its name and the first series' value.
- Data: rows wide (`[{ "series": "L11", "OEE": 82, "Quality": 97 }]`) or long (`{ series, axis, value }`), **Set series** / **Remove a series** from Logic, or each axis' live tag (one Live series). **On Point Click** `{ series, axis, value, percent, target, short }`, **On Series Toggle**. Legend part (average % of the scales, axes short of the target). Export CSV / Excel (with the Axes sheet) / PNG. Sample data in the editor.

### Heatmap (`nexa-ui-heatmap`)

When something is high or low: energy per hour of each weekday, OEE per machine and shift, the hours alarms come most.

- **Readings with a time** (the default): send `[{ "ts": 1765000000000, "kwh": 42 }, …]` and the chart puts each reading in its cell itself. **Grid**: hour of the day × weekday (the default; the week starts on Monday, Sunday or Saturday), hour × date, shift × date (shifts start at `06:00, 14:00, 22:00`; a night shift belongs to the date it started), weekday × week, day of the month × month. Every hour (weekday, shift, day) is a column even when it had no reading. **Only the last … days** keeps a recent pattern.
- **Rows that name both sides** (The rows are: Category): `[{ "machine": "M1", "shift": "A", "oee": 78 }]` with Across (X) and Down (Y) fields, in the order they first come.
- **A cell shows** the average (default), sum, maximum, minimum, last value, or the **count** of rows (with no value field: alarms per hour). A missing value is no 0.
- **Colours:** a gradient of one colour (the theme's first chart colour, or yours) from faint = low to strong = high, **Lower is stronger** for downtime or scrap, the scale from / to fixed or the data's; or **Steps** with the theme's status colours (default OEE: below 60 red, from 60 yellow, from 85 green). The scale (a gradient bar or the steps) under the grid.
- **Cells:** the numbers in them (when they fit), gap, corners, unit, decimals, an outline for a cell with no data.
- **From Logic:** the Heatmap data node: the rows, with Time / Value (or Across / Down / Value) typed in the node; **Replace** (a new picture) or **Append** (live readings; the oldest go past **Rows kept**, 100 000). Actions: **Set rows**, **Append rows**, **Clear**, **Export**. **On Cell Click** `{ x, y, value, count }`.
- Tooltip (the cell, what it shows, how many rows), export CSV / Excel (a row per Y, a column per X) / PNG, sample data in the editor (an office's week).

### Waterfall (`nexa-ui-waterfall`)

Where a total goes, step by step: OEE 100 % minus breakdowns, setup, minor stops, speed and quality = 62 %; a budget and what ate it.

- **Rows in the order of the story** (never sorted): `[{ "label": "Planned", "value": 480 }, { "label": "Breakdowns", "value": -42 }, …]`. The **first row is the start** (a bar from 0; off: every row a step from 0); each next row goes **up** (a plus) or **down** (a minus) from where the last one ended. A step with no number is left out, not drawn as 0.
- **Subtotals:** a Subtotal field (optional); a row whose field is yes (`true`, `1`, `"yes"`) is drawn from 0 to the running value (Run time between the losses). **A total at the end** (its label: Total) is added by the chart.
- **Colours from the theme:** up = Good, down = Alarm, start and totals = the first chart colour, or your own; **Down is good** turns them round (costs, scrap). Lines between the bars, bar width, corners, columns or bars across.
- **On each bar:** its value (`+12`, `−8`), its % of the start, both (on two lines when the step is narrow), or nothing; unit, decimals. Value axis, grid lines, From / To.
- **From Logic:** the Waterfall data node: the rows with Label / Value / Subtotal typed in the node (Replace: a waterfall is one story). Actions: **Set rows**, **Clear**, **Export**. **On Bar Click** `{ label, value, running, kind }` (kind: start / up / down / total).
- Tooltip (the step, its value and %, where the total stands after it), export CSV / Excel (Step, Kind, Value, After it) / PNG, sample data in the editor (OEE losses).

### Sankey (`nexa-ui-sankey`)

Where a flow goes: the plant's energy from the grid to the chillers, compressors and lines; material from the silos through the mixers to the products.

- **A row per flow:** `[{ "from": "Grid", "to": "Chillers", "value": 400 }, …]`. The **nodes and their columns come from the rows**: a node nothing comes into is on the left, each step of a path one column on. The same from → to twice is **one flow** (the values added); a flow of 0 or less is not drawn. A node is as big as the larger of what comes in and what goes out (the tooltip says what does not go on: a loss).
- **Loops** are allowed in the data: the small flow that would go back is left out of the picture (it stays in the export).
- **Nodes** (optional list): a node's own label, colour or column; every node of the rows is drawn without being listed. **Ends**: every node nothing leaves on the right (default), or one column after what feeds it. Node width, space between.
- **Flows:** coloured as the node they leave (default), the node they enter, or one grey; strength. **Hover lights up the whole path**: a node or a flow with everything that feeds it and everything it feeds.
- **Labels:** the node names with their value; unit, decimals.
- **From Logic:** the Sankey data node: the rows with From / To / Value typed in the node; **Replace** or **Append** (flows added: the same from → to adds up; the oldest rows go past Rows kept). Actions: **Set rows**, **Append rows**, **Clear**, **Export**. **On Node Click** `{ name, value, in, out }`, **On Flow Click** `{ from, to, value, percent }` (percent of what leaves its source).
- Tooltip, export CSV (the flows) / Excel (the flows and a Nodes sheet) / PNG, sample data in the editor (a plant's energy).

### SPC / Control Chart (`nexa-ui-spc`)

Is the process stable (in control), and is it capable? Measurements or counts from rows (a query) or a live tag.

- **Chart:** I-MR, X̄-R, X̄-S, p, np, c, u, or **Automatic** (n = 1: I-MR, 2 – 9: X̄-R, 10+: X̄-S; defectives: p / np, defects: c / u). Subgroups: each reading, every N, by a field, per interval. The MR / R / S chart under it (can be off).
- **Limits from the process, not the spec:** σ within the subgroups (MR̄ / 1.128, R̄ / d2, S̄ / c4); from every subgroup, **the first N or a time range (locked**: a drifting process does not drag its limits along), or set values. A varying n: stepped limits. **Phases** (a field, or a list of names from a time): each its own limits, a divider.
- **Zones A / B / C**, ±1σ / ±2σ lines; **rules**: Western Electric, Nelson 1 – 8, or picked one by one; a point that breaks one in red with its number; the tooltip says it in words.
- **Spec** USL / LSL / target (on I-MR only: a subgroup mean is not a part). **Capability panel** (can be off): histogram, the within and overall curves, Cp, Cpk, Pp, Ppk (coloured by your thresholds), expected PPM, out of spec; for counts: % defective, PPM, yield / DPU.
- **Notes and exclusions live in your DB:** **On Point Click** `{ key, time, phase, value, rules, excluded, note }` → Logic saves → the `notes` / `excluded` props (or **Set notes** / **Set excluded**) bring them back: a flag on the point (**On Note Click**), an excluded point hollow and out of the limits. The chart keeps nothing.
- **On Violation** `{ key, time, value, chart, rules }` for a NEW point breaking a rule (not the ones there at load, once per point and rule): an andon, a mail.
- Logic: Set rows, Append rows, **Append value**, Reset the zoom, Clear. Drag pans, Ctrl + wheel zooms. Export CSV / Excel (Data, Capability, Rules sheets) / PNG. In the editor an empty SPC shows a sample process with a shift (*Sample data*).

### Scatter (`nexa-ui-scatter`)

How two variables move together and where the process window is: oven temperature against the reject rate, a motor's power against its temperature, pressure against flow.

- **Data:** rows (X / Y fields; group, size, colour value, label and time fields) over a window (window buttons, **Set the window**), or **two live tags**: a point each time one of them changes (kept up to a limit). Logic: **Set rows**, **Append rows**, **Reset the zoom**, **Clear**.
- **Every point is drawn**, not a sample: past a limit (20 000 by default, or always / never) the cloud is drawn as its **density** and the **outliers** (points with nothing near them) still as dots.
- **Points:** colour by group (the palette), by a value (a gradient) or by **time** (old points fade, a drift shows its trail); bubbles from a size field; circle / square / triangle / one shape per group; opacity; the newest live point marked.
- **Fit:** a line, a parabola, exponential or logarithmic, per group or for all, with its **equation and R²**; a line's 95 % confidence band. Around each group its 2 σ **ellipse** or its **hull**.
- **Reference lines and bands** on X or Y (a spec limit, the good window); **quadrants** at the means or at set values, with their names.
- **Axes:** linear or log, min / max, titles and units, gridlines.
- **Interaction:** tooltip (label, group, X, Y, time) and the nearest point ringed; **On Point Click** `{ x, y, group, label, index, row }`; **Shift + drag a box: On Select** `{ count, x0, x1, y0, y1, rows }` with **every** row inside it (the first 1 000 in `rows`); drag pans, **Ctrl + wheel** zooms (a plain wheel scrolls the page), a double click resets. Legend part (points per group, R²; click hides a group, Alt+click shows it alone). Export CSV / Excel (the fits on their own sheet) / PNG. In the editor an empty Scatter shows sample points (*Sample data*).

### Gauge (`nexa-ui-gauge`)

**From Logic** (select the Gauge; the palette lists its nodes):
- **Gauge data** (blue): **The values are in** (`msg.payload`, one object), then per dial the field of its **Value** (`pv1`) and, if the message has one, of its **Setpoint** (`sp1`; empty = the setpoint set in the inspector). A dotted path (`boiler.pv`) works; a dial left empty gets no value; a dial never given a field reads its own name. **Try it** draws the real Gauge: "2 of 2 dials set · 1 setpoint", or what is wrong. Each kind of problem is warned once in the browser console.
- **Gauge settings** (purple): its inspector; **Gauge actions** (grey): Clear every gauge, Export; **Events** per dial: On Click, On State Change, On Stale, On Resume.

A dial per value (pressure, temperature, speed, load), several side by side. A **gauge** is an item of the shared value model, the same as a KPI tile (a Logic target: **Set value**, **Set history**, **Clear**; **On Gauge Click**, **On State Change**, **On Stale** / **On Resume**; a live tag; the figure over a window; value texts; a delta; a target, a setpoint, a normal band; threshold steps; stale), plus its **scale**: min / max, each **soft** (it grows with the data to a round number), and **the ghost**: the lowest .. highest over the window, faint on the track (the peak the value now hides).

- **The dial:** any sweep (180° a half circle, 240° / 270° a classic dial, 360° a ring starting at the top), the track's thickness and colour, rounded ends.
- **The pointer, in any mix:** a **fill** running along the arc (the step's colour, or its own), a **needle** (a line, a tapered blade, an arrow; its length, width, colour, a hub), a **triangle marker** running along the arc **outside** it (pointing in) or **inside** it (pointing out), its size and colour.
- **The scale:** major ticks **automatic, every N, or a list** (`0, 25, 80, 100`), minor ticks between them, **inside / outside / across** the track, their length, width and colour; labels inside or outside (value texts too).
- **The zones** (the threshold steps): a thin ring outside or inside the track, or the track itself coloured; the steps' labels on the dial.
- **The target** (a bar across the track and a triangle), **the setpoint** (dotted across it), **the normal band** (a ring inside the track).
- **The value** in the middle (auto-fit or a size, its weight, the text or the step's colour) with its unit and delta; under the hub on a half dial with a needle. The name above or below; a frame per gauge; columns and gaps.
- Export CSV / Excel (a row per gauge), PNG. In the editor an empty gauge shows sample data (marked *Sample data*).

### Bar Gauge (`nexa-ui-bar-gauge`)

A bar per value, many at once: the level of 12 tanks, the load of every motor. A **bar** is an item of the same value model (above, with its min / max, soft ends and the peak).

- **Horizontal** (the name left, the value right) or **vertical** (a tank: the value above, the name under it).
- **Modes:** **basic** (the bar in the colour of its step), **gradient** (the steps' colours blending along the bar), **LCD** (lit segments, each in the colour of the step it is in; segment size and gap).
- **The track** (the part not reached) and its colour, a **zone strip** along each bar (the steps), the corner radius, the thickness, the gaps.
- **Ticks** across the bars (automatic, every N, a list) and **a shared scale** under (or beside) them when every bar has the same min / max; else each bar's min and max at its ends.
- **The target** (solid) and **the setpoint** (dotted) across a bar, **the normal band** beside it, **the peak** over the window (a faint reach and a mark).
- The names (size, the column's width), the values (size; the step's or the text colour); **sorted** by value or name and **the top N**.
- **On Bar Click** and the other events, export CSV / Excel / PNG, the editor's sample.

The old *Gauge & Meter* (radial + linear in one) is replaced by these two (2026-10-06, no migration).

### Area & Stacked Area Chart (`nexa-ui-area-chart`)

Continuous time-series area visualization built on top of the high-performance `TimeChartElement` engine (shared with Line Chart), providing smooth, hardware-accelerated cumulative and distribution graphics.

**Modes (`mode`)**:
- **Standard (`standard`)**: each series renders an independent continuous filled region down to the zero baseline, with customizable linear gradient fade (`fillType: "gradient"`) or solid color (`fillType: "solid"`).
- **Stacked (`stacked`)**: series values stack cumulatively on top of one another along time, showing total volume, energy load, or network throughput ($\sum Y_i$).
- **100% Stacked (`stacked100`)**: stacks normalize to 100% relative percentage over time, showing shifting proportions across components or power sources.

**Engine Capabilities**:
- Zero-GC Float64 time-series ring buffer (`TimeSeriesRingBuffer`) capable of maintaining 1,000,000+ points without frame drops.
- Interactive time ruler, zoom & pan gestures, time window selector (`"1h"`, `"24h"`, `"7d"`), and live follower.
- Multi-series inspector, hover crosshair, and rich tooltip showing series values and cumulative stack total.

**Logic Targeting (`target: true`)**:
- Each series has its own Update node and the Line Chart's actions, with the same payloads: **Append points** (`{x, y}`, `[{x, y}, …]`, a number = now, or `{ points: [...] }`), **Replace points**, **Clear**, **Show**, **Hide**; and its **Live value** (a tag): each value is a point, `null` / `undefined` after a value is missing (see *When data is missing*). `clearPoints` (the chart's Update node) is kept for older flows.
- Chart-level action: `setChartData({ series: { s1: [...], s2: [...] } })` or direct array `[{ time, s1, s2 }, ...]`.
- Export: CSV, Excel (`.xlsx`), and 2× sharp PNG.

#### Area Chart Function Node Examples

##### 1. Direct Time-Series Multi-Data Payload
```js
// Sets historical points for multiple series at once
const now = Date.now();
const H = 3600000;

msg.payload = {
    series: {
        "solar": [
            { x: now - 3 * H, y: 120 },
            { x: now - 2 * H, y: 340 },
            { x: now - 1 * H, y: 480 },
            { x: now, y: 390 }
        ],
        "grid": [
            { x: now - 3 * H, y: 250 },
            { x: now - 2 * H, y: 180 },
            { x: now - 1 * H, y: 90 },
            { x: now, y: 140 }
        ],
        "battery": [
            { x: now - 3 * H, y: 50 },
            { x: now - 2 * H, y: 80 },
            { x: now - 1 * H, y: 110 },
            { x: now, y: 60 }
        ]
    }
};
return msg;
```

##### 2. Streaming Real-Time Points (Live Append)
```js
// Appends a single new timestamp point to all series
const timestamp = Date.now();

msg.payload = [
    { seriesId: "solar", x: timestamp, y: Math.floor(300 + Math.random() * 50) },
    { seriesId: "grid", x: timestamp, y: Math.floor(150 + Math.random() * 30) },
    { seriesId: "battery", x: timestamp, y: Math.floor(80 + Math.random() * 20) }
];
return msg;
```

---

### KPI / Stat (`nexa-ui-kpi`)

Big values with their context (ISA-101: a value is never shown alone), one **tile** per value: a row of energy KPIs (kWh today, peak kW, power factor, cost), the output of a line against its plan. It replaces the old Sparkline (a KPI with the value hidden is a sparkline).

**Prefix and suffix** (a tile's Numbers, the same in the Gauge and the Bar Gauge): **Prefix** before the number (`Rp`, `$`), **Suffix / unit** after it (`kWh`, `%`), both drawn smaller beside the value: `Rp 1,250,000`, `42,512 kWh`. A value text (`0=Off`) is a word and gets neither.

**Value kind** (KPI tiles only — Gauge, Bar Gauge and Pie keep plain numbers):
- **A number** (the default): formatted with prefix, unit, notation, decimals and value texts as before.
- **A length of time (a duration):** choose the incoming unit (`ms` / `s` / `m` / `h`) and display style (`auto` e.g. `1h 05m`, `h:mm:ss`, `mm:ss`, `Days and hours`, or `The largest unit only` using Decimals). Progress bar to target and delta (as `%` or duration) work; Excel export keeps the raw number with its duration unit.
- **A date / A time of day / A date and a time:** read from Unix ms, Unix seconds, or ISO 8601 text; display as `Short`, `With seconds`, `Long`, `Relative` (auto-refreshing), or a custom pattern (`dd/MM HH:mm`, `[escaped]`) in the viewer's time zone or an IANA zone (`Asia/Jakarta`, `UTC`). Delta is shown as a duration (`▲ 2h 15m`); Excel export writes Date / Date & time cells as Excel serial dates.
- **Text (words, not a number):** displays the latest string directly (batch number, operator, last alarm) from live tags, Set value, or KPI data; numeric-only fields (sparkline, window reducer, delta, target, progress, value texts) are hidden automatically.
- **Value texts (`0=Off`)** still win over duration / date / time formatting when a numeric value matches.

**From Logic** (select the KPI; the palette lists its nodes), as the Gauge's:
- **KPI data** (blue): one object, `msg.payload = { kwh: 1250, pf: 0.92, sp: 1200 }`. **Inside the message**, type per tile the field of its **Value** (`kwh`; a dotted path works; empty = that tile is not set; a tile never given one reads its own name) and, if the message has one, of its **Setpoint** (it replaces the inspector's setpoint until the page reloads; empty = the inspector's). **Try it** draws the real tiles: "2 of 2 tiles set · 1 setpoint".
- **KPI settings** (purple): its inspector.
- **KPI actions** (grey): **Clear every tile** (the inspector's setpoints come back), **Export**.
- The sparkline fills from the values that come; a history is still loaded with the tile's Update node (Set history).

**A tile is a Logic target** (its own Update node, message and events), like a series of the Line Chart:
- **its value:** a **Live value** (a tag; every new value is a point, kept in a Float64 ring), or its Update node: **Set value** (`21.5` or `{ x, y }`), **Set history** (`[{ x, y }]`), **Clear**;
- **the figure shown:** the last value, or the **average / min / max / sum / change / count over a window** (the last 15 min, hour, shift, 24 h, 7 days);
- **numbers:** unit (drawn smaller after the value), notation, decimals, **value texts** (`0=Off, 1=Run`);
- **delta ▲▼:** against the previous value, **the same figure some time ago** (a 24 h sum against the 24 h before), or the target; as a % or a value; *up is good* (green) or bad (red);
- **context:** a **target** with a progress bar (`79 % of 12,000 pcs`), a **setpoint** (dashed on the sparkline), a **normal band** (shaded on the sparkline; outside it is a warning when there are no thresholds);
- **sparkline:** area / line / bars / none over the window, on a **fixed scale** when set (0 – 100 for a %: a small change looks small);
- **stale:** no data for N ms: the tile fades, *Stale · 5m*;
- **events:** **On Tile Click** `{ value, name }`, **On State Change** `{ from, to, value }` (into another threshold step), **On Stale** / **On Resume**.

**The chart:**
- **Layout:** columns (0 = as many as fit, a tile at least 180 px), the space between tiles, a tile = the value **above** its sparkline, **beside** it, or the sparkline **behind** it; left or centred; a frame per tile.
- **Name and value** (Layout): **Name above the value** (the tile above, the default), or **side by side** — a labelled value display, `Pump speed ........ 1,480 rpm` — as **name, then value** or **value, then name** (a divider between). A row has its own styles, each off until picked (they show in the inspector only for a row):
  - **Sparkline in the row:** between the name and the value, faint behind the row, or under the name (a hero row);
  - **Dots from the name to the value** (leader dots, name-then-value only);
  - **State mark:** a dot before the name, a stripe at the edge, or a label chip (the threshold step's label, else Normal / Warning / Alarm), in the threshold colour;
  - **Delta:** coloured text or a coloured chip; **an arrow for the last move** (▲ ▼ ■, green / red by *up is good*); **how old the value is** (`2 s ago`);
  - **Under the name** (when the row is tall enough for two lines): the subtitle, or **min · avg · max** over the tile's window;
  - **The target after the value** (`820 / 1,000 kWh`); the **progress to the target** is a thin bar along the bottom of the row;
  - **Where the value is on its scale:** the row filled as a bar, or a ring at the start. The scale is the tile's sparkline *Scale from / to*, else 0 to its target; without either nothing is drawn (a guessed scale would lie).
  - Without a frame per tile, the rows are a list with a divider under each (not the last). Small chips in one line: a row with Columns = 6.
  - **A long number never breaks a row and is never cut.** When the row is too narrow, things give way in this order: the value's font shrinks (down to 10 px), the age goes, then the label, the delta, the arrow; the number is **written short** (`123,456,789,012` → `123B`, still true); the target goes (also when it would be under 7 px); the name goes (it is truncated with "…" long before, and keeps at least about four letters while it is shown). Only when not even the short number fits, the value shows **`###`**, as Excel does; a tile too small even for that shows no value. **Stale** is kept to the very end: it says the number is old.
- **Value:** auto-fit (as big as the tile allows) or a size, its weight; the name's size; show the name / the value (off: a sparkline only).
- **Thresholds:** steps *from a value on* with a theme status colour (Good / Warning / Alarm / Info / Neutral) or its own colour, for one tile or every tile; **the colour goes to** the value's text, the tile's background, the sparkline only, or nothing.
- **Export:** CSV / Excel (a row per tile: value, unit, state, what is shown), PNG.
- In the editor an empty tile shows sample data (marked *Sample data*); a page with no data shows the tiles empty (—).

### Sparkline Function Node Examples

##### 1. Direct Numeric Array
```js
// Feeds a sequence of recent sensor readings or hourly trend
msg.payload = [23.1, 24.5, 23.8, 26.2, 28.0, 27.4, 29.8, 31.2];
return msg;
```

##### 2. Streaming Live Point Append
```js
// Appends newest reading to live sparkline buffer (maintains sliding window)
msg.payload = {
    action: "appendPoint",
    value: 28.5 + (Math.random() * 2 - 1)
};
return msg;
```

---

### Histogram (`nexa-ui-histogram`)

Distribution and frequency analysis chart for quality control (QC), manufacturing tolerances, and Six Sigma Statistical Process Control (SPC).

**Binning Modes (`binMode`)**:
- **Automatic (`auto`)**: Automatically chooses the optimal bin interval width using the **Freedman-Diaconis rule** ($h = 2 \cdot \text{IQR} \cdot N^{-1/3}$) with fallback to Sturges' formula.
- **Fixed Count (`count`)**: Divides the data range into an exact number of boxes (`binCount: 15`).
- **Fixed Width (`width`)**: Segments data into fixed interval widths (`binWidth: 5` unit intervals).
- **Bounds**: Optional `binMin` and `binMax` limits.

**Quality Control & Six Sigma Capabilities**:
- **Normal Distribution Curve (Gaussian Bell Curve Overlay)**:
  - `showNormalCurve: true`: Calculates the mean ($\mu$) and standard deviation ($\sigma$) of the sample and plots the theoretical Gaussian probability bell curve scaled to bin counts.
- **Specification Limits (LSL, Target, USL)**:
  - `lsl`: Lower Specification Limit (dashed red line).
  - `target`: Target setpoint (solid/dashed green line).
  - `usl`: Upper Specification Limit (dashed red line).
  - `highlightOutOfSpec: true`: Bins outside the specification limits are automatically highlighted with danger color (`#ef4444`) to immediately isolate defects.
- **Real-Time Capability Metrics ($C_p$ & $C_{pk}$)**:
  - The stats bar automatically computes and displays:
    - **$N$**: Total sample count.
    - **Mean ($\mu$)** and **Std Dev ($\sigma$)**.
    - **$C_p$**: Process capability potential ($(USL - LSL) / 6\sigma$).
    - **$C_{pk}$**: Process capability index ($\min((USL - \mu)/3\sigma, (\mu - LSL)/3\sigma)$) with color badge (Green $\ge 1.33$, Amber $1.00 - 1.33$, Red $< 1.00$).

**Multi-Series Comparison**:
- Compare distributions across shifts ("Shift 1" vs "Shift 2") or equipment lines with semi-transparent overlapping bins.

**Logic Actions & Events**:
- **Actions**:
  - `setData(rawNumericArray)`: Replaces data with raw numbers (`[23.1, 24.5, ...]`).
  - `appendValue({ value })`: Appends single point to sliding sample buffer (sliding window).
  - `setBinnedData([{ binStart, binEnd, count }, ...])`: Replaces bins with pre-aggregated SQL/backend intervals.
  - `setLimits({ lsl, target, usl })`: Dynamically updates quality tolerance limits.
  - `clear()`: Clears all data.
  - `export({ format: "csv" | "xlsx" | "png" })`.
- **Events**:
  - **On Bin Click** `{ binStart, binEnd, count, percent, outOfSpec }`: Triggers drill-down inspections or table filters.
  - **On Out of Spec** `{ value, lsl, usl, seriesId }`: Fires alarm when a defect point or bin is detected.

#### Histogram Function Node Examples

##### 1. Batch Product Weight / Dimension QC Test
```js
// Sends 50 random sample bottle weights around 500g target
const samples = [];
const mean = 500, std = 2.0;

for (let i = 0; i < 60; i++) {
    // Normal distribution sample
    const u1 = Math.max(1e-6, Math.random());
    const u2 = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    samples.push(Number((mean + z * std).toFixed(2)));
}

msg.payload = samples;
return msg;
```

##### 2. Streaming Real-Time Sensor Value
```js
// Pushes single temperature reading into sliding buffer (auto re-bins)
msg.payload = {
    action: "appendValue",
    value: Number((24.0 + (Math.random() * 4 - 2)).toFixed(2))
};
return msg;
```

##### 3. Pre-Binned SQL / Backend Result
```js
// Directly feeds pre-calculated distribution buckets from SQL GROUP BY
msg.payload = [
    { binStart: 0, binEnd: 10, count: 5 },
    { binStart: 10, binEnd: 20, count: 28 },
    { binStart: 20, binEnd: 30, count: 85 },
    { binStart: 30, binEnd: 40, count: 140 },
    { binStart: 40, binEnd: 50, count: 92 },
    { binStart: 50, binEnd: 60, count: 22 },
    { binStart: 60, binEnd: 70, count: 3 }
];
return msg;
```

##### 4. Handling Bin Click for Defect Drilldown
Connect a Function Node to the `On Bin Click` event of `nexa-ui-histogram`:
```js
// Payload: { binStart, binEnd, count, percent, outOfSpec }
const bin = msg.payload;

if (bin.outOfSpec) {
    node.warn(`Alert: Operator clicked Out-of-Spec bin [${bin.binStart} - ${bin.binEnd}] containing ${bin.count} rejects!`);
    // Filter defect log table
    msg.filter = { min: bin.binStart, max: bin.binEnd, status: "REJECT" };
    return msg;
}
```

---

## The look

Nexa UI's look is based on **IBM Carbon**: sharp and clear, made a little softer (4px corners, clear focus rings, a little depth on tiles and menus). You can tell it apart by:

- **fields** with a gray fill and a line along the bottom; a 2px ring when focused;
- **buttons** with the text on the left and the icon on the right (Primary / Secondary / Tertiary / Ghost);
- small, slightly spaced-out **labels** (12px) above the controls;
- a **checkbox** filled with the text colour, a **green toggle**, a **content switcher** whose chosen segment is inverted;
- **notifications** with a coloured bar on the left and a light tint behind them;
- **IBM Plex Sans** for text and **IBM Plex Mono** for numbers and readouts (Stat, the slider's value, times).

IBM Plex comes with the package (`dist/fonts`, SIL Open Font License, see `OFL-IBM-Plex.txt`). The dashboard's default theme uses the Carbon palettes (blue 60 `#0f62fe` as primary, the Carbon grays) and Carbon's White and Gray 100 as light and dark. If you want another look, change the theme (Theme tab) or install another UI-library plugin.

## Install

Put the package next to `@kufayeka/node-red-nexa-dashboard` (it needs the dashboard's SDK) and restart Node-RED:

```
npm install @kufayeka/nexa-component-ui-library   # or: copy the folder into node_modules/@kufayeka/
```

The plugin serves `dist/` to the editor and to every deployed page. Nothing to configure.

## Every property is data-driven

The SDK's property kit does this for every field of every component, with no code in the component:

| In the panel | What it does |
| --- | --- |
| **⛓** | Binds the prop to a **Variable**, a **Tag** (Sparkplug, OPC UA…), the **Message** (`{msg.payload.x}`) or an **Expression** (`"Line {line}: {speed} rpm"`). A bound prop has a **Fallback**, shown while the binding has no value. |
| **📱** | A value **per breakpoint** (xs … 3xl, the Breakpoints tab), e.g. Size `lg` on the desktop and `sm` on a phone. |
| **◆** | A **theme token** instead of a value: colours, font sizes, weights, spacing, radii (`{token:colors.primary.solid}`). It follows the app's theme and light / dark. |

**Form controls read and write their value (two-way):**

- **Value (read)** — a tag, a variable or the message — is what the control shows.
- **Value (write)** is where the user's change goes. Empty: back to Value (read). A Slider bound to `{speed}` changes `{speed}`, and everything bound to `{speed}` follows.
- Unbound, a control keeps its own value, starting at **Default value**.
- Text fields write on Enter (or on leaving the field), with validation, a pending state until the tag confirms it, and a write error shown under the field.
- Every control has **On Change** (Logic) with `msg.payload.value`. The text fields (Input, Textarea, Number, Password) fire it **while typing**, once the user pauses (**On Change delay**, 300 ms by default, 0 = every key), with `value`, `text` and `valid`, for example to check a password's strength as it is typed; leaving the field sends the last one at once. Their separate **On Commit** fires when the value is written (Enter, or blur when that is on). Some have more: On Click, On Complete (Pin Input), On Slide, On Open / On Close (Select), On Action (Card, Empty State), On Close (Alert, Tag).

**The field** of a form control is built in: Label (top or left), Helper text, Invalid + Error text (bind Invalid to a check), Required (`*`).

**Options** (Radio Group, Segmented, Select, Combobox) come from the Options list, or from data: bind **Options from data** to an array (strings, or objects with the value / label fields named in Content). The Timeline's steps work the same way.

## How it looks, and how to change it

A component's structure is the library's: accessible (keyboard, focus, ARIA; the Select, Combobox, Slider, Tags / Pin Input and Rating use zag.js through the SDK) and consistent. You change its look in three layers, from the most common to the most special:

1. **Its props**:
   - `variant`:
     - for a button: solid (primary) / secondary / outline (tertiary) / ghost / subtle / plain (link);
     - for a field: filled / outline / flushed;
     - for a checkbox, radio, segmented control or slider: neutral / brand (palette);
     - for an alert: inline / subtle / outline / solid (high contrast);
     - for a card: tile / accent / outline / elevated;
   - `size` (xs … xl: height, padding, font, icons);
   - `colorPalette` (any palette of the theme: primary, gray, red, green…);
   - `radius` (a radius token).
2. **The app's theme** (the Theme tab). Every colour and size here is a design token. Change the primary palette and every primary button follows; switch to dark mode (`$colorMode`) and everything follows.
3. **Custom CSS**: ONE field in every component (*Custom CSS*). Its **Edit…** opens a dialog with a CSS editor and two buttons:
   - **Load CSS** puts the component's own CSS in the editor (its base look and its own rules, with the real selectors and the theme's variables), to edit;
   - **Reset CSS** empties it.

   **Done** saves the text in this component only (in the screen, `flow.json`). A component you do not touch keeps no copy of the library's CSS, so a newer library still reaches it. What is saved is applied **after** the library's own styles (an adopted stylesheet, last), so a rule with the library's own selector wins: `.btn { border-radius: 20px; }`. Use the theme's CSS variables to stay themeable: `color: var(--nexa-colors-fg-muted);`.

   The older per-part and per-state fields (*Control CSS*, *Label CSS* ...) keep working in screens that already use them, and show in the inspector only where they hold text; new work goes in the one field (a part is `:host [part~="label"] { ... }`).

### Density: the frame decides how tight its components are

A **frame** has a *Density* (Auto layout -> Density, 10 % to 100 %). It is not set on the component and there is no
prop for it: everything inside the frame follows it.

At 50 % a component's height, inner padding, font and icons are half what they were, and so are the frame's own
padding and gaps. Nesting multiplies: a frame at 50 % inside another at 50 % draws at 25 %.

It is **not a zoom**. The frame keeps the width it was given, nothing is scaled as a picture, text stays sharp and
selectable, and the layout still reflows -- the numbers the component is built from are simply smaller, so more fits
in the same space. A screen that sets no density is drawn exactly as before.

A length you set in a property (a Heading's font size, a Card's padding, a Divider's thickness) follows it too.

For a component of your own: the sizes come from `--fs`, `--fs-label`, `--h`, `--px`, `--gap` and `--icon` in
`core.js` `BASE_CSS`, which already carry the density -- use them and you get it for nothing. A size variant sets
the `--*-base` values, never the final ones. Only a length you write from a prop needs it applied by hand:
`calc(${num(p.fontSize, 14)}px * var(--nexa-density, 1))`.

**A chart follows density in its TEXT only.** Its legend, tooltip, menu, range buttons, axis labels, tick numbers
and value texts all get tighter; the plot itself -- the margins around it, the width of a bar, the length of a tick
-- keeps the size you arranged. A chart you have already laid out does not move when a density is set on the frame
around it.

Chart text does not shrink as far as the frame does, on purpose. An axis label is the smallest text on a page at
full size, and halved it cannot be read, so the density is softened -- a frame at 50 % draws its chart text at
75 % -- and held at 8px. A chart whose numbers cannot be read has lost the thing it is for.

For a chart of your own, on `ChartElement` or `TimeChartElement`, there is nothing to do: the stylesheet multiplies
by `--ch-d`, and every `ctx.font = "..."` you write is rescaled for you where the canvas context is made. If you
need the number itself -- to leave room for a label, say -- `this.densityScale()` gives it, and
`this.denseFont(px)` gives a text size already softened and floored.

## Build your own UI library

This package is the template. Keep the same structure, and take **everything** from the SDK, never from npm or a CDN: Lit (`html`, `css`), `defineComponent`, `NexaElement`, `FieldController`, `theme`, `zag`, `assetUrl`.

```
my-nexa-ui/
  package.json              "node-red": { "plugins": { "my-nexa-ui": "widgets/plugin.js" } }
  widgets/plugin.js         require("@kufayeka/node-red-nexa-dashboard/sdk/package")(RED, { id, name, dir, modules: ["index.js"] })
  widgets/plugin.html       <script type="module" src="my-nexa-ui/vendor/index.js"></script>
  dist/index.js             imports your modules
  dist/core.js              your shared pieces (see below)
  dist/form.js, display.js  defineComponent(...) calls
  test/browser.test.js      withHarness(...) from the SDK testkit
```

**`dist/core.js` holds what every component shares.** Use this library's as a start:

- **Common props** — `sizeProp()`, `paletteProp()`, `variantProp()`, `radiusProp()`, `FIELD_PROPS`. Give a size prop `tokens: "fontSizes"` (or `"spacing"`, `"radii"`) and the panel offers the tokens.
- **`BASE_CSS`** — the size scale as CSS variables on `:host([data-size=…])`, the field's layout.
- **`UIElement`** (extends `NexaElement`) — sets `data-size` / `data-variant` on the host and the palette as `--cp-solid`, `--cp-subtle`, `--cp-fg`… (`applyPalette`). It also sets the semantic colours `--fg`, `--bg`, `--bd`… (`applySemantic`), each the theme's CSS variable with its value in the current mode as the fallback.
- **`ValueState`** — the two-way value of a control that is not a text field: bound, pending, local.
- **`field()`** — the label / helper / error around a control. **`part()`** — a Custom CSS part.
- **Icons** as inline SVG. Font Awesome does not reach into a shadow root.

**A component, in short:**

```js
import { defineComponent, html, css } from "../../nexa-sdk/nexa-component-sdk.js";
import { UIElement, BASE_CSS, sizeProp, paletteProp, variantProp, part } from "./core.js";

export const chip = defineComponent({
    id: "my-ui-chip", label: "Chip", category: "My UI", icon: "fa fa-circle", size: { w: 100, h: 32 },
    cssGroup: "Custom CSS", css: "",
    properties: {
        text: { type: "string", default: "Chip", group: "Content" },
        variant: variantProp([{ value: "solid", label: "Solid" }, { value: "subtle", label: "Subtle" }], "subtle"),
        size: sizeProp("sm"), colorPalette: paletteProp("gray"),
        gap: { type: "number", default: "{token:spacing.2}", tokens: "spacing", unit: "px", group: "Style" }
    },
    events: { click: { label: "On Click" } },
    parts: { chip: part("The chip", "chip") },
    view: class extends UIElement {
        static styles = [BASE_CSS, css`
            .c { display: inline-flex; gap: var(--g); padding: 0 var(--px); border-radius: 9999px; }
            :host([data-variant="solid"]) .c { background: var(--cp-solid); color: var(--cp-contrast); }
            :host([data-variant="subtle"]) .c { background: var(--cp-subtle); color: var(--cp-fg); }`];
        render() {
            return html`<span class="c" part="chip" style="--g:${this.p.gap}px" @click=${() => this.fire("click")}>${this.p.text}</span>`;
        }
    }
});
```

**Rules that keep a library consistent:**

- **Colours come from the palette roles or the semantic colours**, never hard-coded: `--cp-solid`, `--cp-contrast`, `--cp-subtle`, `--cp-muted`, `--cp-fg`, `--cp-border`, `--cp-focusRing`; `--fg`, `--fg-muted`, `--bg`, `--bg-muted`, `--bd`, `--panel`, `--err`. Then light / dark and the app's theme work by themselves.
- **Sizes come from the size scale**: `--h`, `--px`, `--gap`, `--fs`, `--icon`, `--r`.
- **Defaults that are design decisions are tokens**: `{token:colors.fg}`, `{token:fontSizes.2xl}`, `{token:radii.md}`. The SDK resolves them in the current mode, also when the host did not.
- **Every visible piece has a `part="…"`** and, if users may restyle it, a `part()` entry.
- **Behaviour** — keyboard, focus, ARIA — comes from the platform (native inputs) or zag.js (`zag.ZagController`, `zag.spread`). See docs/SDK.md §11c of the dashboard.
- **Test in a real browser** with the SDK testkit: `NexaTest.mount`, `setTag`, `setVariable`, `setMode("dark")`, `item().writes / events`.

## Tests

```
npm test                       # the plugin lint, then 63 headless-Chrome tests (build the dashboard first: npm run build there)
npm run test:chart             # charts end to end: a real Node-RED, the charts driven by Logic, live tags, exports
node test/tags-e2e.test.js     # tags end to end (~1 min): a real Node-RED, MQTT broker and Sparkplug edge
node test/docs-form.test.js    # the Form manual is complete: contents, pictures, example project, every property named
node scripts/make-form-cookbook.js   # makes the pictures and docs/examples/form-cookbook.nexa.json again, from real screens (a few minutes)
node test/form-e2e.test.js     # the Form end to end (~30 s): a real Node-RED, the form wired with Logic (submit, server errors)
node test/disclosure-e2e.test.js   # Accordion / Collapsible / Steps end to end (~30 s): Hug in a Column pushes what is below, Fixed keeps its box
node test/mqtt-e2e.test.js     # plain MQTT topics end to end (~30 s): a real Node-RED and broker
```

`test:chart` checks the Line Chart and the State Timeline on a real page:
- each series' / row's own Update node (append / replace / set states);
- events to Logic (threshold crossed, stale / resume, state change, range change);
- a live Sparkplug tag;
- exports started from Update nodes (CSV / Excel / PNG, the downloads captured and read).

`tags-e2e` starts its own Node-RED in the temp folder on ports 1899 / 1898 and an MQTT broker (aedes) on 1893. It never touches your `data/`. A simulated Sparkplug edge answers each write like a PLC: it applies it and reports it back.

It checks every component that reads or writes a tag, both on the screen and inside a Tabs panel:
- the tag's value is shown;
- a change at the device shows;
- the user's input is written with the right value and format (a tag holding JSON text gets JSON text back);
- the echo is shown;
- when the device dies, the value shows `???`, and it comes back on rebirth.

**Run it after any change to a component's tags.**

It covers:

- every component registers and draws, with no console error;
- the two-way value of every form control;
- the zag widgets by pointer and keyboard;
- the theme's palettes, tokens and dark mode;
- the inspector (⛓ / ◆ on the fields, the tabs).
- the charts: data shapes, item actions and events, statistics, tooltips, export, the editor's zoomed canvas, gestures (wheel, touch), print.
