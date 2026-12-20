// Nexa UI — KPI / Stat: a tile as a ROW (the name and the value side by side: a labelled value display).
//
// Two parts live here:
//   - planRow(): a pure plan of who gets how much width in a row. It never draws and it never reads the DOM; it only asks a
//     `measure(text, px, weight)` function how wide a text is. That keeps the hard part (a long number in a narrow tile)
//     testable on its own.
//   - drawRow(): draws a KPI tile from that plan (called by the KPI's _drawTile when "Name and value" is a row).
//
// The rule of a row: the VALUE is what the person came for, so it is never cut in a way that changes the number.
// When the row is too narrow, things give way in this order:
//   1. the value's font shrinks, down to MIN_VALUE px;
//   2. the small extras beside the value go, the least important first (the age, the label chip, the delta, the arrow);
//   3. the number is written short (1.23B instead of 1,234,567,890), which is still true;
//   4. the "/ target" after the value goes;
//   5. the name goes (it is truncated with "…" long before this; here it has no room left at all);
//   6. and only when even that is not enough, the value shows "###", as Excel does for a number wider than its column.
//      A cut number ("1,234,5…") would read as a different number, so it is never drawn.
import { formatValue } from "../../../nexa-sdk/nexa-component-sdk.js";
import { reduce, numOr } from "./readout.js";
import { fmtDuration } from "./state.js";
import { formatDuration } from "./value-format.js";

/** The smallest value font, in px: below this a number is hard to read on a panel, so the row gives other things up first. */
export const MIN_VALUE = 10;
/** The space between the parts of a row, in px. */
export const GAP = 8;
/** The value shown when it cannot fit at all (as Excel shows a number wider than its column). */
export const NO_ROOM = "###";
/** The narrowest name worth drawing (about four letters and "…"): anything less shows one letter and "…", which says nothing. */
const MIN_NAME = 40;
/** The smallest half-size text worth keeping (the "/ target" after the value), in px. */
const MIN_SMALL = 7;

/**
 * Plans one row. Every width is in px and every part is optional.
 * @param {object} o
 * @param {number} o.width              The width inside the tile's padding.
 * @param {(text: string, px: number, weight: string) => number} o.measure  How wide a text is at a font size and weight.
 * @param {number} o.start              The width taken at the start before the name (a dot, a ring); 0 for none.
 * @param {string} [o.name]             The name ("" or missing: no name).
 * @param {number} [o.nameSize]
 * @param {{pre?: string, text: string, unit?: string, compact?: string}|null} o.value  The value's parts; null: no value.
 * @param {string} [o.weight]           The value's font weight.
 * @param {number} o.maxSize            The value's font size when there is room (the fixed size, or as big as the height allows).
 * @param {string} [o.target]           The target written after the value ("/ 1,000"), or "".
 * @param {{key: string, w: number, sticky?: boolean}[]} [o.extras]  The small things beside the value, the one to give up FIRST
 *                                      at the front. A sticky one (Stale: it says the number is old) stays while anything else
 *                                      can give way, even the whole number before it is written short.
 * @param {boolean} [o.sparkBetween]    A sparkline wanted between the name and the value.
 * @returns {{size: number, text: string, short: boolean, valueW: number, targetShown: boolean, extras: string[], nameW: number, sparkW: number}}
 */
export function planRow(o) {
    const m = o.measure, weight = o.weight || "600", name = o.name || "", nameSize = o.nameSize || 12;
    const extrasAll = (o.extras || []).filter((e) => e && e.w > 0);
    const loose = extrasAll.filter((e) => !e.sticky), sticky = extrasAll.filter((e) => e.sticky);
    const value = o.value && o.value.text !== undefined && o.value.text !== "" ? o.value : null;
    const fullName = name ? m(name, nameSize, "500") : 0;

    // the width of the value at a font size: the number at full size, the prefix / target / unit at half size (as the column tile)
    const valueWidth = (text, target, size) => {
        if (!value) return 0;
        let w = m(text, size, weight);
        if (value.pre) w += m(value.pre + " ", size * 0.5, "500");
        if (target) w += m(" / " + target, size * 0.5, "500");
        if (value.unit) w += m(" " + value.unit, size * 0.5, "500");
        return w;
    };

    // the tries, from the full row to the barest one (see the order at the top of this file)
    const steps = [];
    const texts = [value ? value.text : ""];
    if (value && value.compact && value.compact !== value.text) texts.push(value.compact);
    for (let keep = loose.length; keep >= 0; keep--) steps.push({ keep, text: texts[0], target: o.target || "", nameMin: Math.min(fullName, Math.max(MIN_NAME, fullName * 0.3)) });
    for (const text of texts.slice(1)) steps.push({ keep: 0, text, target: o.target || "", nameMin: Math.min(fullName, MIN_NAME) });
    const last = texts[texts.length - 1];
    if (o.target) steps.push({ keep: 0, text: last, target: "", nameMin: Math.min(fullName, MIN_NAME) });
    if (fullName) steps.push({ keep: 0, text: last, target: "", nameMin: 0 });
    // every step with the sticky extras first; only when none of them fits, the same steps again without them
    const tries = steps.map((st) => Object.assign({ sticky: true }, st));
    if (sticky.length) steps.forEach((st) => tries.push(Object.assign({ sticky: false }, st)));

    for (const tr of tries) {
        const kept = loose.slice(loose.length - tr.keep);
        const extras = extrasAll.filter((e) => kept.indexOf(e) !== -1 || (tr.sticky && e.sticky));
        const extrasW = extras.reduce((a, e) => a + e.w + GAP, 0);
        const fixed = o.start + extrasW + (tr.nameMin ? tr.nameMin + GAP : 0);
        const room = o.width - fixed;
        // (the room kept for the name goes back to the name once the value has its width)
        const reserved = tr.nameMin ? tr.nameMin + GAP : 0;
        if (!value) return finish(o, extras, fullName, { size: 0, text: "", short: false, valueW: 0, targetShown: false }, room + reserved);
        let size = o.maxSize;
        const need = valueWidth(tr.text, tr.target, size);
        // The text width grows nearly in step with the font size, so the size that fits is about one division away. Only
        // nearly: the font is hinted at each size, most of all the half-size unit at 5 or 6 px. So the guess is measured again,
        // and made smaller in small steps until the value really fits.
        if (need > room) size = need > 0 ? Math.floor(size * (room / need) * 10) / 10 : size;
        let valueW = valueWidth(tr.text, tr.target, size);
        while (valueW > room && size >= MIN_VALUE) { size = Math.round((size - 0.25) * 100) / 100; valueW = valueWidth(tr.text, tr.target, size); }
        // the target is written at half size: under 7 px nobody reads it, so it is given up instead (the next steps)
        if (tr.target && size * 0.5 < MIN_SMALL) continue;
        if (size >= MIN_VALUE && room > 0 && valueW <= room) {
            return finish(o, extras, fullName, { size, text: tr.text, short: tr.text !== texts[0], valueW, targetShown: !!tr.target }, room - valueW + reserved);
        }
    }
    // nothing fits: "###" at the smallest size, alone in the row; a row too narrow even for "###" draws no value at all
    // (valueW 0), never a part of it
    const size = MIN_VALUE, hashW = m(NO_ROOM, size, weight);
    const valueW = value && hashW <= o.width - o.start ? hashW : 0;
    return { size, text: NO_ROOM, short: true, valueW, targetShown: false, extras: [], nameW: 0, sparkW: 0 };
}

// the name and the sparkline share what the value and the extras leave
function finish(o, extras, fullName, v, left) {
    let nameW = Math.max(0, Math.min(fullName, left - (fullName ? GAP : 0)));
    if (nameW < Math.min(fullName, MIN_NAME) - 0.5) nameW = 0;
    let sparkW = 0;
    if (o.sparkBetween) {
        const rest = left - nameW - (fullName ? GAP : 0) - GAP;
        sparkW = rest >= 32 ? Math.min(140, rest) : 0;
    }
    return Object.assign(v, { extras: extras.map((e) => e.key), nameW, sparkW });
}

// the word of a status on the label chip ("Normal" when no step speaks)
const STATUS_WORDS = { success: "Normal", warning: "Warning", error: "Alarm", info: "Info", neutral: "Normal", custom: "Normal" };

/**
 * Draws a KPI tile as a row. `el` is the KPI view (its helpers: _valueText, _spec, _delta, _stepFor, statusColor …), `env` what
 * _drawTile has already worked out for the tile (its colours, its figure, its state). The tile's box, its fill and its clip are
 * drawn by _drawTile before this.
 */
export function drawRow(el, ctx, t, b, env) {
    const p = el.p, c = env.c, st = env.st, font = c.font, v = env.v;
    const layout = p.tileLayout === "valueFirst" ? "valueFirst" : "row";
    const pad = Math.max(6, Math.min(12, b.h * 0.15, b.w * 0.04));
    const ih = Math.max(0, b.h - pad * 2), midY = b.y + b.h / 2;
    const measure = (s, px, w) => { ctx.font = (w || "500") + " " + px + "px " + font; return ctx.measureText(s).width; };
    const spec = el._spec(t), mapped = !!(t._map && t._map.has(v));
    const textual = el._isTextual ? el._isTextual(t, v) : mapped;
    const kind = t.valueKind || "number", canTarget = kind === "number" || kind === "duration";
    const tone = env.state || env.own;
    const sparkKind = t.spark || p.spark || "area", hasSpark = sparkKind !== "off" && st.buf.count > 1;
    const sparkAt = hasSpark ? (p.rowSpark || "between") : "none";
    const plan = { box: { x: b.x, y: b.y, w: b.w, h: b.h }, parts: {} };

    // ---- what is behind the row: the fill bar (J) and the faint sparkline (D) ------------------------------------------
    const scale = scaleOf(t);
    if (p.scaleMark === "fill" && scale && Number.isFinite(v)) {
        const f = Math.max(0, Math.min(1, (v - scale.lo) / (scale.hi - scale.lo)));
        ctx.fillStyle = el.hexToRgba(tone, 0.18);
        ctx.fillRect(b.x, b.y, b.w * f, b.h);
        plan.parts.fill = { x: b.x, w: b.w * f };
    }
    if (sparkAt === "behind") {
        const sp = { x: b.x, y: b.y + b.h * 0.4, w: b.w, h: b.h * 0.6 };
        el._drawSpark(ctx, t, st, sp, env.fig, tone, 0.35);
        plan.parts.spark = sp;
    }

    // ---- the start: a stripe at the edge (H), a ring (Q), a dot (E) ---------------------------------------------------------
    let start = 0;
    const mark = p.statusMark || "none";
    if (mark === "stripe") { ctx.fillStyle = tone; ctx.fillRect(b.x, b.y, 4, b.h); plan.parts.stripe = { x: b.x, w: 4 }; }
    const ringD = p.scaleMark === "ring" ? Math.max(12, Math.min(ih, 40)) : 0;
    if (ringD) start += ringD + GAP;
    if (mark === "dot") start += 8 + GAP;

    // ---- the extras beside the value, the one to give up first at the front ---------------------------------------------
    const extras = [];
    const chipW = (s) => measure(s, 10, "600") + 12;
    let ageText = "";
    if (env.stale) ageText = "Stale · " + fmtDuration(Date.now() - st.lastAt);
    else if (p.showAge && st.lastAt && !st.demo) ageText = fmtDuration(Date.now() - st.lastAt) + " ago";
    // (stale is never given up before the value's own context: it says the number is old)
    if (ageText && !env.stale) extras.push({ key: "age", w: measure(ageText, 10, "500") });
    const stepNow = el._stepFor(t, v);
    const labelText = mark === "label" ? (env.stale ? "" : stepNow && stepNow.label ? stepNow.label : STATUS_WORDS[stepNow ? stepNow.status : "neutral"]) : "";
    if (labelText && Number.isFinite(v)) extras.push({ key: "label", w: chipW(labelText) });
    const deltaRef = kind !== "text" && t.deltaFrom && t.deltaFrom !== "none" ? el._refValue(t, st, v) : NaN;
    const delta = Number.isFinite(deltaRef) ? (el._tileDelta ? el._tileDelta(t, v, deltaRef) : el._delta(v, deltaRef, t.deltaAs !== "value", t.upIsGood, spec, t.unit)) : null;
    if (delta) extras.push({ key: "delta", w: p.deltaStyle === "chip" ? chipW(delta.text) : measure(delta.text, 11, "500") });
    const trend = p.trendArrow ? trendOf(st, t) : null;
    if (trend) extras.push({ key: "trend", w: measure(trend.text, 12, "600") });
    if (env.stale) extras.push({ key: "age", w: chipW(ageText), sticky: true });

    // ---- the value's parts, and the plan -------------------------------------------------------------------------------------
    const showValue = p.showValue !== false;
    const vt = el._tileValueText ? el._tileValueText(t, v, st) : el._valueText(v, spec, t._map);
    const compact = !textual && Number.isFinite(v) && (spec.notation || "standard") === "standard" ? formatValue(v, Object.assign({}, spec, { notation: "compact" }), "") : "";
    const target = numOr(t.target, NaN);
    const targetText = p.showTarget && canTarget && Number.isFinite(target) && !mapped
        ? (kind === "duration" ? formatDuration(target, t.durationUnit || "s", t.durationStyle || "auto", t.decimals) : formatValue(target, spec, ""))
        : "";
    const fixedSize = numOr(p.valueSize, 0);
    const maxSize = fixedSize > 0 ? fixedSize : Math.max(MIN_VALUE, Math.min(ih * 0.8, 48));
    const name = p.showName !== false && t.name ? String(t.name) : "", nameSize = numOr(p.nameSize, 12);
    const r = planRow({
        // (value first: the divider takes one more gap)
        width: Math.max(0, b.w - pad * 2), measure, start: start + (layout === "valueFirst" ? GAP : 0), name, nameSize,
        value: showValue ? { pre: textual ? "" : t.prefix || "", text: vt, unit: textual ? "" : t.unit || "", compact } : null,
        weight: p.valueWeight || "600", maxSize, target: targetText, extras, sparkBetween: sparkAt === "between"
    });
    plan.row = r;

    // ---- where each part goes ---------------------------------------------------------------------------------------------
    // a row: [marks][name … spark … ][extras][value]; value first: [marks][value] | [name …][extras]
    const left = b.x + pad, right = b.x + b.w - pad;
    let x = left;
    if (ringD) { drawRing(el, ctx, x, midY, ringD, scale, v, tone, c); plan.parts.ring = { x, w: ringD }; x += ringD + GAP; }
    if (mark === "dot") { ctx.fillStyle = tone; ctx.beginPath(); ctx.arc(x + 4, midY, 4, 0, Math.PI * 2); ctx.fill(); plan.parts.dot = { x, w: 8 }; x += 8 + GAP; }

    let valueX, nameX, extrasX;
    const extrasW = r.extras.reduce((a, k) => a + extras.find((e) => e.key === k).w + GAP, 0);
    if (layout === "valueFirst") {
        valueX = x;
        nameX = x + r.valueW + (r.valueW ? GAP * 2 : 0);
        extrasX = right - extrasW + GAP;
        if (r.valueW && (r.nameW || r.extras.length)) {
            // the divider between the value and the words
            ctx.fillStyle = c.grid; ctx.fillRect(Math.round(x + r.valueW + GAP) - 0.5, midY - ih * 0.35, 1, ih * 0.7);
        }
    } else {
        nameX = x;
        valueX = right - r.valueW;
        extrasX = valueX - extrasW;
    }

    // the words' area: from the name to the extras (or the value); a sparkline between sits at its end, the small print and a
    // sparkline under the name may use all of the rest (they are not limited to the width of a short name)
    const areaEnd = extrasX - GAP;
    const sparkX = r.sparkW > 0 ? areaEnd - r.sparkW : areaEnd + GAP;
    const wordsW = Math.max(0, sparkX - GAP - nameX);

    // the name, and the small print under it (the subtitle, or min · avg · max) when the row is tall enough for two lines
    let small = "";
    if (p.smallPrint === "stats") small = statsOf(el, t, st, spec);
    else small = t.subtitle ? String(t.subtitle) : "";
    const underSpark = sparkAt === "underName";
    const twoLines = ih >= nameSize + 15;
    if (underSpark || !twoLines) small = "";
    ctx.textBaseline = "middle"; ctx.textAlign = "left";
    if (r.nameW > 0) {
        const lines = small ? 2 : underSpark && twoLines ? 2 : 1;
        const ny = lines === 2 ? midY - 7 : midY;
        ctx.font = "500 " + nameSize + "px " + font; ctx.fillStyle = env.muted;
        const nt = el._fit(ctx, name, r.nameW);
        ctx.fillText(nt, nameX, ny);
        plan.parts.name = { x: nameX, w: ctx.measureText(nt).width, text: nt };
        if (small) {
            ctx.font = "400 11px " + font; ctx.fillStyle = el.hexToRgba(env.muted, 0.8);
            const s = el._fit(ctx, small, wordsW);
            ctx.fillText(s, nameX, ny + nameSize / 2 + 8);
            plan.parts.small = { x: nameX, w: ctx.measureText(s).width, text: s };
        }
        if (underSpark && twoLines && hasSpark) {
            const sy = ny + nameSize / 2 + 3, sp = { x: nameX, y: sy, w: Math.max(r.nameW, wordsW), h: Math.max(8, b.y + b.h - pad - sy) };
            el._drawSpark(ctx, t, st, sp, env.fig, tone, 1);
            plan.parts.spark = sp;
        }
    }

    // the sparkline between the name and the value (B)
    if (r.sparkW > 0) {
        const sp = { x: sparkX, y: midY - ih * 0.35, w: r.sparkW, h: ih * 0.7 };
        el._drawSpark(ctx, t, st, sp, env.fig, tone, 1);
        plan.parts.spark = sp;
    } else if (p.leaderDots && r.nameW > 0 && r.valueW > 0 && layout === "row") {
        // the leader dots (G): from the end of the name to the extras / the value
        const from = nameX + plan.parts.name.w + 6, to = (r.extras.length ? extrasX : valueX) - 6;
        if (to - from >= 12) {
            ctx.save(); ctx.strokeStyle = el.hexToRgba(env.muted, 0.6); ctx.lineWidth = 1; ctx.setLineDash([1, 3]);
            const ly = Math.round(midY + Math.min(nameSize, r.size) * 0.3) + 0.5;
            ctx.beginPath(); ctx.moveTo(from, ly); ctx.lineTo(to, ly); ctx.stroke(); ctx.restore();
            plan.parts.dots = { x: from, w: to - from };
        }
    }

    // the extras, in their order on screen: the arrow, the delta, the label, the age (the opposite of the order they go in)
    plan.parts.extras = [];
    let ex = extrasX;
    for (const k of ["trend", "delta", "label", "age"]) {
        if (r.extras.indexOf(k) === -1) continue;
        const w = extras.find((e) => e.key === k).w;
        if (k === "trend") { ctx.font = "600 12px " + font; ctx.fillStyle = trend.good === null ? env.muted : el.statusColor(trend.good ? "success" : "error"); ctx.fillText(trend.text, ex, midY); }
        else if (k === "delta") {
            const col = delta.flat || env.bgFill ? env.muted : el.statusColor(delta.good ? "success" : "error");
            if (p.deltaStyle === "chip") chip(el, ctx, ex, midY, w, delta.text, col, font);
            else { ctx.font = "500 11px " + font; ctx.fillStyle = col; ctx.fillText(delta.text, ex, midY); }
        } else if (k === "label") chip(el, ctx, ex, midY, w, labelText, stepNow ? env.state || el.statusColor(stepNow.status) : el.statusColor("neutral"), font);
        else if (env.stale) chip(el, ctx, ex, midY, w, ageText, el.statusColor("neutral"), font);
        else { ctx.font = "500 10px " + font; ctx.fillStyle = env.muted; ctx.fillText(ageText, ex, midY); }
        plan.parts.extras.push({ key: k, x: ex, w });
        ex += w + GAP;
    }

    // the value: the prefix, the number, "/ target", the unit; the number in the state's colour (as the column tile)
    if (r.valueW > 0) {
        const size = r.size, half = Math.round(size * 0.5 * 10) / 10, wgt = p.valueWeight || "600";
        let vx = valueX;
        const pre = r.text === NO_ROOM || textual ? "" : t.prefix || "";
        const unit = r.text === NO_ROOM || textual ? "" : t.unit || "";
        if (pre) { ctx.font = "500 " + half + "px " + font; ctx.fillStyle = env.muted; ctx.fillText(pre + " ", vx, midY + size * 0.12); vx += ctx.measureText(pre + " ").width; }
        ctx.font = wgt + " " + size + "px " + font;
        ctx.fillStyle = env.mode === "value" && env.state ? env.state : env.text;
        ctx.fillText(r.text, vx, midY); vx += ctx.measureText(r.text).width;
        if (r.targetShown) { ctx.font = "500 " + half + "px " + font; ctx.fillStyle = env.muted; ctx.fillText(" / " + targetText, vx, midY + size * 0.12); vx += ctx.measureText(" / " + targetText).width; }
        if (unit) { ctx.font = "500 " + half + "px " + font; ctx.fillStyle = env.muted; ctx.fillText(" " + unit, vx, midY + size * 0.12); vx += ctx.measureText(" " + unit).width; }
        plan.parts.value = { x: valueX, w: vx - valueX, size, text: r.text };
    }

    // the progress to the target (I): a thin bar along the bottom of the row
    if (canTarget && t.showProgress !== false && Number.isFinite(target) && target !== 0 && Number.isFinite(v) && ih >= 16) {
        const f = Math.max(0, Math.min(1, v / target)), by = b.y + b.h - 4;
        ctx.fillStyle = c.grid; ctx.fillRect(left, by, right - left, 2);
        ctx.fillStyle = tone; ctx.fillRect(left, by, (right - left) * f, 2);
        plan.parts.progress = { x: left, w: (right - left) * f };
    }

    // a divider under the row when the tiles have no frame (E), except under the last row
    if (p.tileBorder === false && !b.lastRow) { ctx.fillStyle = c.grid; ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1); }
    ctx.textBaseline = "top";
    return plan;
}

// a tile's scale for the fill bar and the ring: from Scale from / to (the sparkline's fixed scale), else 0 to its target
function scaleOf(t) {
    const lo = numOr(t.sparkMin, 0), hiSet = numOr(t.sparkMax, NaN), target = numOr(t.target, NaN);
    const hi = Number.isFinite(hiSet) ? hiSet : target;
    return Number.isFinite(lo) && Number.isFinite(hi) && hi > lo ? { lo, hi } : null;
}

// the last move: ▲ / ▼ / ■ against the value before, good or bad by "Up is good"
function trendOf(st, t) {
    const b = st.buf;
    if (b.count < 2) return null;
    const d = b.getY(b.count - 1) - b.getY(b.count - 2);
    if (d === 0) return { text: "■", good: null };
    return { text: d > 0 ? "▲" : "▼", good: (d > 0) === (t.upIsGood !== false) };
}

// min · avg · max over the tile's window, in its format
function statsOf(el, t, st, spec) {
    if (!st.buf.count || t.valueKind === "text") return "";
    const from = el._figure(t, st).from;
    const f = (how) => (el._tileValueText ? el._tileValueText(t, reduce(st.buf, how, from), st) : formatValue(reduce(st.buf, how, from), spec, ""));
    return "min " + f("min") + " · avg " + f("avg") + " · max " + f("max");
}

// a ring (Q): the track, and the value's part of its scale
function drawRing(el, ctx, x, cy, d, scale, v, tone, c) {
    const lw = Math.max(3, d * 0.14), r = d / 2 - lw / 2, cx = x + d / 2;
    ctx.save(); ctx.lineWidth = lw; ctx.lineCap = "round";
    ctx.strokeStyle = c.grid; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    if (scale && Number.isFinite(v)) {
        const f = Math.max(0, Math.min(1, (v - scale.lo) / (scale.hi - scale.lo)));
        if (f > 0) { ctx.strokeStyle = tone; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke(); }
    }
    ctx.restore();
}

// a rounded chip with a text on it (the delta, the label, Stale)
function chip(el, ctx, x, cy, w, text, color, font) {
    ctx.fillStyle = color;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, cy - 8, w, 16, 8); else ctx.rect(x, cy - 8, w, 16); ctx.fill();
    ctx.font = "600 10px " + font; ctx.fillStyle = el._onColor(color); ctx.fillText(text, x + 6, cy);
}
