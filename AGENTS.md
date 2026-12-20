# Rules for AI agents (and people) changing this plugin

This is a Nexa component plugin (`@kufayeka/nexa-component-ui-library`). Every change follows **the plugin rules**:
`@kufayeka/node-red-nexa-dashboard/docs/PLUGIN_RULES.md` (in this workspace:
`../node-red-nexa-dashboard/docs/PLUGIN_RULES.md`). Read it before you edit. The SDK reference is
`../node-red-nexa-dashboard/docs/SDK.md`.

## Before you edit (mandatory)

1. Say the change in one sentence, and pick its type (PLUGIN_RULES §8): new component, new prop, behaviour change, bug fix, removal, restyle, SDK change. One type per change.
2. Read the component's whole definition, `test/browser.test.js`, and what uses it.
3. A new component, or a change to what a component does on a page or how it looks, is the user's decision. Ask first.

## Red lines (never, unless the user said yes to that case)

- Rename, remove or retype a stored component id, prop key, input / output prop, event, action, slot, part or state. Changing a `default` counts too. The only way is `version` + `migrate` + a test (PLUGIN_RULES §5).
- Write an `inspector:`, import anything other than `../../nexa-sdk/nexa-component-sdk.js` and this plugin's `./x.js`, or use `NEXA.registerComponent`.
- Use `setInterval` (use `this.every`), network calls, browser storage, `eval`, `RED`, `document.querySelector` in `dist/`. A justified exception is written in the code: `// nexa-lint-allow <rule>: <reason>`.
- Edit another plugin, Node-RED core, or put component code into `node-red-nexa-dashboard`.
- Weaken or delete a test to make a change pass.
- Run anything against the user's `data/` or live Node-RED (1880 / 1881). Test in an isolated Node-RED (1899 / 1898).
- Commit with AI attribution, or push without being asked.

## Done means

- `npm test` is green. It runs `npm run lint` (`sdk/lint-plugin.js`) first, then `test/browser.test.js`.
- An SDK change: `node test/run-all.js` in the dashboard is green too, and every plugin's `npm test`.
- Tags, bindings or writes changed: `nexa-component-ui-library/test/tags-e2e.test.js` is green.
- Something visible changed: an e2e with screenshots you looked at.
- README updated (what each component does, its props, inputs, outputs, events).
- Memory updated with every progress update: an entry at the top of the workspace's `.agents/memory/history.md` (date, what, why, commits), plus a decision file for a new user decision.
- A bug fix comes with a test that failed before the fix.

## This plugin

- Modules:
  - `dist/`: containers.js core.js datetime.js disclosure.js display.js embed.js form.js form-box.js menu.js navbar.js pagination.js ui-library.js;
  - `dist/data-grid/`: data-grid.js (the Data Grid: the view and its definition, a sheet like Excel), and the pure model beside it: address.js (A1 addressing, ranges, sizes of the sheet), sizes.js (the rules of column widths and row heights: limits, adjustable, fit), cell-types.js (what each cell type shows and what an edit stores), populate.js (a value from a message laid down from a cell), sheet.js (the values by layer, the rules of types and styles, the style CSS, the area shown, the lists of the props as numbers), layout.js (merges, freeze, borders, locks), window.js (virtual scrolling), stage.js (staged edits), selection.js (selection, keyboard, copy), sort.js (sorting by a column, finding), xlvalue.js (the values of a formula: errors, ranges, conversions as Excel does them, dates as serial numbers, SUMIF criteria), xlfuncs.js (the closed list of functions of the formulas: no eval, nothing outside it can run), formula.js (the text of a formula to a tree, working a tree out, and moving the references of a formula when it is pasted or filled), calc.js (the calculation of a sheet: each cell once, only when asked, `#CYCLE!` for a loop), sheets.js (the list of sheets: names that are valid in Excel and different, which one is on show, add / remove / move / copy / rename), xlsx-read.js (an .xlsx read into sheets: the zip with the browser's DecompressionStream, a small XML reader, shared strings, styles, formulas whose functions the grid has, with warnings for what it cannot take), xlsx.js (the workbook as the files of an .xlsx, any number of sheets: styles, formats, merges, sizes; the zip is the chart's zipStore), clipboard.js (tab-separated text and the grid copy), fill.js (the fill handle: series), design.js (what the Edit grid dialog does to the design), fields.js (the fields of the stored lists: one schema for the inspector and the dialog), editor.js (the Edit grid dialog: a `defineInspectorWidget` with the kit's tree and properties, editor only); test/data-grid-pure.test.js (Node) and test/data-grid-browser.test.js (Chrome);
  - `dist/chart/`:
    - core.js (ChartElement: the shared look, numbers, times, the export menu);
    - time-chart.js (TimeChartElement: time, ruler, zoom / pan, the range buttons, annotations, gestures, the frozen clock, print);
    - props.js (the shared props / events / actions);
    - legend.js (the legend part: props, list / table markup, placement around / inside the plot; its look is in core.js CHART_CSS);
    - time.js, buffer.js, export.js (the xlsx writer);
    - rows.js, stack.js, curves.js (pure: rows -> columns split by a field, stacking, nice ticks, monotone curves; test/chart-pure.test.js, no browser);
    - axes.js (pure: shared Y axes), gaps.js (pure: missing data on a time chart: Connect / Gap / Bridge, the runs of a series, the inspector fields; the buffer's `breaks` are the times a value was missing);
    - line.js (Line Chart), state.js (State Timeline), column.js (Column / Bar Chart: columns, lines, targets; stack or side by side; the engine of the old layered Chart), pareto.js (Pareto: rows / an event log counted over a window, cumulative to exactly 100 %, cut-off, vital few, stacked, before / after), pie.js (Pie / Donut: slices on ReadoutElement or rows; Others, labels that never vanish, small multiples), radar.js (Radar: axes list or rows, shared / per-axis scale from 0, lower-is-better turned round, target polygon / series, short points, good bands along the spokes, small multiples past 3 series, smooth closed Catmull-Rom), spc.js (SPC: I-MR / X̄-R / X̄-S / p / np / c / u on spc-core.js, phases, locked baselines, rules, capability panel; notes / excluded only from props, On Violation once per new point), spc-core.js (pure: constants, subgroups, autoType, analyse, checkRules, capability), scatter.js (Scatter: every point in Float64 arrays, density + outliers past a limit, fits / ellipse / hull from fit.js, references, quadrants, box select of every row, two live tags), fit.js (pure: least squares line / parabola / exp / log with R² and a band, a group's ellipse and hull), gauge.js (Gauge: dials on ReadoutElement), bargauge.js (Bar Gauge: basic / gradient / LCD bars on ReadoutElement), area.js (Area & Stacked Area Chart), readout.js (ReadoutElement: the base of the value charts: items as Logic targets with their data, reduce over a window, delta, threshold steps, a scale with soft ends and ticks, auto-fit text, value texts, export), kpi.js (KPI / Stat: tiles, including duration / date / time / datetime / text value kinds; replaces the Sparkline), kpi-row.js (a KPI tile as a row: planRow, the pure plan of who gets which width with the order things give way, and drawRow; test/kpi-row-browser.test.js), value-format.js (pure: formatDuration, momentMs, formatPattern, formatRelative, formatMoment for KPI tiles and State Timeline's fmtDuration), histogram.js (Histogram), heatmap.js (Heatmap: readings with a time bucketed into hour × weekday / date / shift / week / month, or category rows; average / sum / max / min / count / last; gradient or status steps), waterfall.js (Waterfall: start, steps up / down from the running value, subtotals, the total; labels wrapped and kept inside), sankey.js (Sankey: nodes and columns from from / to / value rows, loops cut at the small flow back, relaxed layout, Path2D flows, hover lights the whole path; sankeyModel is pure);
    - index.js (every chart).

    A new chart is its own file there, on ChartElement or TimeChartElement.
- Skills (in the workspace's `.agents/skills/`): `nexa-ui-library` for a component, `nexa-chart-development` for a chart, `nexa-debugging` for a bug.
- Tests: `test/browser.test.js` (SDK testkit, headless Chrome; `npm test` runs the lint first), `test/chart-e2e.test.js` (`npm run test:chart`: charts on a real Node-RED driven by Logic), `test/tags-e2e.test.js` (tags end to end).
