// Nexa UI — KPI / Stat: big values with their context, one tile per value (a row of energy KPIs: kWh, peak kW, PF, cost).
//
// A TILE is a Logic target (its own Update node, message and events), like a series of the Line Chart:
//   - its value: a live tag (every new value is a point, kept in a Float64 ring) or its Update node (Set value / history);
//   - the figure shown: the last value, or the average / min / max / sum / change / count over a window (the last hour…);
//   - its context (ISA-101: a value is never shown alone): a delta ▲▼ (vs the previous value, some time ago, the target),
//     a target with a progress bar, a setpoint and a normal band (also on the sparkline), thresholds that colour it;
//   - a sparkline (line / area / bars) on a FIXED scale when asked (an auto-scaled % looks dramatic for nothing);
//   - stale: no data for N ms greys it out ("Stale · 5m").
// The tiles stand in a grid (columns automatic or fixed); a tile is the value beside its sparkline, above it, or over it
// (the sparkline as its background). Everything is drawn on one canvas (sharp in print and PNG). It replaces the old
// Sparkline (a KPI with the value hidden is a sparkline).
import { html, css, formatValue } from "../../../nexa-sdk/nexa-component-sdk.js";
import { PREFIX, part, defineUI } from "../core.js";
import { fieldOf, chartCommon, DASHES } from "./core.js";
import { M4Decimator, lowerBoundRing } from "./buffer.js";
import { xlsxBlob } from "./export.js";
import { exportProps } from "./props.js";
import { ReadoutElement, STATUSES, readoutFields, itemsProp, stepsProp, opt, numOr } from "./readout.js";
import { fmtDuration } from "./state.js";
import { VALUE_KINDS, DURATION_UNITS, DURATION_STYLES, MOMENT_SOURCES, MOMENT_STYLES, formatDuration, formatMoment, momentMs } from "./value-format.js";
import { drawRow } from "./kpi-row.js";
import { typicalStep } from "./spacing.js";

// the row styles only show when the tile is a row (the column tile keeps its old look and its old fields)
const asRow = (p) => p.tileLayout === "row" || p.tileLayout === "valueFirst";

const SPARKS = [["", "The chart's default"], ["area", "Area"], ["line", "Line"], ["bars", "Bars"], ["off", "None"]];

// a tile: the fields every value item has, and its own (a subtitle, a progress bar, its sparkline)
const shared = readoutFields("tile");

// A tile whose value is a plain number: the only kind that has a prefix, a unit and a notation.
const isNumber = (t) => !t.valueKind || t.valueKind === "number";
// A tile whose value is a length of time, a moment in time, or words. Each hides what it cannot use.
const isDuration = (t) => t.valueKind === "duration";
const isMoment = (t) => t.valueKind === "date" || t.valueKind === "time" || t.valueKind === "datetime";
const isText = (t) => t.valueKind === "text";
// Everything that works out a figure from the history of a tile needs numbers in that history.
const hasFigures = (t) => !isText(t);

const TILE_FIELDS = Object.assign({}, shared, {
    subtitle: { type: "string", label: "Subtitle", default: "", help: "A line under the value (the line, the period, a note)." },

    // ---- what the value of this tile means -------------------------------------------------------
    // The kind decides what the tile does with its value and which of the fields below it shows. It
    // comes first in the Numbers section because every field under it reads differently once it changes.
    valueKind: {
        type: "enum", section: "Numbers", label: "Value kind", default: "number", options: opt(VALUE_KINDS),
        help: "What the value is. A number is counted, scaled and compared as before; a duration and a moment in time are the same number written as time; text is shown as the words it is given."
    },

    // a duration: the unit it arrives in (a PLC counts seconds, a timer counts milliseconds) and its shape
    durationUnit: {
        type: "enum", section: "Numbers", label: "Value is in", default: "s", options: opt(DURATION_UNITS),
        visibleWhen: isDuration,
        help: "The unit the value itself is in. 90 with Seconds is a minute and a half; 90 with Milliseconds is a tenth of a second."
    },
    durationStyle: {
        type: "enum", section: "Numbers", label: "Show as", default: "auto", options: opt(DURATION_STYLES),
        visibleWhen: isDuration
    },

    // a moment in time: the form it arrives in and how much of it is shown
    momentSource: {
        type: "enum", section: "Numbers", label: "Value is", default: "ms", options: opt(MOMENT_SOURCES),
        visibleWhen: isMoment,
        help: "How the moment arrives. Node-RED's Date gives Unix milliseconds; many databases give Unix seconds or ISO text."
    },
    momentStyle: {
        type: "enum", section: "Numbers", label: "Show as", default: "short", options: opt(MOMENT_STYLES),
        visibleWhen: isMoment
    },
    momentPattern: {
        type: "string", section: "Numbers", label: "Pattern", default: "dd/MM HH:mm",
        visibleWhen: (t) => isMoment(t) && t.momentStyle === "custom",
        help: "yyyy MM dd HH mm ss, MMM / MMMM (month), ddd / dddd (weekday), a / A (am, pm). Anything in [square brackets] is written as it stands."
    },
    momentZone: {
        type: "string", section: "Numbers", label: "Time zone", default: "",
        visibleWhen: isMoment,
        help: "Empty: the viewer's own time zone. A name such as Asia/Jakarta or UTC shows the same moment everywhere."
    },
    showProgress: {
        type: "boolean", section: "Context", label: "Progress bar to the target", default: true,
        // A bar to a target reads as "how far along": true of a number and of a duration, meaningless of a
        // date ("65 % of 2 October") and of words.
        visibleWhen: (t) => isNumber(t) || isDuration(t)
    },
    spark: { type: "enum", section: "Sparkline", label: "Sparkline", default: "", options: opt(SPARKS), visibleWhen: hasFigures },
    sparkMin: { type: "number", section: "Sparkline", label: "Scale from (fixed)", default: "", help: "Empty: from the data. A fixed scale (0 – 100 for a %) shows a small change as small.", visibleWhen: hasFigures },
    sparkMax: { type: "number", section: "Sparkline", label: "Scale to (fixed)", default: "", visibleWhen: hasFigures }
});

// The fields a tile inherits that only make sense for some kinds. They are not removed — a tile that has
// filled one in keeps it, and gets it back the moment its kind changes back — only hidden while the kind
// cannot use them. Each `visibleWhen` is written on a COPY of the shared field, so readoutFields() itself,
// and with it the Gauge, the Bar Gauge and the Pie, is untouched.
const hideFor = {
    prefix: isNumber,
    unit: isNumber,
    notation: isNumber,
    // Decimals still earns its place on a duration ("1.1 h" with one place).
    decimals: (t) => isNumber(t) || isDuration(t),
    // Value texts (0=Off) map numbers to words; a text tile already receives words.
    valueMap: hasFigures,
    // The history of a tile is where a figure over a window, and a comparison with it, come from.
    reduceBy: hasFigures,
    window: hasFigures,
    maxPoints: hasFigures,
    deltaFrom: hasFigures,
    deltaAgo: (t) => hasFigures(t) && t.deltaFrom === "ago",
    // A delta as a % of a moment in time means nothing; of a duration or a number it is the usual thing.
    deltaAs: (t) => hasFigures(t) && !isMoment(t) && t.deltaFrom && t.deltaFrom !== "none",
    upIsGood: (t) => hasFigures(t) && t.deltaFrom && t.deltaFrom !== "none",
    target: (t) => isNumber(t) || isDuration(t),
    setpoint: (t) => isNumber(t) || isDuration(t),
    normalLow: (t) => isNumber(t) || isDuration(t),
    normalHigh: (t) => isNumber(t) || isDuration(t)
};
Object.keys(hideFor).forEach((key) => {
    if (!TILE_FIELDS[key]) return;
    TILE_FIELDS[key] = Object.assign({}, TILE_FIELDS[key], { visibleWhen: hideFor[key] });
});
// Order the fields so subtitle follows name, and valueKind comes first in the Numbers section.
const FIELD_ORDER = [
    "name", "id", "visible", "subtitle",
    "live", "reduceBy", "window", "maxPoints", "staleAfter",
    "valueKind", "prefix", "unit", "notation", "decimals",
    "durationUnit", "durationStyle",
    "momentSource", "momentStyle", "momentPattern", "momentZone",
    "valueMap",
    "deltaFrom", "deltaAgo", "deltaAs", "upIsGood",
    "target", "setpoint", "normalLow", "normalHigh", "showProgress",
    "color",
    "spark", "sparkMin", "sparkMax"
];
const ordered = {};
FIELD_ORDER.concat(Object.keys(TILE_FIELDS).filter((k) => FIELD_ORDER.indexOf(k) === -1)).forEach((k) => { if (TILE_FIELDS[k]) ordered[k] = TILE_FIELDS[k]; });

export const kpi = defineUI({
    ...chartCommon,
    id: PREFIX + "kpi",
    label: "KPI / Stat",
    icon: "fa fa-tachometer",
    size: { w: 520, h: 150 },
    help: "Big values with their context: a delta, a target, a normal band, thresholds, a sparkline. One tile per value, each with its own Update node and events.",
    version: 1,

    groups: ["Tiles", "Layout", "Value", "Colour", "Sparkline", "Thresholds", "General", "Export"],

    properties: {
        tiles: itemsProp({ group: "Tiles", label: "Tiles", noun: "tile", prefix: "k", fields: ordered, click: "tileClick",
            help: "One per value. Each has its own Update node, message and events in Logic." }),

        columns: { type: "number", group: "Layout", label: "Columns", default: 0, min: 0, max: 12, step: 1, help: "0 = as many as fit (a tile at least 180 px wide)." },
        gap: { type: "number", group: "Layout", label: "Space between tiles", default: 8, min: 0, max: 40, unit: "px" },
        arrangement: {
            type: "enum", group: "Layout", label: "A tile", default: "stack",
            options: opt([["stack", "The value above its sparkline"], ["side", "The value beside its sparkline"], ["background", "The sparkline behind the value"]])
        },
        tileLayout: {
            type: "enum", group: "Layout", label: "Name and value", default: "column",
            options: opt([["column", "Name above the value"], ["row", "Side by side: name, then value"], ["valueFirst", "Side by side: value, then name"]]),
            help: "Side by side: a labelled value display (Pump speed ........ 1,480 rpm). A long number shrinks, then is written short (1.2B); it is never cut."
        },
        rowSpark: {
            type: "enum", group: "Layout", label: "Sparkline in the row", default: "between", visibleWhen: asRow,
            options: opt([["between", "Between the name and the value"], ["behind", "Faint, behind the row"], ["underName", "Under the name"]])
        },
        leaderDots: { type: "boolean", group: "Layout", label: "Dots from the name to the value", default: false, visibleWhen: (p) => p.tileLayout === "row" },
        statusMark: {
            type: "enum", group: "Layout", label: "State mark", default: "none", visibleWhen: asRow,
            options: opt([["none", "None"], ["dot", "A dot before the name"], ["stripe", "A stripe at the edge"], ["label", "A label (Normal / High / Alarm)"]]),
            help: "In the threshold colour of the value. The label is the step's label, else Normal / Warning / Alarm."
        },
        deltaStyle: { type: "enum", group: "Layout", label: "Delta", default: "text", visibleWhen: asRow, options: opt([["text", "Coloured text"], ["chip", "A coloured chip"]]) },
        smallPrint: {
            type: "enum", group: "Layout", label: "Under the name", default: "subtitle", visibleWhen: asRow,
            options: opt([["subtitle", "The subtitle"], ["stats", "min · avg · max over the window"]]), help: "Shown when the row is tall enough for two lines."
        },
        showTarget: { type: "boolean", group: "Layout", label: "The target after the value (820 / 1,000)", default: false, visibleWhen: asRow },
        scaleMark: {
            type: "enum", group: "Layout", label: "Where the value is on its scale", default: "none", visibleWhen: asRow,
            options: opt([["none", "Nothing"], ["fill", "The row filled as a bar"], ["ring", "A ring at the start"]]),
            help: "The scale: the tile's sparkline Scale from / to, else 0 to its target. Without either nothing is drawn."
        },
        trendArrow: { type: "boolean", group: "Layout", label: "An arrow for the last move (▲ ▼)", default: false, visibleWhen: asRow },
        showAge: { type: "boolean", group: "Layout", label: "How old the value is (2 s ago)", default: false, visibleWhen: asRow },
        align: { type: "enum", group: "Layout", label: "Text alignment", default: "left", options: opt([["left", "Left"], ["center", "Centre"]]) },
        tileBorder: { type: "boolean", group: "Layout", label: "A frame around each tile", default: true },

        valueSize: { type: "number", group: "Value", label: "Value size", default: 0, min: 0, max: 200, unit: "px", help: "0 = as big as the tile allows (auto-fit)." },
        valueWeight: { type: "enum", group: "Value", label: "Value weight", default: "600", options: opt([["400", "Normal"], ["600", "Semibold"], ["700", "Bold"]]) },
        nameSize: { type: "number", group: "Value", label: "Name size", default: 12, min: 8, max: 40, unit: "px" },
        showName: { type: "boolean", group: "Value", label: "Show the name", default: true },
        showValue: { type: "boolean", group: "Value", label: "Show the value", default: true, help: "Off: a sparkline only." },

        colorMode: {
            type: "enum", group: "Colour", label: "The threshold colour goes to", default: "value",
            options: opt([["value", "The value's text"], ["background", "The tile's background"], ["sparkline", "The sparkline only"], ["none", "Nothing"]])
        },
        baseStatus: { type: "enum", group: "Colour", label: "Below the first step", default: "neutral", options: opt([["neutral", "The text colour"]].concat(STATUSES.filter((s) => s[0] !== "custom" && s[0] !== "neutral"))) },

        spark: { type: "enum", group: "Sparkline", label: "Sparkline", default: "area", options: opt(SPARKS.slice(1)) },
        sparkWidth: { type: "number", group: "Sparkline", label: "Line width", default: 1.5, min: 0.5, max: 6, step: 0.5, unit: "px" },
        sparkHeight: { type: "number", group: "Sparkline", label: "Height (of the tile)", default: 40, min: 10, max: 80, unit: "%", help: "A tile with the value above it: the part the sparkline takes." },

        thresholds: stepsProp("tiles", "tile"),

        background: { type: "color", group: "General", label: "Background", default: "", tokens: "colors", help: "Empty: the theme's panel." },
        border: { type: "boolean", group: "General", label: "Border around the chart", default: false },
        ...exportProps({ thresholds: false })
    },

    parts: { chart: part("Chart container", "chart") },

    events: {},
    // Its Logic, as the Gauge's: ONE data node ("KPI data", setData on ReadoutElement): the value of each tile, and its setpoint when
    // the message has one, each read from the field the person typed; its settings (the inspector); its commands (Clear, Export).
    logic: {
        data: {
            action: "setData", label: "KPI data", shape: "values",
            example: { kwh: 1250, pf: 0.92, sp_pf: 0.95 },
            help: "An object { kwh, pf, … }: each message sets the value shown now. Type the field of each tile's value, and of its setpoint if the message has one."
        },
        actions: ["clearAll", "exportData"]
    },
    actions: {
        setData: {
            label: "Set data", help: "What the KPI data node sends: { data, fields: { tileId: field }, setpoints: { tileId: field } }. data = one object.",
            example: "{ \"data\": { \"kwh\": 1250, \"sp1\": 1200 }, \"fields\": { \"k1\": \"kwh\" }, \"setpoints\": { \"k1\": \"sp1\" } }"
        },
        clearAll: { label: "Clear every tile" },
        exportData: { label: "Export (download)", params: { format: "string" }, example: "{ \"format\": \"xlsx\" }  (csv | xlsx | png)" }
    },

    view: class extends ReadoutElement {
        static styles = [...ReadoutElement.styles, css`
            .kpi-container { position: relative; width: 100%; height: 100%; box-sizing: border-box; border-radius: var(--r, 4px); overflow: hidden; }
            .kpi-container.framed { border: 1px solid var(--bd, #2c3235); background: var(--panel, #181b1f); }
            .kpi-container .plot { position: absolute; inset: 0; cursor: default; }
            .kpi-container .plot.over-item { cursor: pointer; }
            .kpi-container .corner { top: 4px; right: 4px; opacity: 0; transition: opacity 0.15s; }
            .kpi-container:hover .corner { opacity: 1; }
        `];

        _dec = new M4Decimator(512);

        get itemsKey() { return "tiles"; }
        get itemFields() { return ordered; }
        get clickEvent() { return "tileClick"; }
        // the KPI data node (setData: ReadoutElement, a values chart, as the Gauge): its name in the console
        get dataLabel() { return "KPI data"; }
        get logTag() { return "nexa-ui-kpi"; }
        tileList() { return this.itemList(); }
        findTile(ref) { return this.findItem(ref); }

        // ---- KPI value kinds: text, duration, and moment tiles (ReadoutElement stays untouched) ----
        _isTextual(t, v) {
            if (!isNumber(t)) return true;
            return !!(t._map && t._map.has(v));
        }

        _tileValueText(t, v, st) {
            if (isText(t)) return st && st.hasText && st.text !== "" ? st.text : "—";
            if (!Number.isFinite(v)) return "—";
            if (t._map && t._map.has(v)) return t._map.get(v);
            if (isDuration(t)) return formatDuration(v, t.durationUnit || "s", t.durationStyle || "auto", t.decimals) || "—";
            if (isMoment(t)) {
                const src = t.momentSource === "iso" ? "ms" : (t.momentSource || "ms");
                return formatMoment(v, { kind: t.valueKind, source: src, style: t.momentStyle || "short", pattern: t.momentPattern, zone: t.momentZone }) || "—";
            }
            return this._valueText(v, this._spec(t), t._map);
        }

        _tileDelta(t, cur, ref) {
            if (isText(t) || !Number.isFinite(cur) || !Number.isFinite(ref)) return null;
            if (isMoment(t)) {
                const d = cur - ref, up = d > 0, flat = d === 0;
                const text = formatDuration(Math.abs(d), t.momentSource === "s" ? "s" : "ms", "auto");
                return { text: (flat ? "■ " : up ? "▲ " : "▼ ") + text, up, flat, good: flat ? null : up === (t.upIsGood !== false) };
            }
            if (isDuration(t) && t.deltaAs === "value") {
                const d = cur - ref, up = d > 0, flat = d === 0;
                const text = formatDuration(Math.abs(d), t.durationUnit || "s", t.durationStyle || "auto", t.decimals);
                return { text: (flat ? "■ " : up ? "▲ " : "▼ ") + text, up, flat, good: flat ? null : up === (t.upIsGood !== false) };
            }
            return this._delta(cur, ref, t.deltaAs !== "value", t.upIsGood, this._spec(t), isDuration(t) ? "" : t.unit);
        }

        _hasData() {
            return this.itemList().some((t) => {
                const st = this._state(t);
                return !st.demo && (st.buf.count > 0 || !!st.hasText);
            });
        }

        prepareData() {
            super.prepareData();
            if (this._ctx && this._ctx.mode === "editor") {
                let dirty = false;
                for (const t of this.itemList()) {
                    const st = this._state(t), kind = t.valueKind || "number";
                    const sig = kind + ":" + (t.durationUnit || "") + ":" + (t.momentSource || "");
                    if (st.demo && st.demoSig !== sig) { this._demo(st, t); dirty = true; }
                }
                if (dirty) { this.scheduleDraw(); this.requestUpdate(); }
            }
        }

        _add(t, st, pts) {
            if (isText(t)) {
                if (st.demo) { st.buf.clear(); st.text = undefined; st.hasText = false; st.demo = false; }
                let added = 0;
                for (const p of pts) {
                    if (p === null || p === undefined) continue;
                    const raw = typeof p === "object" ? (p.y !== undefined ? p.y : p.value) : p;
                    if (raw === null || raw === undefined) continue;
                    st.text = String(raw);
                    st.hasText = true;
                    added++;
                }
                if (added && !this.isEditor) {
                    const now = Date.now();
                    if (st.stale) { this.emit("resume", { gap: now - st.lastAt }, this._target(t)); st.stale = false; }
                    st.lastAt = now;
                }
                return added;
            }
            if (isMoment(t) && t.momentSource === "iso") {
                const conv = pts.map((p) => {
                    if (typeof p === "string") return { x: Date.now(), y: momentMs(p, "iso") };
                    if (p && typeof p === "object") {
                        const raw = p.y !== undefined ? p.y : p.value;
                        if (typeof raw === "string") return { x: p.x !== undefined ? p.x : (p.time !== undefined ? p.time : Date.now()), y: momentMs(raw, "iso") };
                    }
                    return p;
                });
                return super._add(t, st, conv);
            }
            return super._add(t, st, pts);
        }

        setData(o) {
            o = o || {};
            const out = { set: [], setpoints: 0, skipped: [] };
            const data = o.data;
            const label = this.dataLabel;
            if (!data || typeof data !== "object" || Array.isArray(data)) {
                out.skipped.push({ key: "", why: "not an object: " + JSON.stringify(data === undefined ? null : data) });
                this._warnOnce("shape", label + ": the values are an object { pv1, sp1, … }; the message had " + JSON.stringify(data === undefined ? null : data) + " at the path the node reads.");
                return out;
            }
            const fields = o.fields && typeof o.fields === "object" ? o.fields : {};
            const setpoints = o.setpoints && typeof o.setpoints === "object" ? o.setpoints : {};
            const now = Date.now();
            if (!this._sp) this._sp = new Map();
            for (const t of this._rawItems()) {
                const name = t.name || t.id;
                const typed = fields[t.id] !== undefined;
                const f = typed ? String(fields[t.id]).trim() : String(name || "");
                if (f) {
                    const raw = fieldOf(data, f);
                    if (raw === undefined) { if (typed) out.skipped.push({ key: name, why: "its field " + f + " is not in the message" }); }
                    else if (isText(t)) {
                        if (raw === null) out.skipped.push({ key: name, why: "empty text: null" });
                        else if (this._add(t, this._state(t), [raw])) out.set.push(name);
                    } else if (isMoment(t) && t.momentSource === "iso") {
                        const ms = momentMs(raw, "iso");
                        if (!Number.isFinite(ms)) out.skipped.push({ key: name, why: "not an ISO date: " + JSON.stringify(raw) });
                        else if (this._add(t, this._state(t), [{ x: now, y: ms }])) out.set.push(name);
                    } else {
                        const v = typeof raw === "number" ? raw : raw === "" || raw === null ? NaN : Number(raw);
                        if (!Number.isFinite(v)) out.skipped.push({ key: name, why: "not a number: " + JSON.stringify(raw) });
                        else if (this._add(t, this._state(t), [{ x: now, y: v }])) out.set.push(name);
                    }
                }
                const sf = setpoints[t.id] !== undefined ? String(setpoints[t.id]).trim() : "";
                if (sf) {
                    const raw = fieldOf(data, sf);
                    const v = raw === undefined || raw === "" || raw === null ? NaN : Number(raw);
                    if (raw === undefined) out.skipped.push({ key: name, why: "its setpoint field " + sf + " is not in the message" });
                    else if (!Number.isFinite(v)) out.skipped.push({ key: name, why: "setpoint not a number: " + JSON.stringify(raw) });
                    else { this._sp.set(t._key, v); out.setpoints++; }
                }
            }
            if (out.skipped.length) this._warnOnce("skip:" + out.skipped.map((x) => x.key + x.why.split(":")[0]).join("|"), label + " skipped: " + out.skipped.map((x) => (x.key ? x.key + " - " : "") + x.why).join("; "));
            this.scheduleDraw();
            this.requestUpdate();
            return out;
        }

        setHistory(params, target) {
            const t = this.findItem(target);
            if (!t) return 0;
            if (isText(t)) {
                const pts = Array.isArray(params) ? params : params && Array.isArray(params.points) ? params.points : [];
                const last = pts.length ? pts[pts.length - 1] : null;
                const n = last !== null ? this._add(t, this._state(t), [last]) : 0;
                if (n) { this.scheduleDraw(); this.requestUpdate(); }
                return n;
            }
            if (isMoment(t) && t.momentSource === "iso") {
                const raw = Array.isArray(params) ? params : params && Array.isArray(params.points) ? params.points : [];
                const conv = raw.map((pt) => (pt && typeof pt === "object" && typeof pt.y === "string" ? Object.assign({}, pt, { y: momentMs(pt.y, "iso") }) : pt));
                return super.setHistory(conv, target);
            }
            return super.setHistory(params, target);
        }

        clear(params, target) {
            const t = this.findItem(target);
            if (t) { const st = this._state(t); st.text = undefined; st.hasText = false; }
            return super.clear(params, target);
        }

        clearAll() {
            for (const st of this._items.values()) { st.text = undefined; st.hasText = false; }
            return super.clearAll();
        }

        _demo(st, t) {
            const kind = t.valueKind || "number";
            st.demoSig = kind + ":" + (t.durationUnit || "") + ":" + (t.momentSource || "");
            if (isText(t)) {
                if (st.hasText && !st.demo) return;
                st.buf.clear();
                st.text = "Running";
                st.hasText = true;
                st.demo = true;
                return;
            }
            st.text = undefined; st.hasText = false;
            if (isDuration(t)) {
                const now = Date.now(), n = 60, i = t._i;
                const scale = t.durationUnit === "ms" ? 1000 : t.durationUnit === "m" ? 1 / 60 : t.durationUnit === "h" ? 1 / 3600 : 1;
                st.buf.clear();
                for (let k = 0; k < n; k++) {
                    const sec = 3900 + i * 900 + Math.round(300 * Math.sin(k / 9 + i));
                    st.buf.push(now - (n - k) * 60000, Math.round(sec * scale * 100) / 100);
                }
                st.demo = true;
                return;
            }
            if (isMoment(t)) {
                const now = Date.now(), n = 60, i = t._i;
                const div = t.momentSource === "s" ? 1000 : 1;
                st.buf.clear();
                for (let k = 0; k < n; k++) {
                    const ts = now - (n - k) * 60000 - i * 300000;
                    st.buf.push(now - (n - k) * 60000, Math.round(ts / div));
                }
                st.demo = true;
                return;
            }
            super._demo(st, t);
        }

        _checkStale() {
            super._checkStale();
            if (this.itemList().some((t) => isMoment(t) && t.momentStyle === "relative" && this._state(t).buf.count > 0)) {
                this.scheduleDraw();
            }
        }

        _click(e) {
            if (this.isEditor) return;
            const q = this._itemAt(e);
            if (!q) return;
            const st = this._state(q.t);
            if (isText(q.t)) {
                this.emit(this.clickEvent, { value: st.hasText ? st.text : null, name: q.t.name || q.t.id }, this._target(q.t));
                return;
            }
            super._click(e);
        }

        exportData(params) {
            const o = this._exportOpts(params);
            if (o.format === "png") return this.exportPNG();
            const isXlsx = o.format === "xlsx";
            const head = ["Name", "Value", "Unit", "State", "Shown", "Values kept"];
            const rows = this.itemList().map((t) => {
                const st = this._state(t);
                if (isText(t)) {
                    return [t.name || t.id, st.hasText && !st.demo ? st.text : "", "", "", "text", st.hasText && !st.demo ? 1 : 0];
                }
                const v = this._figure(t, st).v, step = this._stepFor(t, v);
                let cell = Number.isFinite(v) ? v : "";
                let unit = t.unit || "";
                if (isDuration(t)) {
                    unit = t.durationUnit || "s";
                } else if (isMoment(t)) {
                    unit = "";
                    if (Number.isFinite(v)) {
                        const ms = t.momentSource === "s" ? v * 1000 : v;
                        if (isXlsx && (t.valueKind === "date" || t.valueKind === "datetime")) cell = { time: ms };
                        else if (t.valueKind === "time") cell = this._tileValueText(t, v, st);
                        else cell = new Date(ms).toISOString();
                    }
                }
                return [t.name || t.id, cell, unit, step ? step.label || step.status : "", (t.reduceBy || "last") + (t.window ? " over " + t.window : ""), st.demo ? 0 : st.buf.count];
            });
            let blob;
            if (isXlsx) blob = xlsxBlob(head, rows, false, { timeCols: [], textCols: [0, 2, 3, 4] });
            else {
                const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
                blob = new Blob(["\ufeff" + [head.map(q).join(",")].concat(rows.map((r) => r.map((x) => (typeof x === "number" ? String(x) : q(x))).join(","))).join("\r\n")], { type: "text/csv;charset=utf-8" });
            }
            const name = this._getExportFileName(o.format, "all");
            this._download(blob, name);
            this._lastExport = { name, blob, rows: rows.length };
            return rows.length;
        }

        _drawInto(ctx, w, h) {
            // (a PNG is drawn onto its own background)
            this._fresh(ctx, w, h);
            const list = this.tileList().filter((t) => t.visible !== false);
            const boxes = this._grid(list.length, w, h, this.p.columns, this.p.gap, 180);
            this._rects = [];
            // (a row of tiles without a frame draws a divider under it, except the last row)
            const bottom = boxes.reduce((a, q) => Math.max(a, q.y), 0);
            boxes.forEach((q) => { q.lastRow = q.y >= bottom - 0.5; });
            this._rowPlans = {};
            list.forEach((t, i) => { const b = boxes[i]; this._rects.push(Object.assign({ t }, b)); this._drawTile(ctx, t, b); });
        }

        _drawTile(ctx, t, b) {
            const c = this._colors(), st = this._state(t), p = this.p, font = c.font;
            const fig = this._figure(t, st), v = fig.v, state = this._stateColor(t, v), mode = p.colorMode || "value";
            const own = this._tok(t.color) || this.seriesColor(t._i);
            const stale = st.stale && !st.demo;
            const bgFill = mode === "background" && state ? state : null;
            const text = bgFill ? this._onColor(bgFill) : c.strong, muted = bgFill ? this.hexToRgba(this._onColor(bgFill), 0.75) : c.text;
            ctx.save();
            // the tile
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 4); else ctx.rect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
            if (bgFill) { ctx.fillStyle = bgFill; ctx.fill(); }
            else if (p.tileBorder !== false) { ctx.fillStyle = this._panel(); ctx.fill(); ctx.fillStyle = c.band; ctx.fill(); }
            if (p.tileBorder !== false && !bgFill) { ctx.strokeStyle = c.grid; ctx.lineWidth = 1; ctx.stroke(); }
            ctx.clip();
            // stale: what is in the tile faded (the tile itself stays opaque)
            if (stale) ctx.globalAlpha = 0.5;
            // a row (the name and the value side by side): its own plan and drawing (kpi-row.js); the plan kept for the tests
            if (asRow(p)) {
                this._rowPlans[t._key] = drawRow(this, ctx, t, b, { c, st, fig, v, state, own, stale, bgFill, text, muted, mode });
                ctx.restore();
                return;
            }

            const pad = Math.max(8, Math.min(14, b.w * 0.05)), center = p.align === "center";
            const arr = p.arrangement || "stack";
            const sparkKind = t.spark || p.spark || "area";
            const showSpark = sparkKind !== "off" && st.buf.count > 1;
            // the areas: the text block and the sparkline
            let tx = b.x + pad, ty = b.y + pad, tw = b.w - pad * 2, th = b.h - pad * 2, sp = null;
            if (showSpark) {
                if (arr === "side") { const sw = tw * 0.45; sp = { x: b.x + b.w - pad - sw, y: b.y + pad, w: sw, h: th }; tw -= sw + pad; }
                else if (arr === "background") sp = { x: b.x, y: b.y + b.h * 0.35, w: b.w, h: b.h * 0.65 };
                else { const shh = Math.max(16, (b.h * Math.max(10, Math.min(80, numOr(p.sparkHeight, 40)))) / 100); sp = { x: b.x, y: b.y + b.h - shh, w: b.w, h: shh }; th -= shh - pad * 0.3; }
            }
            if (sp && arr === "background") this._drawSpark(ctx, t, st, sp, fig, mode === "sparkline" || mode === "value" ? state || own : bgFill ? this._onColor(bgFill) : own, 0.5);
            const ax = center ? tx + tw / 2 : tx;
            ctx.textAlign = center ? "center" : "left";
            ctx.textBaseline = "top";
            let y = ty;
            // the name, and Stale
            if (p.showName !== false && t.name) {
                const ns = numOr(p.nameSize, 12);
                ctx.font = "500 " + ns + "px " + font;
                ctx.fillStyle = muted;
                ctx.fillText(this._fit(ctx, t.name, tw - (stale ? 70 : 0)), ax, y);
                y += ns + 4;
            }
            if (stale) {
                ctx.save();
                ctx.globalAlpha = 1;
                ctx.font = "600 10px " + font;
                const s = "Stale · " + fmtDuration(Date.now() - st.lastAt), sw = ctx.measureText(s).width + 10;
                ctx.fillStyle = this.statusColor("neutral");
                ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(b.x + b.w - pad - sw, b.y + pad - 1, sw, 16, 8); else ctx.rect(b.x + b.w - pad - sw, b.y + pad - 1, sw, 16); ctx.fill();
                ctx.fillStyle = this._onColor(this.statusColor("neutral")); ctx.textAlign = "left";
                ctx.fillText(s, b.x + b.w - pad - sw + 5, b.y + pad + 2);
                ctx.restore();
                ctx.textAlign = center ? "center" : "left";
            }
            // the value (auto-fit, the unit smaller after it)
            const deltaRef = !isText(t) && t.deltaFrom && t.deltaFrom !== "none" ? this._refValue(t, st, v) : NaN;
            const delta = Number.isFinite(deltaRef) ? this._tileDelta(t, v, deltaRef) : null;
            const target = numOr(t.target, NaN), progress = (isNumber(t) || isDuration(t)) && Number.isFinite(target) && target !== 0 && t.showProgress !== false && Number.isFinite(v);
            const below = (delta || t.subtitle ? 16 : 0) + (progress ? 14 : 0);
            if (p.showValue !== false) {
                // a value text (0=Off) or non-number kind (duration / moment / text) has no prefix or unit
                const textual = this._isTextual(t, v), vt = this._tileValueText(t, v, st), unit = textual ? "" : (t.unit || ""), pre = textual ? "" : (t.prefix || "");
                const room = Math.max(12, th - (y - ty) - below);
                const weight = p.valueWeight || "600";
                let size = numOr(p.valueSize, 0);
                if (!(size > 0)) {
                    const whole = (pre ? pre + " " : "") + vt + (unit ? " " + unit : "");
                    size = this._fitSize(ctx, whole, tw, room, weight, font, 10, 96);
                    // the prefix and the unit are drawn at half size: room for a bigger value
                    if (unit || pre) { ctx.font = weight + " " + size + "px " + font; const k = tw / (ctx.measureText(vt).width + (ctx.measureText(" " + unit).width * (unit ? 1 : 0) + ctx.measureText(pre + " ").width * (pre ? 1 : 0)) * 0.5); if (k > 1) size = Math.min(size * k, room * 0.9, 96); }
                }
                ctx.font = weight + " " + size + "px " + font;
                const vw = ctx.measureText(vt).width;
                ctx.font = "500 " + Math.round(size * 0.5) + "px " + font;
                const uw = unit ? ctx.measureText(" " + unit).width : 0, pw = pre ? ctx.measureText(pre + " ").width : 0;
                const x0 = (center ? ax - (pw + vw + uw) / 2 : ax) + pw;
                ctx.textAlign = "left";
                if (pre) { ctx.fillStyle = muted; ctx.fillText(pre + " ", x0 - pw, y + size * 0.42); }
                ctx.font = weight + " " + size + "px " + font;
                ctx.fillStyle = mode === "value" && state ? state : text;
                ctx.fillText(vt, x0, y);
                if (unit) { ctx.font = "500 " + Math.round(size * 0.5) + "px " + font; ctx.fillStyle = muted; ctx.fillText(" " + unit, x0 + vw, y + size * 0.42); }
                y += size + 4;
                ctx.textAlign = center ? "center" : "left";
            }
            // the delta and the subtitle on one line
            if (delta || t.subtitle) {
                ctx.font = "500 11px " + font;
                let x = center ? ax : tx;
                const parts = [];
                if (delta) parts.push([delta.text, delta.flat || bgFill ? muted : this.statusColor(delta.good ? "success" : "error")]);
                if (t.subtitle) parts.push([(delta ? "  " : "") + t.subtitle, muted]);
                const total = parts.reduce((a, q) => a + ctx.measureText(q[0]).width, 0);
                if (center) x -= total / 2;
                ctx.textAlign = "left";
                parts.forEach(([s, col]) => { ctx.fillStyle = col; ctx.fillText(s, x, y); x += ctx.measureText(s).width; });
                y += 16;
                ctx.textAlign = center ? "center" : "left";
            }
            // the progress to the target
            if (progress) {
                const r = Math.max(0, v / target), bw = tw, bx = tx, by = y + 2;
                const targetLabel = isDuration(t) ? formatDuration(target, t.durationUnit || "s", t.durationStyle || "auto", t.decimals) : formatValue(target, this._spec(t), t.unit || "");
                const txt = formatValue(r * 100, { decimals: "0" }, "") + " % of " + targetLabel;
                ctx.font = "500 10px " + font;
                const lw = ctx.measureText(txt).width + 8;
                ctx.fillStyle = bgFill ? this.hexToRgba(text, 0.25) : c.grid;
                ctx.fillRect(bx, by, Math.max(10, bw - lw), 5);
                ctx.fillStyle = bgFill ? text : (state || own);
                ctx.fillRect(bx, by, Math.max(0, Math.min(1, r)) * Math.max(10, bw - lw), 5);
                ctx.fillStyle = muted; ctx.textAlign = "right"; ctx.textBaseline = "middle";
                ctx.fillText(txt, bx + bw, by + 3);
                ctx.textBaseline = "top";
            }
            if (sp && arr !== "background") this._drawSpark(ctx, t, st, sp, fig, bgFill ? this._onColor(bgFill) : (mode === "sparkline" || mode === "value") && state ? state : own, 1);
            ctx.restore();
        }

        // a sparkline in a box: the window's points (M4 to the box's width), the normal band, the setpoint; a fixed scale when set
        _drawSpark(ctx, t, st, sp, fig, color, alpha) {
            const b = st.buf, kind = t.spark || this.p.spark || "area";
            const i0 = Number.isFinite(fig.from) ? Math.max(0, lowerBoundRing(b, fig.from)) : 0;
            if (b.count - i0 < 2) return;
            const x0 = b.getX(i0), x1 = b.getX(b.count - 1);
            const n = this._dec.decimate(b, i0, b.count, Math.max(2, Math.floor(sp.w)), x0, x1);
            let lo = Infinity, hi = -Infinity;
            for (let i = 0; i < n; i++) { const y = this._dec.outY[i]; if (y < lo) lo = y; if (y > hi) hi = y; }
            const nl = numOr(t.normalLow, NaN), nh = numOr(t.normalHigh, NaN), spv = numOr(t.setpoint, NaN);
            [nl, nh, spv].forEach((q) => { if (Number.isFinite(q)) { lo = Math.min(lo, q); hi = Math.max(hi, q); } });
            if (kind === "bars") lo = Math.min(lo, 0);
            if (Number.isFinite(numOr(t.sparkMin, NaN))) lo = numOr(t.sparkMin, lo);
            if (Number.isFinite(numOr(t.sparkMax, NaN))) hi = numOr(t.sparkMax, hi);
            if (hi === lo) { hi += 1; lo -= 1; }
            const padT = sp.h * 0.1, toX = (x) => sp.x + ((x - x0) / Math.max(1, x1 - x0)) * sp.w, toY = (y) => sp.y + padT + (1 - (y - lo) / (hi - lo)) * (sp.h - padT);
            ctx.save();
            ctx.globalAlpha = alpha;
            // the normal band, the setpoint
            if (Number.isFinite(nl) || Number.isFinite(nh)) {
                const a = toY(Number.isFinite(nh) ? Math.min(nh, hi) : hi), z = toY(Number.isFinite(nl) ? Math.max(nl, lo) : lo);
                ctx.fillStyle = this.hexToRgba(this.statusColor("success"), 0.12);
                ctx.fillRect(sp.x, a, sp.w, z - a);
            }
            if (Number.isFinite(spv)) {
                ctx.strokeStyle = this.hexToRgba(this._colors().strong, 0.6); ctx.lineWidth = 1; ctx.setLineDash(DASHES.dashed);
                ctx.beginPath(); ctx.moveTo(sp.x, toY(spv)); ctx.lineTo(sp.x + sp.w, toY(spv)); ctx.stroke(); ctx.setLineDash([]);
            }
            const lw = numOr(this.p.sparkWidth, 1.5);
            if (kind === "bars") {
                // as wide as the usual distance between the points (the median: a hole in the data does not widen them into each other)
                const step = typicalStep(this._dec.outX, 0, n), usual = Number.isFinite(step) ? toX(x0 + step) - toX(x0) : sp.w / n;
                const bw = Math.max(1, usual * 0.7), base = toY(Math.max(lo, Math.min(hi, 0)));
                ctx.fillStyle = color;
                for (let i = 0; i < n; i++) { const x = toX(this._dec.outX[i]), y = toY(this._dec.outY[i]); ctx.fillRect(x - bw / 2, Math.min(y, base), bw, Math.max(1, Math.abs(base - y))); }
            } else {
                ctx.beginPath();
                for (let i = 0; i < n; i++) { const x = toX(this._dec.outX[i]), y = toY(this._dec.outY[i]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
                if (kind === "area") {
                    const g = ctx.createLinearGradient(0, sp.y, 0, sp.y + sp.h);
                    g.addColorStop(0, this.hexToRgba(color, 0.35)); g.addColorStop(1, this.hexToRgba(color, 0.02));
                    ctx.save(); ctx.lineTo(toX(this._dec.outX[n - 1]), sp.y + sp.h); ctx.lineTo(toX(this._dec.outX[0]), sp.y + sp.h); ctx.closePath(); ctx.fillStyle = g; ctx.fill(); ctx.restore();
                    ctx.beginPath();
                    for (let i = 0; i < n; i++) { const x = toX(this._dec.outX[i]), y = toY(this._dec.outY[i]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
                }
                ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.stroke();
                // the newest point
                const lx = toX(this._dec.outX[n - 1]), ly = toY(this._dec.outY[n - 1]);
                ctx.fillStyle = color; ctx.beginPath(); ctx.arc(lx - 1, ly, Math.max(2, lw + 1), 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }

        render() {
            const p = this.p, bg = this._tok(p.background), demo = this.tileList().some((t) => this._state(t).demo);
            return html`
                <div class="kpi-container ${p.border ? "framed" : ""}" part="chart" style=${bg ? "background:" + bg : ""}>
                    <div class="plot" @pointermove=${(e) => this._move(e)} @click=${(e) => this._click(e)}>
                        <canvas></canvas>
                        <div class="corner">${this._renderMenu()}</div>
                        ${this._renderSampleBadge(demo)}
                    </div>
                </div>`;
        }
    }
});
