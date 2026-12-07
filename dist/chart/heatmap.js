// Nexa UI — Heatmap: WHEN something is high or low (energy per hour of each weekday, OEE per machine and shift, the hours
// alarms come most).
//
// Two ways to give it data, both rows:
//   - From time (the default): readings that carry a time ([{ ts, kwh }]). The chart puts each in its cell itself: the hour of
//     the day across, the weekday down (or the date, the shift, the week, the month), and works out each cell (average, sum,
//     max, min, count, last). No query has to group anything.
//   - Category: rows that name both sides ([{ machine, shift, oee }]): a cell per pair, in the order they first come.
// Colours: a gradient of one colour (the theme's first chart colour unless chosen) from faint to full, or steps (OEE: below 60
// alarm, 60 – 85 warning, from 85 good) with the theme's status colours.
import { html, css, formatValue } from "../../../nexa-sdk/nexa-component-sdk.js";
import { PREFIX, part, defineUI } from "../core.js";
import { ChartElement, chartCommon, opt, numOr } from "./core.js";
import { exportProps } from "./props.js";
import { STATUSES, stepOf } from "./readout.js";
import { toMs } from "./rows.js";
import { xlsxBlob } from "./export.js";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const BUCKETS = [
    ["hour-weekday", "Hour of the day × weekday"],
    ["hour-date", "Hour of the day × date"],
    ["shift-date", "Shift × date"],
    ["weekday-week", "Weekday × week"],
    ["day-month", "Day of the month × month"]
];
const AGGREGATES = [["avg", "Average"], ["sum", "Sum"], ["max", "Maximum"], ["min", "Minimum"], ["count", "Count of rows"], ["last", "Last value"]];
const pad2 = (n) => (n < 10 ? "0" : "") + n;
const dateKey = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());

// The ISO week of a local date ("2026-W49"): the week that holds its Thursday.
function isoWeek(d) {
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
    const first = new Date(t.getFullYear(), 0, 4);
    const week = 1 + Math.round(((t - first) / 86400000 - 3 + ((first.getDay() + 6) % 7)) / 7);
    return t.getFullYear() + "-W" + pad2(week);
}

// The shift starts as minutes of the day, in order ("06:00, 14:00, 22:00" -> [360, 840, 1320]).
function shiftStarts(text) {
    return String(text || "").split(/[,;\s]+/).map((s) => /^(\d{1,2})(?::(\d{2}))?$/.exec(s.trim())).filter(Boolean)
        .map((m) => Number(m[1]) * 60 + Number(m[2] || 0)).filter((v) => v >= 0 && v < 1440).sort((a, b) => a - b);
}

/**
 * Where a time falls: { x, y } labels, and the order keys that sort them. A shift that runs past midnight belongs to the date
 * it started on (the night shift of the 5th ends on the 6th).
 */
function bucketOf(ms, bucket, weekStart, starts, shiftNames) {
    const d = new Date(ms);
    if (bucket === "hour-date") return { x: pad2(d.getHours()), xo: d.getHours(), y: dateKey(d), yo: dateKey(d) };
    if (bucket === "shift-date") {
        const m = d.getHours() * 60 + d.getMinutes();
        let i = starts.length - 1;
        for (let k = 0; k < starts.length; k++) if (m >= starts[k]) i = k;
        const day = new Date(d);
        if (m < starts[0]) day.setDate(day.getDate() - 1);   // before the first shift: the last shift of the day before
        return { x: shiftNames[i] || "Shift " + (i + 1), xo: i, y: dateKey(day), yo: dateKey(day) };
    }
    if (bucket === "weekday-week") { const wd = (d.getDay() - weekStart + 7) % 7; return { x: WEEKDAYS[d.getDay()], xo: wd, y: isoWeek(d), yo: isoWeek(d) }; }
    if (bucket === "day-month") { const mk = d.getFullYear() + "-" + pad2(d.getMonth() + 1); return { x: String(d.getDate()), xo: d.getDate(), y: mk, yo: mk }; }
    const wd = (d.getDay() - weekStart + 7) % 7;
    return { x: pad2(d.getHours()), xo: d.getHours(), y: WEEKDAYS[d.getDay()], yo: wd };
}

// The fixed columns / rows of a time bucket: the hours of a day are all shown even when a night had no reading.
function fixedAxis(bucket, side, weekStart, starts, shiftNames) {
    const hours = Array.from({ length: 24 }, (_, h) => ({ label: pad2(h), order: h }));
    const days = Array.from({ length: 7 }, (_, k) => ({ label: WEEKDAYS[(k + weekStart) % 7], order: k }));
    if (side === "x") {
        if (bucket === "hour-weekday" || bucket === "hour-date") return hours;
        if (bucket === "shift-date") return starts.map((s, i) => ({ label: shiftNames[i] || "Shift " + (i + 1), order: i }));
        if (bucket === "weekday-week") return days;
        if (bucket === "day-month") return Array.from({ length: 31 }, (_, k) => ({ label: String(k + 1), order: k + 1 }));
    }
    if (side === "y" && bucket === "hour-weekday") return days;
    return null;   // the dates, weeks, months: those the data has
}

export const heatmap = defineUI({
    ...chartCommon,
    id: PREFIX + "heatmap",
    label: "Heatmap",
    icon: "fa fa-th",
    size: { w: 560, h: 300 },
    help: "When something is high or low: energy per hour of each weekday, OEE per machine and shift, the hours alarms come most. Give it readings with a time and it fills the hour × weekday grid itself, or rows that name both sides.",
    version: 1,

    groups: ["Data", "Time grid", "Colours", "Cells", "General", "Export"],

    properties: {
        rows: { type: "json", group: "Data", label: "Rows", default: [], help: "From time: [{ \"ts\": 1765000000000, \"kwh\": 42 }]. Category: [{ \"machine\": \"M1\", \"shift\": \"A\", \"oee\": 78 }]. Logic: the Heatmap data node." },
        mode: { type: "enum", group: "Data", label: "The rows are", default: "time", options: opt([["time", "Readings with a time (the chart makes the grid)"], ["category", "Rows that name both sides"]]) },
        timeField: { type: "string", group: "Data", label: "Time field", default: "time", bindable: false, help: "Epoch ms or seconds, or an ISO text.", visibleWhen: (p) => p.mode !== "category" },
        xField: { type: "string", group: "Data", label: "Across (X) field", default: "x", bindable: false, visibleWhen: (p) => p.mode === "category" },
        yField: { type: "string", group: "Data", label: "Down (Y) field", default: "y", bindable: false, visibleWhen: (p) => p.mode === "category" },
        valueField: { type: "string", group: "Data", label: "Value field", default: "value", bindable: false, help: "Empty with Count: the rows are counted (alarms per hour)." },
        aggregate: { type: "enum", group: "Data", label: "A cell shows", default: "avg", options: opt(AGGREGATES), help: "When several rows fall in one cell." },
        maxRows: { type: "number", group: "Data", label: "Rows kept", default: 100000, min: 100, help: "Append rows: the oldest go past this many." },

        bucket: { type: "enum", group: "Time grid", label: "Grid", default: "hour-weekday", options: opt(BUCKETS), visibleWhen: (p) => p.mode !== "category" },
        weekStart: { type: "enum", group: "Time grid", label: "The week starts on", default: "1", options: opt([["1", "Monday"], ["0", "Sunday"], ["6", "Saturday"]]), visibleWhen: (p) => p.mode !== "category" },
        shifts: { type: "string", group: "Time grid", label: "Shifts start at", default: "06:00, 14:00, 22:00", visibleWhen: (p) => p.mode !== "category" && p.bucket === "shift-date" },
        shiftNames: { type: "string", group: "Time grid", label: "Shift names", default: "", help: "Comma separated (A, B, C). Empty: Shift 1, Shift 2…", visibleWhen: (p) => p.mode !== "category" && p.bucket === "shift-date" },
        days: { type: "number", group: "Time grid", label: "Only the last … days", default: 0, min: 0, help: "0: every row. 7 with Hour × weekday: this week's pattern.", visibleWhen: (p) => p.mode !== "category" },

        colorMode: { type: "enum", group: "Colours", label: "Colours", default: "gradient", options: opt([["gradient", "A gradient: faint = low, strong = high"], ["steps", "Steps (OEE: red, yellow, green)"]]) },
        color: { type: "color", group: "Colours", label: "Colour", default: "", tokens: "colors", help: "Empty: the theme's first chart colour.", visibleWhen: (p) => p.colorMode !== "steps" },
        lowerBetter: { type: "boolean", group: "Colours", label: "Lower is stronger", default: false, help: "The strong colour for the LOW values (downtime, scrap).", visibleWhen: (p) => p.colorMode !== "steps" },
        min: { type: "number", group: "Colours", label: "Scale from", default: "", help: "Empty: the lowest cell.", visibleWhen: (p) => p.colorMode !== "steps" },
        max: { type: "number", group: "Colours", label: "Scale to", default: "", help: "Empty: the highest cell.", visibleWhen: (p) => p.colorMode !== "steps" },
        steps: {
            type: "list", group: "Colours", label: "Steps", noun: "step", visibleWhen: (p) => p.colorMode === "steps",
            default: [{ from: 0, status: "error", label: "Low" }, { from: 60, status: "warning", label: "Fair" }, { from: 85, status: "success", label: "Good" }],
            help: "From a value on, a status colour of the theme or its own colour.",
            item: {
                noun: "step",
                fields: {
                    from: { type: "number", label: "From (≥)", default: 0 },
                    status: { type: "enum", label: "Status", default: "warning", options: opt(STATUSES) },
                    color: { type: "color", label: "Colour", default: "", tokens: "colors", visibleWhen: (s) => s.status === "custom" },
                    label: { type: "string", label: "Label", default: "" }
                }
            }
        },
        scaleLegend: { type: "boolean", group: "Colours", label: "Show the scale", default: true },

        values: { type: "boolean", group: "Cells", label: "Numbers in the cells", default: true, help: "Shown when the cell is big enough." },
        gap: { type: "number", group: "Cells", label: "Gap", default: 2, min: 0, max: 10, unit: "px" },
        radius: { type: "number", group: "Cells", label: "Corners", default: 2, min: 0, max: 12, unit: "px" },
        unit: { type: "string", group: "Cells", label: "Unit", default: "" },
        decimals: { type: "number", group: "Cells", label: "Decimals", default: "", min: 0, max: 6 },
        empty: { type: "enum", group: "Cells", label: "A cell with no data", default: "outline", options: opt([["outline", "An outline"], ["none", "Nothing"]]) },

        title: { type: "string", group: "General", label: "Title", default: "" },
        background: { type: "color", group: "General", label: "Background", default: "", tokens: "colors" },
        border: { type: "boolean", group: "General", label: "Border", default: true },
        tooltip: { type: "boolean", group: "General", label: "Tooltip", default: true },
        ...exportProps({ thresholds: false })
    },

    parts: { chart: part("Chart container", "chart") },

    events: {
        cellClick: { label: "On Cell Click", payload: { x: "string", y: "string", value: "number", count: "number" }, help: "A click on a cell: its two sides, what it shows and how many rows made it (drill down to that hour, that machine)." }
    },
    // Its Logic: ONE data node ("Heatmap data"): the rows, with the chart's own Data fields typed there (Time <- "ts", Value <- "kwh";
    // category rows: Across <- "machine", Down <- "shift"). Replace = a new picture; Append = live readings added (the chart keeps up
    // to Rows kept).
    logic: {
        data: {
            action: "setRows", appendAction: "appendRows", label: "Heatmap data", shape: "rows",
            fields: ["timeField", "xField", "yField", "valueField"],
            example: [{ time: "2026-12-07T08:00:00", value: 42 }, { time: "2026-12-07T09:00:00", value: 57 }],
            help: "Readings with a time [{ ts, kwh }, …] (the grid is made from the time), or rows naming both sides [{ machine, shift, oee }, …] (The rows are: Category)."
        },
        dataProps: ["rows"],
        actions: ["clearAll", "exportData"]
    },

    actions: {
        setRows: { label: "Set rows", example: "[{ \"time\": \"2026-12-07T08:00:00\", \"value\": 42 }]" },
        appendRows: { label: "Append rows", example: "[{ \"time\": \"2026-12-07T08:00:00\", \"value\": 42 }]" },
        clearAll: { label: "Clear" },
        exportData: { label: "Export (download)", params: { format: "string" }, example: "{ \"format\": \"xlsx\" }  (csv | xlsx | png)" }
    },

    view: class extends ChartElement {
        static styles = [...ChartElement.styles, css`
            .hm-wrap { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; box-sizing: border-box; overflow: hidden;
                border-radius: var(--r, 4px); background: var(--panel, #181b1f); border: 1px solid var(--bd, #2c3235); }
            .hm-wrap.borderless { border-color: transparent; }
            .hm-head { flex: 0 0 auto; padding: 10px 14px 0; font-size: 14px; font-weight: 600; color: var(--fg); }
            .sc-tip { position: absolute; pointer-events: none; z-index: 6; display: none; padding: 6px 9px; border-radius: 4px; background: var(--panel, #181b1f); border: 1px solid var(--bd, #2c3235);
                color: var(--fg, #fff); font: 12px/1.5 var(--nexa-fonts-body, sans-serif); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); white-space: nowrap; }
        `];

        _rowsData = null;     // the rows from Logic (Set rows / Append rows); null = the Rows prop
        _hover = null;        // { i, j } the cell under the pointer
        _grid = null;         // where the cells were drawn: { x0, y0, cw, ch, nx, ny }
        _cache = null;

        // ---- data -------------------------------------------------------------------------------------
        _rows() { const r = this._rowsData || this.p.rows; return Array.isArray(r) ? r : []; }
        _editor() { return !!(this._ctx && this._ctx.mode === "editor"); }
        _hasData() { return this._rows().length > 0; }
        _sample() { return this._editor() && !this._hasData(); }

        _take(params) { return Array.isArray(params) ? params : params && Array.isArray(params.rows) ? params.rows : params && typeof params === "object" ? [params] : null; }
        _changed() { this._cache = null; this.scheduleDraw(); this.requestUpdate(); }
        setRows(params) { const r = this._take(params); if (r) { this._rowsData = r.slice(); this._changed(); } }
        appendRows(params) {
            const r = this._take(params);
            if (!r) return;
            const all = (this._rowsData || this._rows().slice()).concat(r), keep = Math.max(100, numOr(this.p.maxRows, 100000));
            this._rowsData = all.length > keep ? all.slice(all.length - keep) : all;
            this._changed();
        }
        clearAll() { this._rowsData = []; this._changed(); }

        // An editor-only picture of what the chart will look like: an office's power over a week (high in working hours,
        // low at night and on the weekend). Never data: no export, no events.
        _sampleRows() {
            const out = [], now = new Date(2026, 11, 7, 0, 0, 0).getTime();
            for (let d = 0; d < 7; d++) for (let h = 0; h < 24; h++) {
                const t = now + (d * 24 + h) * 3600000, wd = new Date(t).getDay(), work = wd !== 0 && wd !== 6;
                const v = 12 + (work && h >= 7 && h <= 17 ? 55 + 25 * Math.sin(((h - 7) / 10) * Math.PI) : 0) + ((h * 7 + d * 13) % 9);
                out.push({ time: t, value: Math.round(v) });
            }
            return out;
        }

        // -> { xs: [label], ys: [label], cells: Map "i|j" -> { v, n }, lo, hi }
        _model() {
            const p = this.p, sample = this._sample(), rows = sample ? this._sampleRows() : this._rows();
            const key = [rows, rows.length, p.mode, p.timeField, p.xField, p.yField, p.valueField, p.aggregate, p.bucket, p.weekStart, p.shifts, p.shiftNames, p.days, sample].join("\u0001");
            if (this._cache && this._cache.key === key && this._cache.rowsRef === rows) return this._cache.m;
            const cat = !sample && p.mode === "category", how = p.aggregate || "avg";
            const vf = sample ? "value" : p.valueField, tf = sample ? "time" : p.timeField || "time";
            const bucket = p.bucket || "hour-weekday", weekStart = Number(p.weekStart || 1) || 0;
            const starts = shiftStarts(p.shifts); if (!starts.length) starts.push(0);
            const names = String(p.shiftNames || "").split(",").map((s) => s.trim()).filter(Boolean);
            const xs = new Map(), ys = new Map(), acc = new Map();   // label -> order; "x|y" -> { sum, n, min, max, last }
            let since = -Infinity;
            if (!cat && numOr(p.days, 0) > 0) {
                let latest = -Infinity;
                rows.forEach((r) => { const t = r && toMs(r[tf]); if (t > latest) latest = t; });
                since = latest - numOr(p.days, 0) * 86400000;
            }
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                if (!r || typeof r !== "object") continue;
                const raw = vf ? r[vf] : undefined, v = raw === null || raw === undefined || raw === "" ? NaN : Number(raw);
                if (how !== "count" && !Number.isFinite(v)) continue;   // a missing reading is no 0
                let b;
                if (cat) {
                    const x = r[p.xField || "x"], y = r[p.yField || "y"];
                    if (x === undefined || x === null || y === undefined || y === null) continue;
                    b = { x: String(x), xo: xs.has(String(x)) ? xs.get(String(x)) : xs.size, y: String(y), yo: ys.has(String(y)) ? ys.get(String(y)) : ys.size };
                } else {
                    const t = toMs(r[tf]);
                    if (!Number.isFinite(t) || t < since) continue;
                    b = bucketOf(t, bucket, weekStart, starts, names);
                }
                if (!xs.has(b.x)) xs.set(b.x, b.xo);
                if (!ys.has(b.y)) ys.set(b.y, b.yo);
                const k = b.x + "\u0000" + b.y;
                let a = acc.get(k);
                if (!a) { a = { sum: 0, n: 0, min: Infinity, max: -Infinity, last: NaN }; acc.set(k, a); }
                a.n++;
                if (Number.isFinite(v)) { a.sum += v; a.min = Math.min(a.min, v); a.max = Math.max(a.max, v); a.last = v; a.nv = (a.nv || 0) + 1; }
            }
            const sorted = (map, fixed) => {
                if (fixed) return fixed.map((f) => f.label);
                return [...map.entries()].sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map((e) => e[0]);
            };
            const xl = sorted(xs, cat ? null : fixedAxis(bucket, "x", weekStart, starts, names));
            const yl = sorted(ys, cat ? null : fixedAxis(bucket, "y", weekStart, starts, names));
            const cells = new Map();
            let lo = Infinity, hi = -Infinity;
            xl.forEach((x, i) => yl.forEach((y, j) => {
                const a = acc.get(x + "\u0000" + y);
                if (!a) return;
                const v = how === "count" ? a.n : how === "sum" ? a.sum : how === "max" ? a.max : how === "min" ? a.min : how === "last" ? a.last : a.sum / (a.nv || 1);
                if (!Number.isFinite(v)) return;
                cells.set(i + "|" + j, { v, n: a.n });
                lo = Math.min(lo, v); hi = Math.max(hi, v);
            }));
            const m = { xs: xl, ys: yl, cells, lo: Number.isFinite(lo) ? lo : 0, hi: Number.isFinite(hi) ? hi : 1, sample };
            this._cache = { key, rowsRef: rows, m };
            return m;
        }

        _fmt(v) { const d = this.p.decimals; return formatValue(v, { decimals: d === "" || d === undefined || d === null ? "auto" : String(d) }, this.p.unit || ""); }
        _steps() { return (Array.isArray(this.p.steps) ? this.p.steps : []).map((s) => ({ ...s, from: Number(s.from) })).filter((s) => Number.isFinite(s.from)).sort((a, b) => a.from - b.from); }
        _stepColor(s) { return s.status === "custom" ? this._tok(s.color) || this.statusColor("neutral") : this.statusColor(s.status || "neutral"); }
        _base() { return this._tok(this.p.color) || this.seriesColor(0); }
        _range(m) {
            const lo = numOr(this.p.min, NaN), hi = numOr(this.p.max, NaN);
            const a = Number.isFinite(lo) ? lo : m.lo, b = Number.isFinite(hi) ? hi : m.hi;
            return [a, b > a ? b : a + 1];
        }
        // 0 .. 1 strength of a value (the gradient): faint = 0, full = 1; Lower is stronger turns it round
        _t(m, v) { const [a, b] = this._range(m); const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return this.p.lowerBetter ? 1 - t : t; }
        // a cell's fill, and whether its number reads in the strong text colour (a faint cell) or on the colour
        _fill(m, v) {
            if (this.p.colorMode === "steps") { const s = stepOf(v, this._steps()); const col = s ? this._stepColor(s) : this.statusColor("neutral"); return { fill: col, text: this._onColor(col) }; }
            const t = this._t(m, v), alpha = 0.08 + 0.92 * t, col = this._base();
            return { fill: this.hexToRgba(col, alpha), text: alpha < 0.55 ? this._colors().strong : this._onColor(col) };
        }

        // ---- the drawing ------------------------------------------------------------------------------
        draw() { if (!this.ctx || !this.canvas) return; const { w, h } = this._layoutSize(); if (w > 0 && h > 0) this._drawInto(this.ctx, w, h); }

        _drawInto(ctx, w, h) {
            this._clearCanvas(ctx, w, h);
            const p = this.p, m = this._model(), c = this._colors(), font = c.font;
            this._grid = null;
            if (!m.xs.length || !m.ys.length) return;   // a page with no data: empty
            ctx.font = "11px " + font;
            const yw = Math.min(w * 0.3, Math.max(...m.ys.map((y) => ctx.measureText(y).width)) + 10);
            const top = (p.exportButton !== false ? 24 : 6) + (m.sample ? 14 : 0), legendH = p.scaleLegend !== false ? 26 : 0;
            const x0 = yw + 4, y0 = top, pw = w - x0 - 8, ph = h - top - 18 - legendH;
            if (pw <= 4 || ph <= 4) return;
            const nx = m.xs.length, ny = m.ys.length, cw = pw / nx, ch = ph / ny, gap = Math.min(numOr(p.gap, 2), cw / 3, ch / 3), r = Math.min(numOr(p.radius, 2), (cw - gap) / 2, (ch - gap) / 2);
            this._grid = { x0, y0, cw, ch, nx, ny };
            const rect = (x, y, ww, hh) => { ctx.beginPath(); if (ctx.roundRect && r > 0) ctx.roundRect(x, y, ww, hh, r); else ctx.rect(x, y, ww, hh); };
            const showValues = p.values !== false && cw >= 28 && ch >= 16;
            for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
                const x = x0 + i * cw + gap / 2, y = y0 + j * ch + gap / 2, cell = m.cells.get(i + "|" + j);
                rect(x, y, cw - gap, ch - gap);
                if (!cell) { if (p.empty !== "none") { ctx.strokeStyle = c.grid; ctx.lineWidth = 1; ctx.stroke(); } continue; }
                const f = this._fill(m, cell.v);
                ctx.fillStyle = f.fill; ctx.fill();
                if (this._hover && this._hover.i === i && this._hover.j === j) { ctx.strokeStyle = c.strong; ctx.lineWidth = 2; ctx.stroke(); }
                if (showValues) {
                    ctx.fillStyle = f.text; ctx.font = "500 " + Math.min(12, ch * 0.45) + "px " + font; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                    ctx.fillText(this._fitText(ctx, this._fmt(cell.v).replace(/\s.*$/, ""), cw - gap - 4), x + (cw - gap) / 2, y + (ch - gap) / 2);
                }
            }
            // the labels: down on the left, across at the bottom (every one that has room)
            ctx.fillStyle = c.text; ctx.font = "11px " + font; ctx.textAlign = "right"; ctx.textBaseline = "middle";
            const yStep = Math.max(1, Math.ceil(13 / ch));
            m.ys.forEach((y, j) => { if (j % yStep === 0) ctx.fillText(this._fitText(ctx, y, yw - 6), x0 - 6, y0 + j * ch + ch / 2); });
            ctx.textAlign = "center"; ctx.textBaseline = "top";
            const widest = Math.max(...m.xs.map((x) => ctx.measureText(x).width)) + 6, xStep = Math.max(1, Math.ceil(widest / cw));
            m.xs.forEach((x, i) => { if (i % xStep === 0) ctx.fillText(x, x0 + i * cw + cw / 2, y0 + ph + 4); });
            if (legendH) this._drawScale(ctx, m, x0, y0 + ph + 20, pw, c);
        }

        // the scale under the grid: a gradient bar with its ends, or the steps as chips
        _drawScale(ctx, m, x, y, w, c) {
            ctx.font = "11px " + c.font; ctx.textBaseline = "middle";
            if (this.p.colorMode === "steps") {
                let at = x;
                this._steps().forEach((s) => {
                    const text = (s.label ? s.label + " " : "") + "≥ " + this._fmt(s.from);
                    ctx.fillStyle = this._stepColor(s); ctx.fillRect(at, y + 1, 10, 10);
                    ctx.fillStyle = c.text; ctx.textAlign = "left"; ctx.fillText(text, at + 14, y + 6);
                    at += 14 + ctx.measureText(text).width + 14;
                });
                return;
            }
            // the bar on the right, its highest value after it (room kept for that text so it is never cut)
            const [a, b] = this._range(m), endW = ctx.measureText(this._fmt(b)).width + 6, bw = Math.min(160, w / 2), bx = x + w - endW - bw, col = this._base();
            const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
            g.addColorStop(0, this.hexToRgba(col, this.p.lowerBetter ? 1 : 0.08)); g.addColorStop(1, this.hexToRgba(col, this.p.lowerBetter ? 0.08 : 1));
            ctx.fillStyle = g; ctx.fillRect(bx, y + 1, bw, 10);
            ctx.fillStyle = c.text; ctx.textAlign = "right"; ctx.fillText(this._fmt(a), bx - 6, y + 6);
            ctx.textAlign = "left"; ctx.fillText(this._fmt(b), bx + bw + 6, y + 6);
        }

        _fitText(ctx, t, w) { if (ctx.measureText(t).width <= w) return t; let s = t; while (s.length > 1 && ctx.measureText(s + "…").width > w) s = s.slice(0, -1); return s + "…"; }
        _panelColor() { return getComputedStyle(this).getPropertyValue("--panel").trim() || "#ffffff"; }

        // ---- the pointer ------------------------------------------------------------------------------
        _hit(e) {
            const pl = this._plotEl(), g = this._grid;
            if (!pl || !g) return null;
            const r = pl.getBoundingClientRect(), k = r.width / (pl.clientWidth || 1) || 1, x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
            const i = Math.floor((x - g.x0) / g.cw), j = Math.floor((y - g.y0) / g.ch);
            return i >= 0 && j >= 0 && i < g.nx && j < g.ny ? { i, j, x, y } : null;
        }
        _move(e) {
            const h = this._hit(e);
            if ((h ? h.i + "|" + h.j : "") !== (this._hover ? this._hover.i + "|" + this._hover.j : "")) { this._hover = h; this.draw(); }
            const tip = this.renderRoot.querySelector(".sc-tip");
            if (!tip) return;
            if (!h || this.p.tooltip === false) { tip.style.display = "none"; return; }
            const m = this._model(), cell = m.cells.get(h.i + "|" + h.j), esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
            const how = (AGGREGATES.find((a) => a[0] === (this.p.aggregate || "avg")) || AGGREGATES[0])[1];
            tip.innerHTML = "<b>" + esc(m.ys[h.j]) + " · " + esc(m.xs[h.i]) + "</b><br>"
                + (cell ? esc(how) + ": <b>" + esc(this._fmt(cell.v)) + "</b><br><span style='opacity:.7'>" + cell.n + " row" + (cell.n === 1 ? "" : "s") + "</span>" : "<span style='opacity:.7'>No data</span>");
            tip.style.display = "block";
            const pl = this._plotEl();
            tip.style.left = Math.max(4, Math.min(pl.clientWidth - tip.offsetWidth - 4, h.x + 12)) + "px";
            tip.style.top = Math.max(4, h.y - tip.offsetHeight - 8) + "px";
        }
        _leave() { if (this._hover) { this._hover = null; this.draw(); } const t = this.renderRoot.querySelector(".sc-tip"); if (t) t.style.display = "none"; }
        _click(e) {
            const h = this._hit(e);
            if (!h || this.isEditor) return;
            const m = this._model(), cell = m.cells.get(h.i + "|" + h.j);
            if (m.sample) return;
            this.emit("cellClick", { x: m.xs[h.i], y: m.ys[h.j], value: cell ? cell.v : null, count: cell ? cell.n : 0 });
        }

        // ---- export: the grid as a table (a row per Y, a column per X) --------------------------------
        exportData(params) {
            const o = this._exportOpts(params);
            if (o.format === "png") return this.exportPNG();
            const m = this._model();
            if (m.sample) return 0;
            const head = [""].concat(m.xs), rows = m.ys.map((y, j) => [y].concat(m.xs.map((x, i) => { const cell = m.cells.get(i + "|" + j); return cell ? cell.v : ""; })));
            let blob;
            if (o.format === "xlsx") blob = xlsxBlob(head, rows, false, { timeCols: [], textCols: [0] });
            else { const q = (x) => '"' + String(x).replace(/"/g, '""') + '"'; blob = new Blob(["﻿" + [head.map(q).join(",")].concat(rows.map((r) => r.map((x) => (typeof x === "number" ? String(x) : q(x))).join(","))).join("\r\n")], { type: "text/csv;charset=utf-8" }); }
            const name = this._getExportFileName(o.format, "all");
            this._download(blob, name);
            this._lastExport = { name, blob, rows: rows.length };
            return rows.length;
        }

        exportPNG() {
            const { w, h } = this._layoutSize();
            if (!(w > 0 && h > 0)) return Promise.resolve(null);
            const out = document.createElement("canvas"), S = 2;
            out.width = w * S; out.height = h * S;
            const ctx = out.getContext("2d");
            ctx.setTransform(S, 0, 0, S, 0, 0);
            ctx.fillStyle = this._backgroundColor() || this._panelColor(); ctx.fillRect(0, 0, w, h);
            const clear = this._clearCanvas;
            this._clearCanvas = () => {}; this._exporting = { png: true };
            try { this._drawInto(ctx, w, h); } finally { this._clearCanvas = clear; this._exporting = null; }
            return new Promise((resolve) => out.toBlob((blob) => { if (!blob) { resolve(null); return; } const name = this._getExportFileName("png", "all"); this._download(blob, name); this._lastExport = { name, blob, width: out.width }; resolve(this._lastExport); }, "image/png"));
        }

        render() {
            const p = this.p, bg = this._tok(p.background), m = this._model();
            return html`
                <div class="hm-wrap ${p.border === false ? "borderless" : ""}" part="chart" style=${bg ? "background:" + bg : ""}>
                    ${p.title ? html`<div class="hm-head">${p.title}</div>` : ""}
                    <div class="c-main">
                        <div class="plot" @pointermove=${(e) => this._move(e)} @pointerleave=${() => this._leave()} @click=${(e) => this._click(e)}>
                            <canvas></canvas>
                            <div class="corner" style="right:8px">${this._renderMenu()}</div>
                            <div class="sc-tip"></div>
                            ${this._renderSampleBadge(m.sample)}
                        </div>
                    </div>
                </div>`;
        }
    }
});
