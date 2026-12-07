// Nexa UI — Waterfall: where a total goes, step by step (OEE 100 % -> breakdowns, setup, minor stops, speed, quality -> 62 %;
// a budget and what ate it; the energy of a month against last month's).
//
// One row per step: a label and a value. The first row is the START (a bar from 0); each next row goes UP (a plus) or DOWN (a
// minus) from where the one before ended; a row marked as a total (an optional field) is a SUBTOTAL drawn from 0 to the running
// value; the TOTAL at the end is added by the chart. Colours from the theme: up = good (green), down = alarm (red), start and
// totals = the first chart colour, unless chosen. The steps are always in YOUR order (never sorted: the order is the story).
import { html, css, formatValue } from "../../../nexa-sdk/nexa-component-sdk.js";
import { PREFIX, part, defineUI } from "../core.js";
import { ChartElement, chartCommon, opt, numOr } from "./core.js";
import { exportProps } from "./props.js";
import { niceTicks } from "./stack.js";
import { xlsxBlob } from "./export.js";

const KIND_NAMES = { start: "Start", up: "Up", down: "Down", total: "Total" };

// Is a row's total field "yes"? true, 1, "yes", "total", "x" are; anything else is not.
function isYes(v) { return v === true || v === 1 || (typeof v === "string" && /^(true|yes|y|1|x|total|subtotal)$/i.test(v.trim())); }

export const waterfall = defineUI({
    ...chartCommon,
    id: PREFIX + "waterfall",
    label: "Waterfall",
    icon: "fa fa-bar-chart",
    size: { w: 560, h: 320 },
    help: "Where a total goes, step by step: OEE 100 % minus breakdowns, setup, minor stops, speed and quality = 62 %. The first row is the start, then each row goes up or down from the last, the total at the end is added.",
    version: 1,

    groups: ["Data", "Total", "Bars", "Labels", "Axis", "General", "Export"],

    properties: {
        rows: { type: "json", group: "Data", label: "Rows", default: [], help: "[{ \"label\": \"Planned\", \"value\": 100 }, { \"label\": \"Breakdown\", \"value\": -12 }, …] in the order of the story. Logic: the Waterfall data node." },
        labelField: { type: "string", group: "Data", label: "Label field", default: "label", bindable: false },
        valueField: { type: "string", group: "Data", label: "Value field", default: "value", bindable: false, help: "A plus goes up, a minus goes down." },
        totalField: { type: "string", group: "Data", label: "Subtotal field", default: "", bindable: false, help: "Empty: not used. A row whose field is yes (true, 1, \"yes\") is a subtotal: a bar from 0 to the running value (its own value is not used)." },
        startFirst: { type: "boolean", group: "Data", label: "The first row is the start", default: true, help: "A bar from 0. Off: every row is a step from 0." },

        showTotal: { type: "boolean", group: "Total", label: "A total at the end", default: true },
        totalLabel: { type: "string", group: "Total", label: "Its label", default: "Total", visibleWhen: (p) => p.showTotal !== false },

        orientation: { type: "enum", group: "Bars", label: "Bars", default: "vertical", options: opt([["vertical", "Up (columns)"], ["horizontal", "Across (bars), first at the top"]]) },
        upColor: { type: "color", group: "Bars", label: "Up", default: "", tokens: "colors", help: "Empty: the theme's Good colour." },
        downColor: { type: "color", group: "Bars", label: "Down", default: "", tokens: "colors", help: "Empty: the theme's Alarm colour." },
        totalColor: { type: "color", group: "Bars", label: "Start and totals", default: "", tokens: "colors", help: "Empty: the theme's first chart colour." },
        lowerBetter: { type: "boolean", group: "Bars", label: "Down is good", default: false, help: "Costs, scrap, energy: a step down in the good colour, up in the alarm colour." },
        barWidth: { type: "number", group: "Bars", label: "Bar width", default: 0.62, min: 0.2, max: 1, step: 0.02, help: "Of the room of a step." },
        connectors: { type: "boolean", group: "Bars", label: "Lines between the bars", default: true },
        radius: { type: "number", group: "Bars", label: "Corners", default: 2, min: 0, max: 10, unit: "px" },

        valueLabels: { type: "enum", group: "Labels", label: "On each bar", default: "value", options: opt([["value", "Its value (+12, −8)"], ["percent", "% of the start"], ["both", "Both"], ["none", "Nothing"]]) },
        unit: { type: "string", group: "Labels", label: "Unit", default: "" },
        decimals: { type: "number", group: "Labels", label: "Decimals", default: "", min: 0, max: 6 },

        axis: { type: "boolean", group: "Axis", label: "Value axis", default: true },
        grid: { type: "boolean", group: "Axis", label: "Grid lines", default: true },
        min: { type: "number", group: "Axis", label: "From", default: "", help: "Empty: 0, or the lowest point below it." },
        max: { type: "number", group: "Axis", label: "To", default: "", help: "Empty: the highest point, rounded up." },

        title: { type: "string", group: "General", label: "Title", default: "" },
        background: { type: "color", group: "General", label: "Background", default: "", tokens: "colors" },
        border: { type: "boolean", group: "General", label: "Border", default: true },
        tooltip: { type: "boolean", group: "General", label: "Tooltip", default: true },
        ...exportProps({ thresholds: false })
    },

    parts: { chart: part("Chart container", "chart") },

    events: {
        barClick: { label: "On Bar Click", payload: { label: "string", value: "number", running: "number", kind: "string" }, help: "A click on a step: its label, its value, where the total stands after it, and start / up / down / total (drill down to that cause)." }
    },
    // Its Logic: ONE data node ("Waterfall data"): the rows, Replace only (a waterfall is one story), with Label / Value / Subtotal
    // typed there.
    logic: {
        data: {
            action: "setRows", label: "Waterfall data", shape: "rows",
            fields: ["labelField", "valueField", "totalField"],
            example: [{ label: "Planned", value: 100 }, { label: "Breakdown", value: -12 }, { label: "Setup", value: -8 }, { label: "Quality", value: -4 }],
            help: "A row per step in the order of the story: [{ label, value }, …]; the first is the start, a minus goes down."
        },
        dataProps: ["rows"],
        actions: ["clearAll", "exportData"]
    },

    actions: {
        setRows: { label: "Set rows", example: "[{ \"label\": \"Planned\", \"value\": 100 }, { \"label\": \"Breakdown\", \"value\": -12 }]" },
        clearAll: { label: "Clear" },
        exportData: { label: "Export (download)", params: { format: "string" }, example: "{ \"format\": \"xlsx\" }  (csv | xlsx | png)" }
    },

    view: class extends ChartElement {
        static styles = [...ChartElement.styles, css`
            .wf-wrap { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; box-sizing: border-box; overflow: hidden;
                border-radius: var(--r, 4px); background: var(--panel, #181b1f); border: 1px solid var(--bd, #2c3235); }
            .wf-wrap.borderless { border-color: transparent; }
            .wf-head { flex: 0 0 auto; padding: 10px 14px 0; font-size: 14px; font-weight: 600; color: var(--fg); }
            .sc-tip { position: absolute; pointer-events: none; z-index: 6; display: none; padding: 6px 9px; border-radius: 4px; background: var(--panel, #181b1f); border: 1px solid var(--bd, #2c3235);
                color: var(--fg, #fff); font: 12px/1.5 var(--nexa-fonts-body, sans-serif); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); white-space: nowrap; }
        `];

        _rowsData = null;
        _hover = -1;
        _boxes = [];      // where each bar was drawn: { x, y, w, h }

        _rows() { const r = this._rowsData || this.p.rows; return Array.isArray(r) ? r : []; }
        _editor() { return !!(this._ctx && this._ctx.mode === "editor"); }
        _hasData() { return this._rows().length > 0; }
        _sample() { return this._editor() && !this._hasData(); }

        setRows(params) { const r = Array.isArray(params) ? params : params && Array.isArray(params.rows) ? params.rows : null; if (r) { this._rowsData = r.slice(); this.scheduleDraw(); this.requestUpdate(); } }
        clearAll() { this._rowsData = []; this.scheduleDraw(); this.requestUpdate(); }

        // -> [{ label, kind: start | up | down | total, from, to, value, running }]: the steps in the rows' order
        _bars() {
            const p = this.p, sample = this._sample();
            const rows = sample ? [{ label: "Planned", value: 100 }, { label: "Breakdown", value: -12 }, { label: "Setup", value: -8 }, { label: "Minor stops", value: -5 }, { label: "Speed", value: -9 }, { label: "Quality", value: -4 }] : this._rows();
            const lf = sample ? "label" : p.labelField || "label", vf = sample ? "value" : p.valueField || "value", tf = sample ? "" : p.totalField || "";
            const out = [];
            let running = 0;
            rows.forEach((r, i) => {
                if (!r || typeof r !== "object") return;
                const label = r[lf] === undefined || r[lf] === null ? "Step " + (i + 1) : String(r[lf]);
                if (tf && isYes(r[tf])) { out.push({ label, kind: "total", from: 0, to: running, value: running, running }); return; }
                const raw = r[vf], v = raw === null || raw === undefined || raw === "" ? NaN : Number(raw);
                if (!Number.isFinite(v)) return;   // a step with no number is left out, not drawn as 0
                if (!out.length && p.startFirst !== false) { running = v; out.push({ label, kind: "start", from: 0, to: v, value: v, running }); return; }
                const from = running; running += v;
                out.push({ label, kind: v >= 0 ? "up" : "down", from, to: running, value: v, running });
            });
            if (out.length && p.showTotal !== false) out.push({ label: p.totalLabel || "Total", kind: "total", from: 0, to: running, value: running, running });
            out.sample = sample;
            return out;
        }

        _fmt(v, sign) {
            const d = this.p.decimals, s = formatValue(Math.abs(v), { decimals: d === "" || d === undefined || d === null ? "auto" : String(d) }, this.p.unit || "");
            return (v < 0 ? "−" : sign && v > 0 ? "+" : "") + s;
        }
        _colorOf(b) {
            const p = this.p;
            if (b.kind === "start" || b.kind === "total") return this._tok(p.totalColor) || this.seriesColor(0);
            const good = (b.kind === "up") !== !!p.lowerBetter;
            return good ? this._tok(p.upColor) || this.statusColor("success") : this._tok(p.downColor) || this.statusColor("error");
        }
        // the % of a step against the start (or, with no start, the end total)
        _pct(bars, b) {
            const base = bars[0] && bars[0].kind === "start" ? bars[0].value : bars.length ? bars[bars.length - 1].running : 0;
            return base ? (b.value / base) * 100 : NaN;
        }
        _label(bars, b) {
            const how = this.p.valueLabels || "value", sign = b.kind === "up" || b.kind === "down";
            const pc = this._pct(bars, b), ptxt = Number.isFinite(pc) ? (sign && pc > 0 ? "+" : pc < 0 ? "−" : "") + Math.abs(Math.round(pc * 10) / 10) + " %" : "";
            if (how === "none") return "";
            if (how === "percent") return ptxt;
            if (how === "both") return this._fmt(b.value, sign) + (ptxt ? " (" + ptxt + ")" : "");
            return this._fmt(b.value, sign);
        }

        draw() { if (!this.ctx || !this.canvas) return; const { w, h } = this._layoutSize(); if (w > 0 && h > 0) this._drawInto(this.ctx, w, h); }

        _drawInto(ctx, w, h) {
            this._clearCanvas(ctx, w, h);
            const p = this.p, bars = this._bars(), c = this._colors(), font = c.font, horiz = p.orientation === "horizontal";
            this._boxes = [];
            if (!bars.length) return;
            // the value scale: from 0 (or below it when the story dips under) to the highest point
            let lo = 0, hi = 0;
            bars.forEach((b) => { lo = Math.min(lo, b.from, b.to); hi = Math.max(hi, b.from, b.to); });
            const t = niceTicks(Number.isFinite(numOr(p.min, NaN)) ? numOr(p.min, 0) : lo, Number.isFinite(numOr(p.max, NaN)) ? numOr(p.max, 1) : hi, 5);
            const vmin = Number.isFinite(numOr(p.min, NaN)) ? numOr(p.min, 0) : t.min, vmax = Number.isFinite(numOr(p.max, NaN)) ? numOr(p.max, 1) : t.max;
            ctx.font = "11px " + font;
            // room above the highest column for its text (two lines with Both)
            const top = (p.exportButton !== false ? 24 : 8) + (bars.sample ? 14 : 0) + (horiz ? 0 : p.valueLabels === "both" ? 28 : 14);
            const tickW = p.axis !== false ? Math.max(...t.ticks.map((v) => ctx.measureText(this._fmt(v)).width)) + 10 : 4;
            const catW = horiz ? Math.min(w * 0.32, Math.max(...bars.map((b) => ctx.measureText(b.label).width)) + 12) : 0;
            const m = horiz ? { l: catW, r: 56, t: top, b: p.axis !== false ? 20 : 6 } : { l: tickW, r: 10, t: top, b: 34 };
            const pw = w - m.l - m.r, ph = h - m.t - m.b;
            if (pw < 10 || ph < 10) return;
            const n = bars.length, slot = (horiz ? ph : pw) / n, bw = slot * Math.max(0.2, Math.min(1, numOr(p.barWidth, 0.62)));
            const toV = (v) => (horiz ? m.l + ((v - vmin) / (vmax - vmin || 1)) * pw : m.t + ph - ((v - vmin) / (vmax - vmin || 1)) * ph);
            // the grid and the value axis
            ctx.textBaseline = "middle";
            t.ticks.filter((v) => v >= vmin - 1e-9 && v <= vmax + 1e-9).forEach((v) => {
                const at = toV(v);
                if (p.grid !== false || v === 0) {
                    ctx.strokeStyle = v === 0 ? c.text : c.grid; ctx.lineWidth = 1; ctx.beginPath();
                    if (horiz) { ctx.moveTo(Math.round(at) + 0.5, m.t); ctx.lineTo(Math.round(at) + 0.5, m.t + ph); } else { ctx.moveTo(m.l, Math.round(at) + 0.5); ctx.lineTo(m.l + pw, Math.round(at) + 0.5); }
                    ctx.stroke();
                }
                if (p.axis !== false) {
                    ctx.fillStyle = c.text;
                    if (horiz) { ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(this._fmt(v), at, m.t + ph + 5); }
                    else { ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(this._fmt(v), m.l - 6, at); }
                }
            });
            const r = Math.max(0, numOr(p.radius, 2));
            bars.forEach((b, i) => {
                const mid = (horiz ? m.t : m.l) + slot * i + slot / 2, a = toV(Math.min(b.from, b.to)), z = toV(Math.max(b.from, b.to));
                const box = horiz ? { x: a, y: mid - bw / 2, w: Math.max(1, z - a), h: bw } : { x: mid - bw / 2, y: z, w: bw, h: Math.max(1, a - z) };
                this._boxes.push(box);
                const col = this._colorOf(b);
                ctx.beginPath(); if (ctx.roundRect && r > 0) ctx.roundRect(box.x, box.y, box.w, box.h, Math.min(r, box.w / 2, box.h / 2)); else ctx.rect(box.x, box.y, box.w, box.h);
                ctx.fillStyle = this._hover === i ? col : this.hexToRgba(col, this._hover >= 0 ? 0.7 : 0.92); ctx.fill();
                // the line from this bar's end to the next bar
                if (p.connectors !== false && i < n - 1) {
                    const end = toV(b.kind === "total" || b.kind === "start" ? b.to : b.to), next = mid + slot;
                    ctx.strokeStyle = c.text; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath();
                    if (horiz) { ctx.moveTo(Math.round(end) + 0.5, mid + bw / 2); ctx.lineTo(Math.round(end) + 0.5, next - bw / 2); }
                    else { ctx.moveTo(mid + bw / 2, Math.round(end) + 0.5); ctx.lineTo(next - bw / 2, Math.round(end) + 0.5); }
                    ctx.stroke(); ctx.setLineDash([]);
                }
                // its value: above a column (below one going down), after a bar
                const text = this._label(bars, b);
                if (text) {
                    ctx.font = "600 11px " + font; ctx.fillStyle = b.kind === "down" || b.kind === "up" ? col : c.strong;
                    if (horiz) { ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(text, box.x + box.w + 4, mid); }
                    else {
                        // a text wider than its step goes on two lines ("−42 min" over "(−8.7 %)"), and never past the plot's sides
                        // (the first bar's text would sit on the axis' numbers, the last one's be cut)
                        const lines = ctx.measureText(text).width > slot - 2 && text.indexOf(" (") > 0 ? [text.slice(0, text.indexOf(" (")), text.slice(text.indexOf(" (") + 1)] : [text];
                        const tw = Math.max(...lines.map((l) => ctx.measureText(l).width)), x = Math.max(m.l + tw / 2 + 2, Math.min(w - tw / 2 - 2, mid));
                        const below = b.kind === "down";
                        ctx.textAlign = "center"; ctx.textBaseline = below ? "top" : "bottom";
                        lines.forEach((l, k) => ctx.fillText(l, x, below ? box.y + box.h + 3 + k * 13 : box.y - 3 - (lines.length - 1 - k) * 13));
                    }
                }
                // its label
                ctx.font = (b.kind === "total" || b.kind === "start" ? "600 " : "") + "11px " + font; ctx.fillStyle = b.kind === "total" || b.kind === "start" ? c.strong : c.text;
                if (horiz) { ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(this._fitText(ctx, b.label, catW - 10), m.l - 6, mid); }
                else { ctx.textAlign = "center"; ctx.textBaseline = "top"; this._wrap(ctx, b.label, mid, m.t + ph + 6, slot - 4); }
            });
            this._bars_ = bars;
        }

        // a label under a column on up to two lines, cut with … past that
        _wrap(ctx, text, x, y, w) {
            if (ctx.measureText(text).width <= w) { ctx.fillText(text, x, y); return; }
            const words = String(text).split(/\s+/);
            let line = "", lines = [];
            words.forEach((wd) => { const tryL = line ? line + " " + wd : wd; if (ctx.measureText(tryL).width > w && line) { lines.push(line); line = wd; } else line = tryL; });
            lines.push(line);
            if (lines.length > 2) lines = [lines[0], lines.slice(1).join(" ")];
            lines.forEach((l, k) => ctx.fillText(this._fitText(ctx, l, w), x, y + k * 13));
        }
        _fitText(ctx, t, w) { if (ctx.measureText(t).width <= w) return t; let s = t; while (s.length > 1 && ctx.measureText(s + "…").width > w) s = s.slice(0, -1); return s + "…"; }
        _panelColor() { return getComputedStyle(this).getPropertyValue("--panel").trim() || "#ffffff"; }

        // ---- the pointer: the bar under it (its whole slot counts, so a thin bar is easy to hit) -------
        _hit(e) {
            const pl = this._plotEl();
            if (!pl || !this._boxes.length) return null;
            const r = pl.getBoundingClientRect(), k = r.width / (pl.clientWidth || 1) || 1, x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
            const horiz = this.p.orientation === "horizontal";
            for (let i = 0; i < this._boxes.length; i++) {
                const b = this._boxes[i], pad = horiz ? b.h * 0.3 : b.w * 0.3;
                if (horiz ? y >= b.y - pad && y <= b.y + b.h + pad : x >= b.x - pad && x <= b.x + b.w + pad) return { i, x, y };
            }
            return null;
        }
        _move(e) {
            const h = this._hit(e), i = h ? h.i : -1;
            if (i !== this._hover) { this._hover = i; this.draw(); }
            const tip = this.renderRoot.querySelector(".sc-tip");
            if (!tip) return;
            if (!h || this.p.tooltip === false || !this._bars_) { tip.style.display = "none"; return; }
            const bars = this._bars_, b = bars[i], esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
            const pc = this._pct(bars, b), sign = b.kind === "up" || b.kind === "down";
            tip.innerHTML = "<b>" + esc(b.label) + "</b> <span style='opacity:.6'>" + KIND_NAMES[b.kind] + "</span><br>"
                + "<span style='color:" + this._colorOf(b) + "'>●</span> " + esc(this._fmt(b.value, sign)) + (Number.isFinite(pc) && sign ? " <span style='opacity:.7'>(" + (pc > 0 ? "+" : "−") + Math.abs(Math.round(pc * 10) / 10) + " %)</span>" : "")
                + (sign ? "<br><span style='opacity:.7'>After it: " + esc(this._fmt(b.running)) + "</span>" : "");
            tip.style.display = "block";
            const pl = this._plotEl();
            tip.style.left = Math.max(4, Math.min(pl.clientWidth - tip.offsetWidth - 4, h.x + 12)) + "px";
            tip.style.top = Math.max(4, h.y - tip.offsetHeight - 8) + "px";
        }
        _leave() { if (this._hover !== -1) { this._hover = -1; this.draw(); } const t = this.renderRoot.querySelector(".sc-tip"); if (t) t.style.display = "none"; }
        _click(e) {
            const h = this._hit(e);
            if (!h || this.isEditor || !this._bars_ || this._bars_.sample) return;
            const b = this._bars_[h.i];
            this.emit("barClick", { label: b.label, value: b.value, running: b.running, kind: b.kind });
        }

        exportData(params) {
            const o = this._exportOpts(params);
            if (o.format === "png") return this.exportPNG();
            const bars = this._bars();
            if (bars.sample) return 0;
            const head = ["Step", "Kind", "Value" + (this.p.unit ? " (" + this.p.unit + ")" : ""), "After it"], rows = bars.map((b) => [b.label, KIND_NAMES[b.kind], b.value, b.running]);
            let blob;
            if (o.format === "xlsx") blob = xlsxBlob(head, rows, false, { timeCols: [], textCols: [0, 1] });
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
            const p = this.p, bg = this._tok(p.background), sample = this._sample();
            return html`
                <div class="wf-wrap ${p.border === false ? "borderless" : ""}" part="chart" style=${bg ? "background:" + bg : ""}>
                    ${p.title ? html`<div class="wf-head">${p.title}</div>` : ""}
                    <div class="c-main">
                        <div class="plot" @pointermove=${(e) => this._move(e)} @pointerleave=${() => this._leave()} @click=${(e) => this._click(e)}>
                            <canvas></canvas>
                            <div class="corner" style="right:8px">${this._renderMenu()}</div>
                            <div class="sc-tip"></div>
                            ${this._renderSampleBadge(sample)}
                        </div>
                    </div>
                </div>`;
        }
    }
});
