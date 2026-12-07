// Nexa UI — Sankey: where a flow goes (the plant's energy from the grid to the chillers, compressors and lines; material from
// the silos through the mixers to the products; a budget into departments).
//
// One row per flow: from, to, value ([{ from: "Grid", to: "Chillers", value: 400 }]). The boxes (nodes) and their columns come
// from the rows: a node with nothing coming in is on the left, every step of a path one column on. The same from -> to twice is
// ONE flow (the values added). A node's size is the larger of what comes in and what goes out, so a loss shows as a gap.
// Hovering a node or a flow lights up its whole path (everything that feeds it and everything it feeds). Cycles are allowed in
// the data but drawn without going back: the flow that would close the loop is left out of the picture (it is still in the
// export).
import { html, css, formatValue } from "../../../nexa-sdk/nexa-component-sdk.js";
import { PREFIX, part, defineUI } from "../core.js";
import { ChartElement, chartCommon, opt, numOr } from "./core.js";
import { exportProps } from "./props.js";
import { xlsxBlob } from "./export.js";

const NODE_FIELDS = {
    name: { type: "string", label: "Name", default: "Node", help: "As the rows name it (from / to)." },
    label: { type: "string", label: "Shown as", default: "", help: "Empty: the name." },
    color: { type: "color", label: "Colour", default: "", tokens: "colors", help: "Empty: the theme's chart colours in turn." },
    column: { type: "number", label: "Column", default: "", min: 0, help: "Empty: from the flows (0 = the left)." }
};

/**
 * The picture of the flows: { nodes: [{ name, value, in, out, col, k }], links: [{ source, target, value }] }, pure.
 * A flow back to an earlier column (a cycle) is kept out of the drawing (`back` lists them).
 */
export function sankeyModel(rows, f, nodeList) {
    const nodes = new Map(), links = new Map(), order = [];
    const node = (name) => { if (!nodes.has(name)) { nodes.set(name, { name, in: 0, out: 0, k: nodes.size }); order.push(name); } return nodes.get(name); };
    // (the Nodes list only dresses the nodes of the rows: it adds none, and does not change their order or colours)
    rows.forEach((r) => {
        if (!r || typeof r !== "object") return;
        const a = r[f.from], b = r[f.to], raw = r[f.value], v = raw === null || raw === undefined || raw === "" ? NaN : Number(raw);
        if (a === undefined || a === null || b === undefined || b === null || !(v > 0)) return;   // no 0 / minus flow: it has no width
        const s = String(a), t = String(b);
        if (s === t) return;
        node(s); node(t);
        const key = s + "\u0000" + t;
        const l = links.get(key) || { source: s, target: t, value: 0 };
        l.value += v; links.set(key, l);
    });
    // the columns: the longest path from a node with nothing coming in, walked depth first; a flow to a node on the walk's
    // own path closes a loop: it is a back flow, left out
    const outOf = new Map(), back = [];
    order.forEach((n) => outOf.set(n, []));
    links.forEach((l) => outOf.get(l.source).push(l));
    const col = new Map(), state = new Map();   // state: 1 = on the walk now, 2 = done
    const walk = (n) => {
        state.set(n, 1);
        outOf.get(n).forEach((l) => {
            if (state.get(l.target) === 1) { l.back = true; back.push(l); return; }
            if (state.get(l.target) !== 2) walk(l.target);
        });
        state.set(n, 2);
    };
    // where the walks start: the nodes nothing comes into, then the most source-like (the most going out over coming in), so in
    // a ring the flow that is cut is the small one going back (Line 1 -> Grid), not the big ones going forward
    const net = new Map(order.map((n) => [n, 0]));
    links.forEach((l) => { net.set(l.source, net.get(l.source) + l.value); net.set(l.target, net.get(l.target) - l.value); });
    const hasIn = new Set(); links.forEach((l) => hasIn.add(l.target));
    order.filter((n) => !hasIn.has(n)).forEach((n) => { if (!state.get(n)) walk(n); });
    order.slice().sort((a, b) => net.get(b) - net.get(a)).forEach((n) => { if (!state.get(n)) walk(n); });
    // longest path over the forward flows (in the order of a topological sort: Kahn's)
    const fwd = [...links.values()].filter((l) => !l.back), indeg = new Map(order.map((n) => [n, 0]));
    fwd.forEach((l) => indeg.set(l.target, indeg.get(l.target) + 1));
    const queue = order.filter((n) => indeg.get(n) === 0);
    order.forEach((n) => col.set(n, 0));
    while (queue.length) {
        const n = queue.shift();
        fwd.filter((l) => l.source === n).forEach((l) => { col.set(l.target, Math.max(col.get(l.target), col.get(n) + 1)); indeg.set(l.target, indeg.get(l.target) - 1); if (!indeg.get(l.target)) queue.push(l.target); });
    }
    fwd.forEach((l) => { nodes.get(l.source).out += l.value; nodes.get(l.target).in += l.value; });
    const own = new Map((nodeList || []).filter((n) => n && n.name).map((n) => [String(n.name), n]));
    const list = order.map((n) => {
        const o = nodes.get(n), mine = own.get(n), fixed = mine && mine.column !== "" && mine.column !== undefined && mine.column !== null && Number.isFinite(Number(mine.column)) ? Math.max(0, Math.round(Number(mine.column))) : null;
        return Object.assign(o, { value: Math.max(o.in, o.out), col: fixed !== null ? fixed : col.get(n), own: mine || null });
    }).filter((n) => n.value > 0);
    return { nodes: list, links: fwd, back };
}

export const sankey = defineUI({
    ...chartCommon,
    id: PREFIX + "sankey",
    label: "Sankey",
    icon: "fa fa-random",
    size: { w: 640, h: 360 },
    help: "Where a flow goes: energy from the grid to the chillers, compressors and lines; material through the mixers to the products. One row per flow (from, to, value); the boxes and their columns come from the rows; hover lights up a whole path.",
    version: 1,

    groups: ["Data", "Nodes", "Flows", "Labels", "General", "Export"],

    properties: {
        rows: { type: "json", group: "Data", label: "Rows", default: [], help: "[{ \"from\": \"Grid\", \"to\": \"Chillers\", \"value\": 400 }, …]. The same from -> to twice is one flow (added). Logic: the Sankey data node." },
        fromField: { type: "string", group: "Data", label: "From field", default: "from", bindable: false },
        toField: { type: "string", group: "Data", label: "To field", default: "to", bindable: false },
        valueField: { type: "string", group: "Data", label: "Value field", default: "value", bindable: false, help: "A flow of 0 or less is not drawn." },
        maxRows: { type: "number", group: "Data", label: "Rows kept", default: 10000, min: 10, help: "Append rows: the oldest go past this many." },

        nodes: { type: "list", group: "Nodes", label: "Nodes", noun: "node", default: [], help: "Optional: a node's own label, colour or column. Every node of the rows is drawn without being listed.", item: { fields: NODE_FIELDS, noun: "node" } },
        align: { type: "enum", group: "Nodes", label: "Ends", default: "justify", options: opt([["justify", "Every end on the right"], ["left", "Where its path ends"]]), help: "A node nothing leaves: in the last column, or one column after what feeds it." },
        nodeWidth: { type: "number", group: "Nodes", label: "Width", default: 14, min: 4, max: 40, unit: "px" },
        nodePadding: { type: "number", group: "Nodes", label: "Space between", default: 12, min: 2, max: 60, unit: "px" },

        linkColor: { type: "enum", group: "Flows", label: "Colour", default: "source", options: opt([["source", "As the node it leaves"], ["target", "As the node it enters"], ["neutral", "One grey"]]) },
        linkOpacity: { type: "number", group: "Flows", label: "Strength", default: 0.4, min: 0.1, max: 1, step: 0.05 },
        highlight: { type: "boolean", group: "Flows", label: "Hover lights up the whole path", default: true },

        labels: { type: "boolean", group: "Labels", label: "Node names", default: true },
        values: { type: "enum", group: "Labels", label: "With", default: "value", options: opt([["value", "Its value"], ["none", "Nothing"]]) },
        unit: { type: "string", group: "Labels", label: "Unit", default: "" },
        decimals: { type: "number", group: "Labels", label: "Decimals", default: "", min: 0, max: 6 },

        title: { type: "string", group: "General", label: "Title", default: "" },
        background: { type: "color", group: "General", label: "Background", default: "", tokens: "colors" },
        border: { type: "boolean", group: "General", label: "Border", default: true },
        tooltip: { type: "boolean", group: "General", label: "Tooltip", default: true },
        ...exportProps({ thresholds: false })
    },

    parts: { chart: part("Chart container", "chart") },

    events: {
        nodeClick: { label: "On Node Click", payload: { name: "string", value: "number", in: "number", out: "number" }, help: "A click on a box: its name, size, what comes in and what goes out." },
        linkClick: { label: "On Flow Click", payload: { from: "string", to: "string", value: "number", percent: "number" }, help: "A click on a flow: where from, where to, its value and its % of what leaves its source." }
    },
    // Its Logic: ONE data node ("Sankey data"): the rows, with From / To / Value typed there; Replace (a new picture) or Append (flows
    // added: the same from -> to adds up).
    logic: {
        data: {
            action: "setRows", appendAction: "appendRows", label: "Sankey data", shape: "rows",
            fields: ["fromField", "toField", "valueField"],
            example: [{ from: "Grid", to: "Chillers", value: 400 }, { from: "Grid", to: "Compressors", value: 300 }, { from: "Compressors", to: "Line 1", value: 180 }],
            help: "A row per flow [{ from, to, value }, …]."
        },
        dataProps: ["rows"],
        actions: ["clearAll", "exportData"]
    },

    actions: {
        setRows: { label: "Set rows", example: "[{ \"from\": \"Grid\", \"to\": \"Chillers\", \"value\": 400 }]" },
        appendRows: { label: "Append rows", example: "[{ \"from\": \"Grid\", \"to\": \"Chillers\", \"value\": 4 }]" },
        clearAll: { label: "Clear" },
        exportData: { label: "Export (download)", params: { format: "string" }, example: "{ \"format\": \"xlsx\" }  (csv | xlsx | png)" }
    },

    view: class extends ChartElement {
        static styles = [...ChartElement.styles, css`
            .sk-wrap { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; box-sizing: border-box; overflow: hidden;
                border-radius: var(--r, 4px); background: var(--panel, #181b1f); border: 1px solid var(--bd, #2c3235); }
            .sk-wrap.borderless { border-color: transparent; }
            .sk-head { flex: 0 0 auto; padding: 10px 14px 0; font-size: 14px; font-weight: 600; color: var(--fg); }
            .sc-tip { position: absolute; pointer-events: none; z-index: 6; display: none; padding: 6px 9px; border-radius: 4px; background: var(--panel, #181b1f); border: 1px solid var(--bd, #2c3235);
                color: var(--fg, #fff); font: 12px/1.5 var(--nexa-fonts-body, sans-serif); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); white-space: nowrap; }
        `];

        _rowsData = null;
        _hover = null;     // { node } or { link }
        _drawn = null;     // the last layout: { nodes, links } with their boxes and paths

        _rows() { const r = this._rowsData || this.p.rows; return Array.isArray(r) ? r : []; }
        _editor() { return !!(this._ctx && this._ctx.mode === "editor"); }
        _hasData() { return this._rows().length > 0; }
        _sample() { return this._editor() && !this._hasData(); }

        _take(params) { return Array.isArray(params) ? params : params && Array.isArray(params.rows) ? params.rows : params && typeof params === "object" ? [params] : null; }
        setRows(params) { const r = this._take(params); if (r) { this._rowsData = r.slice(); this._hover = null; this.scheduleDraw(); this.requestUpdate(); } }
        appendRows(params) {
            const r = this._take(params);
            if (!r) return;
            const all = (this._rowsData || this._rows().slice()).concat(r), keep = Math.max(10, numOr(this.p.maxRows, 10000));
            this._rowsData = all.length > keep ? all.slice(all.length - keep) : all;
            this.scheduleDraw(); this.requestUpdate();
        }
        clearAll() { this._rowsData = []; this._hover = null; this.scheduleDraw(); this.requestUpdate(); }

        _model() {
            const p = this.p, sample = this._sample();
            const rows = sample ? [{ from: "Grid", to: "Chillers", value: 400 }, { from: "Grid", to: "Compressors", value: 300 }, { from: "Grid", to: "Lighting", value: 100 }, { from: "Solar", to: "Compressors", value: 80 },
                { from: "Grid", to: "Other", value: 120 }, { from: "Chillers", to: "Line 1", value: 250 }, { from: "Chillers", to: "Line 2", value: 150 }, { from: "Compressors", to: "Line 1", value: 220 }, { from: "Compressors", to: "Line 2", value: 160 }] : this._rows();
            const f = sample ? { from: "from", to: "to", value: "value" } : { from: p.fromField || "from", to: p.toField || "to", value: p.valueField || "value" };
            const m = sankeyModel(rows, f, sample ? [] : Array.isArray(p.nodes) ? p.nodes : []);
            m.sample = sample;
            return m;
        }

        _fmt(v) { const d = this.p.decimals; return formatValue(v, { decimals: d === "" || d === undefined || d === null ? "auto" : String(d) }, this.p.unit || ""); }
        _colorOf(n) { return (n.own && this._tok(n.own.color)) || this.seriesColor(n.k); }
        _nameOf(n) { return (n.own && n.own.label) || n.name; }

        // ---- the layout: columns across, nodes stacked in each, then moved toward what they connect to ---------------------
        _layout(m, w, h) {
            const p = this.p, nw = numOr(p.nodeWidth, 14), pad = numOr(p.nodePadding, 12);
            const byName = new Map(m.nodes.map((n) => [n.name, n]));
            const links = m.links.filter((l) => byName.has(l.source) && byName.has(l.target)).map((l) => ({ ...l, s: byName.get(l.source), t: byName.get(l.target) }));
            let last = Math.max(0, ...m.nodes.map((n) => n.col));
            // Every end on the right: a node nothing leaves goes to the last column (unless its column is the user's)
            if (p.align !== "left") m.nodes.forEach((n) => { if (!n.out && !(n.own && n.own.column !== "" && n.own.column !== undefined && n.own.column !== null)) n.col = last; });
            last = Math.max(0, ...m.nodes.map((n) => n.col));
            const cols = Array.from({ length: last + 1 }, () => []);
            m.nodes.forEach((n) => cols[n.col].push(n));
            // the room for the labels: the left column's names go right of it, the right column's left of it
            const top = (p.exportButton !== false ? 24 : 6) + (m.sample ? 14 : 0), bottom = 6, left = 4, right = 4;
            const ph = h - top - bottom, colX = (c) => left + (last ? (c / last) * (w - left - right - nw) : (w - nw) / 2);
            const ky = Math.min(...cols.filter((c) => c.length).map((c) => (ph - (c.length - 1) * pad) / c.reduce((s, n) => s + n.value, 0)));
            const k = Number.isFinite(ky) && ky > 0 ? ky : 0;
            cols.forEach((c, ci) => { let y = top; c.forEach((n) => { n.x0 = colX(ci); n.x1 = n.x0 + nw; n.y0 = y; n.y1 = y + Math.max(1, n.value * k); y = n.y1 + pad; }); });
            // a few passes: each node toward the weighted middle of what it connects to, then pushed apart (d3-sankey's way)
            const mid = (n) => (n.y0 + n.y1) / 2;
            const settle = (c) => {
                c.sort((a, b) => a.y0 - b.y0);
                let y = top;
                c.forEach((n) => { const dy = y - n.y0; if (dy > 0) { n.y0 += dy; n.y1 += dy; } y = n.y1 + pad; });
                let over = y - pad - (top + ph);
                if (over > 0) for (let i = c.length - 1; i >= 0; i--) { const n = c[i]; n.y0 -= over; n.y1 -= over; over = i ? n.y0 - pad - c[i - 1].y1 : 0; if (over >= 0) break; over = -over; }
            };
            for (let pass = 0; pass < 6; pass++) {
                const a = 0.7 * Math.pow(0.9, pass);
                const go = (c, toward) => c.forEach((n) => {
                    const ls = links.filter((l) => (toward === "in" ? l.t === n : l.s === n));
                    if (!ls.length) return;
                    const sum = ls.reduce((s, l) => s + l.value, 0), want = ls.reduce((s, l) => s + mid(toward === "in" ? l.s : l.t) * l.value, 0) / sum;
                    const dy = (want - mid(n)) * a; n.y0 += dy; n.y1 += dy;
                });
                cols.forEach((c, i) => { if (i) { go(c, "in"); settle(c); } });
                for (let i = cols.length - 2; i >= 0; i--) { go(cols[i], "out"); settle(cols[i]); }
            }
            // each flow's place on its two nodes: stacked in the order of the other end's height (no crossing at the nodes)
            m.nodes.forEach((n) => {
                let sy = n.y0, ty = n.y0;
                links.filter((l) => l.s === n).sort((a, b) => mid(a.t) - mid(b.t)).forEach((l) => { l.w = l.value * k; l.sy0 = sy; sy += l.w; });
                links.filter((l) => l.t === n).sort((a, b) => mid(a.s) - mid(b.s)).forEach((l) => { l.ty0 = ty; ty += l.value * k; });
            });
            links.forEach((l) => {
                const x0 = l.s.x1, x1 = l.t.x0, xm = (x0 + x1) / 2, path = new Path2D();
                path.moveTo(x0, l.sy0); path.bezierCurveTo(xm, l.sy0, xm, l.ty0, x1, l.ty0);
                path.lineTo(x1, l.ty0 + l.w); path.bezierCurveTo(xm, l.ty0 + l.w, xm, l.sy0 + l.w, x0, l.sy0 + l.w); path.closePath();
                l.path = path;
            });
            return { nodes: m.nodes, links, last, sample: m.sample, back: m.back };
        }

        // what a hover lights up: the node or flow, everything upstream of it and everything downstream
        _lit(d) {
            const h = this._hover;
            if (!h || this.p.highlight === false) return null;
            const nodes = new Set(), links = new Set();
            const up = (n) => d.links.forEach((l) => { if (l.t === n && !links.has(l)) { links.add(l); nodes.add(l.s); up(l.s); } });
            const down = (n) => d.links.forEach((l) => { if (l.s === n && !links.has(l)) { links.add(l); nodes.add(l.t); down(l.t); } });
            if (h.node) { nodes.add(h.node); up(h.node); down(h.node); }
            else if (h.link) { links.add(h.link); nodes.add(h.link.s); nodes.add(h.link.t); up(h.link.s); down(h.link.t); }
            return { nodes, links };
        }

        draw() { if (!this.ctx || !this.canvas) return; const { w, h } = this._layoutSize(); if (w > 0 && h > 0) this._drawInto(this.ctx, w, h); }

        _drawInto(ctx, w, h) {
            this._clearCanvas(ctx, w, h);
            const p = this.p, c = this._colors(), m = this._model();
            if (!m.nodes.length) { this._drawn = null; return; }
            const d = this._layout(m, w, h);
            // keep the hovered thing across a redraw by its names (the layout makes new objects)
            if (this._hover && this._hover.node) this._hover = { node: d.nodes.find((n) => n.name === this._hover.node.name) || null };
            if (this._hover && this._hover.link) this._hover = { link: d.links.find((l) => l.source === this._hover.link.source && l.target === this._hover.link.target) || null };
            this._drawn = d;
            const lit = this._lit(d), op = Math.max(0.1, Math.min(1, numOr(p.linkOpacity, 0.4)));
            d.links.forEach((l) => {
                const col = p.linkColor === "target" ? this._colorOf(l.t) : p.linkColor === "neutral" ? c.text : this._colorOf(l.s);
                ctx.fillStyle = this.hexToRgba(col, lit ? (lit.links.has(l) ? Math.min(1, op + 0.3) : op * 0.25) : op);
                ctx.fill(l.path);
            });
            d.nodes.forEach((n) => {
                ctx.fillStyle = lit && !lit.nodes.has(n) ? this.hexToRgba(this._colorOf(n), 0.35) : this._colorOf(n);
                ctx.fillRect(n.x0, n.y0, n.x1 - n.x0, n.y1 - n.y0);
            });
            if (p.labels !== false) {
                ctx.font = "11px " + c.font; ctx.textBaseline = "middle";
                d.nodes.forEach((n) => {
                    const end = n.col === d.last && d.last > 0, x = end ? n.x0 - 6 : n.x1 + 6;
                    ctx.textAlign = end ? "right" : "left";
                    ctx.fillStyle = lit && !lit.nodes.has(n) ? this.hexToRgba(c.text, 0.5) : c.strong;
                    const text = this._nameOf(n) + (p.values !== "none" ? "  " + this._fmt(n.value) : "");
                    ctx.fillText(text, x, (n.y0 + n.y1) / 2);
                });
            }
        }

        _panelColor() { return getComputedStyle(this).getPropertyValue("--panel").trim() || "#ffffff"; }

        // ---- the pointer: a node first (its box and a few px around it), else the flow under it ----------------------------
        _hit(e) {
            const pl = this._plotEl(), d = this._drawn;
            if (!pl || !d || !this.ctx) return null;
            const r = pl.getBoundingClientRect(), k = r.width / (pl.clientWidth || 1) || 1, x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
            const n = d.nodes.find((q) => x >= q.x0 - 3 && x <= q.x1 + 3 && y >= q.y0 - 2 && y <= q.y1 + 2);
            if (n) return { node: n, x, y };
            // isPointInPath works in the canvas' own pixels: reset the transform for the test (the paths are in CSS px)
            const ctx = this.ctx;
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
            const s = this.canvas.width / (this.canvas.clientWidth || 1);
            ctx.scale(s, s);
            let link = null;
            for (let i = d.links.length - 1; i >= 0; i--) if (ctx.isPointInPath(d.links[i].path, x * s, y * s)) { link = d.links[i]; break; }
            ctx.restore();
            return link ? { link, x, y } : null;
        }
        _move(e) {
            const h = this._hit(e), was = this._hover;
            const same = (a, b) => (!a && !b) || (a && b && a.node === b.node && a.link === b.link);
            if (!same(h && { node: h.node, link: h.link }, was)) { this._hover = h ? { node: h.node, link: h.link } : null; this.draw(); }
            const tip = this.renderRoot.querySelector(".sc-tip");
            if (!tip) return;
            if (!h || this.p.tooltip === false) { tip.style.display = "none"; return; }
            const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
            if (h.node) {
                const n = h.node;
                tip.innerHTML = "<span style='color:" + this._colorOf(n) + "'>■</span> <b>" + esc(this._nameOf(n)) + "</b> " + esc(this._fmt(n.value))
                    + (n.in ? "<br><span style='opacity:.7'>In</span> " + esc(this._fmt(n.in)) : "") + (n.out ? "<br><span style='opacity:.7'>Out</span> " + esc(this._fmt(n.out)) : "")
                    + (n.in && n.out && n.in > n.out ? "<br><span style='opacity:.7'>Not going on</span> " + esc(this._fmt(n.in - n.out)) : "");
            } else {
                const l = h.link, pc = l.s.out ? (l.value / l.s.out) * 100 : 0;
                tip.innerHTML = "<b>" + esc(this._nameOf(l.s)) + " → " + esc(this._nameOf(l.t)) + "</b><br>" + esc(this._fmt(l.value)) + " <span style='opacity:.7'>(" + Math.round(pc * 10) / 10 + " % of " + esc(this._nameOf(l.s)) + ")</span>";
            }
            tip.style.display = "block";
            const pl = this._plotEl();
            tip.style.left = Math.max(4, Math.min(pl.clientWidth - tip.offsetWidth - 4, h.x + 12)) + "px";
            tip.style.top = Math.max(4, h.y - tip.offsetHeight - 8) + "px";
        }
        _leave() { if (this._hover) { this._hover = null; this.draw(); } const t = this.renderRoot.querySelector(".sc-tip"); if (t) t.style.display = "none"; }
        _click(e) {
            const h = this._hit(e);
            if (!h || this.isEditor || !this._drawn || this._drawn.sample) return;
            if (h.node) this.emit("nodeClick", { name: h.node.name, value: h.node.value, in: h.node.in, out: h.node.out });
            else this.emit("linkClick", { from: h.link.source, to: h.link.target, value: h.link.value, percent: h.link.s.out ? Math.round((h.link.value / h.link.s.out) * 1000) / 10 : 0 });
        }

        // ---- export: the flows (and the nodes on a sheet of their own in Excel) -------------------------------------------
        exportData(params) {
            const o = this._exportOpts(params);
            if (o.format === "png") return this.exportPNG();
            const m = this._model();
            if (m.sample) return 0;
            const unit = this.p.unit ? " (" + this.p.unit + ")" : "";
            const head = ["From", "To", "Value" + unit], rows = m.links.concat(m.back).map((l) => [l.source, l.target, l.value]);
            let blob;
            if (o.format === "xlsx") blob = xlsxBlob(head, rows, false, { timeCols: [], textCols: [0, 1], sheets: [{ name: "Nodes", header: ["Node", "In" + unit, "Out" + unit, "Column"], rows: m.nodes.map((n) => [n.name, n.in, n.out, n.col]), timeCols: [], textCols: [0] }] });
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
            const clear = this._clearCanvas, hover = this._hover, drawn = this._drawn;
            this._clearCanvas = () => {}; this._exporting = { png: true }; this._hover = null;
            try { this._drawInto(ctx, w, h); } finally { this._clearCanvas = clear; this._exporting = null; this._hover = hover; this._drawn = drawn; }
            return new Promise((resolve) => out.toBlob((blob) => { if (!blob) { resolve(null); return; } const name = this._getExportFileName("png", "all"); this._download(blob, name); this._lastExport = { name, blob, width: out.width }; resolve(this._lastExport); }, "image/png"));
        }

        render() {
            const p = this.p, bg = this._tok(p.background), sample = this._sample();
            return html`
                <div class="sk-wrap ${p.border === false ? "borderless" : ""}" part="chart" style=${bg ? "background:" + bg : ""}>
                    ${p.title ? html`<div class="sk-head">${p.title}</div>` : ""}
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
