'use strict';

// The generated matrices: every component x every inspector prop x its values, and every component x every interaction. Nothing here is written per component: it all
// comes from the component's own props schema (type, options, min / max), so a prop added tomorrow is tested tomorrow.
//
//   PROPS matrix  : each value of each prop is set on a fresh component. It must not throw, must not draw nothing, must not make the host overflow more than the
//                   default does. A prop whose every value draws the same thing is reported as "dead" (information, not a failure: some props need data or another prop).
//   STATE matrix  : each component is hovered, clicked, focused (Tab), clicked + Escape. The host and the page must keep their size (a popover that sticks out of a
//                   40 px field makes its frame grow: the Date Time bug this test was made for).
//
//   KEYBOARD      : Tab must reach the control inside a component and show it is focused; Escape must close what a click opened. THEME: text contrast in light and dark.
//                   SIZES: the state matrix runs at 120x40, 320x120 and 640x400.
//
//   node test/matrix.test.js                 everything
//   node test/matrix.test.js --only "date"   components whose id matches
//   node test/matrix.test.js --report        also print the dead props and every finding in full

const path = require('path');
const { withHarness } = require('@kufayeka/node-red-nexa-dashboard/sdk/testkit');

const onlyAt = process.argv.indexOf('--only'), only = onlyAt !== -1 ? new RegExp(process.argv[onlyAt + 1] || '.', 'i') : null;
const full = process.argv.includes('--report');
const SLACK = 2;   // px of overflow more than the default draws: rounding, not a bug

// Known, explained exceptions: "component:prop" (a prop that is meant to make the host overflow) or "component:*" for the state matrix. Every line says why.
const ALLOW = {
    // more cells / bigger steps need more room than a 320 x 120 slot: the content is meant to grow with the prop
    'nexa-ui-pin-input:length': 'one cell per digit', 'nexa-ui-rating:count': 'one star per point',
    'nexa-ui-skeleton:lines': 'one placeholder line per line', 'nexa-ui-accordion:size': 'a larger size is a taller row',
    'nexa-ui-steps:orientation': 'vertical stacks the steps', 'nexa-ui-pagination:page': 'more page buttons show for a later page',
    'nexa-ui-pagination:pageSize': 'a small page size means more pages', 'nexa-ui-pagination:showFirstLast': 'two more buttons',
    'nexa-ui-progress:shape': 'a circle is square, taller than a bar',
    // loaded = true hands the place to the real content (the slot), so the skeleton itself draws nothing
    'nexa-ui-skeleton:loaded': 'the skeleton steps aside',
    // a turning spinner changes its own scrollable overflow by a pixel or two as it rotates
    'nexa-ui-spinner:*': 'rotation'
};

withHarness({
    mounts: { '/nexa-component-ui-library/vendor': path.join(__dirname, '..', 'dist') },
    modules: ['/nexa-component-ui-library/vendor/ui-library.js']
}, async ({ js, send, logs }) => {
    const settle = () => js('NexaTest.settle()');
    const ids = (await js(`NEXA.getComponents().map(function (c) { return c.id; }).filter(function (k) { return k.indexOf("nexa-ui-") === 0; })`)).filter((id) => !only || only.test(id));
    if (!ids.length) throw new Error('no component matched');

    const findings = [], dead = [];
    const add = (kind, id, what) => findings.push({ kind, id, what });
    let cases = 0;

    // ---- PROPS matrix ---------------------------------------------------------------------------------------------------------------------------------------
    for (const id of ids) {
        const mark = logs.length;
        const out = await js(`(async function () {
            var id = ${JSON.stringify(id)}, def = NEXA.getComponent(id).nexa, props = def.props, res = { cases: 0, bad: [], dead: [], baseline: null };
            function measure(name) {
                var w = NexaTest.wc(name), r = w.renderRoot, rects = [];
                var st = ["color", "backgroundColor", "borderRadius", "borderColor", "fontSize", "fontWeight", "fontFamily", "opacity", "boxShadow", "borderBottomColor"];
                r.querySelectorAll("*").forEach(function (e) { var b = e.getBoundingClientRect(), c = getComputedStyle(e); rects.push(Math.round(b.width) + "x" + Math.round(b.height) + st.map(function (k) { return c[k]; }).join("/")); });
                rects.push(w.outerHTML.slice(0, w.outerHTML.indexOf(">")));
                return { sig: r.innerHTML.replace(/<!--[^]*?-->/g, "") + "|" + rects.join(","), empty: r.innerHTML.replace(/<!--[^]*?-->/g, "").trim() === "",
                    over: Math.max(w.scrollHeight - w.clientHeight, 0) + Math.max(w.scrollWidth - w.clientWidth, 0) };
            }
            async function fresh(patch) {
                var name = "m" + (res.cases++);
                try { NexaTest.mount(name, id, patch || {}, { width: 320, height: 120 }); await NexaTest.settle(); var m = measure(name); NexaTest.item(name).el.remove(); return m; }
                catch (e) { return { threw: String(e && e.message || e) }; }
            }
            var base = await fresh({});
            if (base.threw) { res.bad.push("default props: threw " + base.threw); return res; }
            if (base.empty) res.bad.push("default props: draws nothing");
            res.baseline = base.over;
            var keys = Object.keys(props);
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i], p = props[k], vals = [];
                if (p.type === "boolean") vals = [true, false];
                else if (p.type === "enum" && Array.isArray(p.options)) vals = p.options.map(function (o) { return o && typeof o === "object" ? o.value : o; });
                else if (p.type === "number") { [p.min, p.max, typeof p.default === "number" ? p.default * 2 + 1 : undefined].forEach(function (v) { if (typeof v === "number" && isFinite(v) && vals.indexOf(v) < 0) vals.push(v); }); }
                else if (p.type === "string") vals = ["", "Sample text", new Array(120).join("Wide ")];
                else continue;
                vals = vals.filter(function (v) { return v !== p.default; });
                var changed = false;
                for (var j = 0; j < vals.length; j++) {
                    var patch = {}; patch[k] = vals[j];
                    var m = await fresh(patch), label = k + " = " + JSON.stringify(vals[j]).slice(0, 40);
                    if (m.threw) { res.bad.push(label + ": threw " + m.threw); continue; }
                    if (m.empty) res.bad.push(label + ": draws nothing");
                    if (m.over > base.over + ${SLACK}) res.bad.push(label + ": the host overflows by " + (m.over - base.over) + " px more than the default");
                    if (m.sig !== base.sig) changed = true;
                }
                if (vals.length && !changed) res.dead.push(k);
            }
            return res;
        })()`);
        cases += out.cases;
        for (const b of out.bad) if (!ALLOW[id + ':' + b.split(' ')[0]]) add('props', id, b);
        if (out.dead.length) dead.push({ id, props: out.dead });
        for (const l of logs.slice(mark)) if (/^EXCEPTION|^console\.error/.test(l)) add('errors', id, l.slice(0, 200));
        logs.length = mark;
    }

    // ---- FIT matrix (a component fits the size it is made for) -----------------------------------------------------------------------------------------------------
    // Every definition says its default size (`size: { w, h }`, what a drop on the canvas gives). At that size, with the default props, nothing may stick out of the host (a label or a helper text adds a line, so the user makes the field taller: not checked): the pagination bar that wrapped its item range under a 48 px bar (so it hung out of its frame) is the case this was made for.
    for (const id of ids) {
        const out = await js(`(async function () {
            var d = NEXA.getComponent(${JSON.stringify(id)}), sz = d.nexa.size || { w: 200, h: 60 }, res = [];
            var variants = [["default", {}]];
            for (var i = 0; i < variants.length; i++) {
                NexaTest.mount("fit", ${JSON.stringify(id)}, variants[i][1], { width: sz.w, height: sz.h }); await NexaTest.settle();
                var w = NexaTest.wc("fit"), oh = w.scrollHeight - w.clientHeight, ow = w.scrollWidth - w.clientWidth;
                if (oh > ${SLACK} || ow > ${SLACK}) res.push(variants[i][0] + ": at its default size " + sz.w + "x" + sz.h + " the content is " + w.scrollWidth + "x" + w.scrollHeight);
                NexaTest.item("fit").el.remove();
            }
            return res;
        })()`);
        for (const o of out) if (!ALLOW[id + ':fit']) add('fit', id, o);
    }

    // ---- STATE matrix ---------------------------------------------------------------------------------------------------------------------------------------
    const measure = (name) => js(`(function () { var w = NexaTest.wc(${JSON.stringify(name)}), b = w.getBoundingClientRect(), d = document.documentElement;
        return { w: Math.round(b.width), h: Math.round(b.height), sh: w.scrollHeight, sw: w.scrollWidth, page: d.scrollHeight + "x" + d.scrollWidth }; })()`);
    const centre = (name) => js(`(function () { var w = NexaTest.wc(${JSON.stringify(name)}); w.scrollIntoView({ block: "start" }); var b = w.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + Math.min(b.height / 2, 20) }; })()`);
    const mouse = async (type, x, y, extra) => send('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }, extra || {}));
    const keyTap = async (k, code, vk) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk }); };
    const steps = {
        hover: async (c) => { await mouse('mouseMoved', c.x, c.y); },
        click: async (c) => { await mouse('mouseMoved', c.x, c.y); await mouse('mousePressed', c.x, c.y); await mouse('mouseReleased', c.x, c.y); },
        tab: async () => { await keyTap('Tab', 'Tab', 9); },
        'click + Escape': async (c, name) => {
            await steps.click(c); await settle();
            const open = () => js(`(function () { var r = NexaTest.wc(${JSON.stringify(name)}).renderRoot; return !!r.querySelector('[popover]:popover-open, [aria-expanded="true"][aria-haspopup]'); })()`);
            const wasOpen = await open();
            await keyTap('Escape', 'Escape', 27); await settle(); await js('new Promise(function (r) { setTimeout(r, 200); })');
            if (wasOpen && await open()) return 'Escape does not close what the click opened';
        }
    };
    // three host sizes: a small field (the Tile layout and Figma frames shrink components), the usual slot, a big one. The small and the big one get the clicks and the Tab only.
    const SIZES = [{ w: 120, h: 40, steps: ['click', 'tab'] }, { w: 320, h: 120, steps: Object.keys(steps) }, { w: 640, h: 400, steps: ['click', 'tab'] }];
    // what the keyboard sees: Tab must land inside a component that has something to focus, and the focused thing must LOOK focused (its own style or a parent's changes)
    const focusProbe = (name) => js(`(async function () {
        var w = NexaTest.wc(${JSON.stringify(name)}), r = w.renderRoot, a = document.activeElement;
        while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
        var focusable = r.querySelector('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]');
        if (!focusable) return { focusable: false };
        if (!a || !r.contains(a)) return { focusable: true, reached: false };
        function sig(el) { var out = []; for (var i = 0; el && i < 4 && el !== r; i++, el = el.parentNode) { var c = getComputedStyle(el); out.push([c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor, c.color].join("/")); } return out.join("|"); }
        var kill = document.createElement("style"); kill.textContent = "*{transition:none!important;animation:none!important}"; r.appendChild(kill);
        var on = sig(a); a.blur(); await NexaTest.settle(); var off = sig(a); a.focus(); await NexaTest.settle(); kill.remove();
        return { focusable: true, reached: true, ring: on !== off, tag: a.tagName.toLowerCase() + (a.className ? "." + String(a.className).split(" ")[0] : "") };
    })()`);
    for (const id of ids) {
        for (const size of SIZES) {
            for (const step of size.steps) {
                const name = 's-' + id.replace('nexa-ui-', '') + '-' + size.w + '-' + step.replace(/\W/g, '');
                const mark = logs.length, at = `${step} @${size.w}x${size.h}`;
                await js(`NexaTest.mount(${JSON.stringify(name)}, ${JSON.stringify(id)}, {}, { width: ${size.w}, height: ${size.h} })`); await settle();
                if (await js(`NexaTest.wc(${JSON.stringify(name)}).renderRoot.innerHTML.replace(/<!--[^]*?-->/g, "").trim() === ""`)) add('state', id, `draws nothing at ${size.w}x${size.h}`);
                const before = await measure(name), c = await centre(name);
                const note = await steps[step](c, name); await settle(); await js('new Promise(function (r) { setTimeout(r, 200); })');
                const after = await measure(name);
                cases++;
                if (note && !ALLOW[id + ':keys']) add('keyboard', id, `${at}: ${note}`);
                for (const k of Object.keys(before)) if (k !== 'sw' && before[k] !== after[k] && !ALLOW[id + ':*']) add('state', id, `${at}: ${k} ${before[k]} -> ${after[k]}`);
                if (after.sw > before.sw + SLACK && !ALLOW[id + ':*']) add('state', id, `${at}: scrollWidth ${before.sw} -> ${after.sw}`);
                if (step === 'tab' && size.w === 320 && !ALLOW[id + ':keys']) {
                    const f = await focusProbe(name);
                    if (f.focusable && !f.reached) add('keyboard', id, 'Tab does not reach the control inside it');
                    else if (f.focusable && !f.ring) add('keyboard', id, `Tab reaches ${f.tag} but nothing shows it is focused`);
                }
                for (const l of logs.slice(mark)) if (/^EXCEPTION|^console\.error/.test(l)) add('errors', id, `${at}: ${l.slice(0, 200)}`);
                logs.length = mark;
                await js(`NexaTest.item(${JSON.stringify(name)}).el.remove(); document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
                await mouse('mouseMoved', 1, 1);
            }
        }
    }

    // ---- THEME matrix ---------------------------------------------------------------------------------------------------------------------------------------
    // every piece of visible text, in light and in dark: its colour against what is really behind it must reach a contrast of 3 (large-text level; the strict 4.5 is for a design review)
    const MIN_CONTRAST = 3;
    for (const id of ids) {
        const mark = logs.length;
        for (const mode of ['light', 'dark']) {
            await js(`NexaTest.setMode(${JSON.stringify(mode)})`);
            await js(`NexaTest.mount("t", ${JSON.stringify(id)}, { label: "Label", helperText: "Helper text" }, { width: 320, height: 200 })`); await settle();
            const bad = await js(`(function () {
                var w = NexaTest.wc("t"), root = w.renderRoot, out = [];
                function parse(c) { var m = /rgba?\\(([^)]+)\\)/.exec(c); if (!m) return null; var p = m[1].split(/[ ,\\/]+/).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
                function over(top, under) { var a = top.a + under.a * (1 - top.a); return a === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: (top.r * top.a + under.r * under.a * (1 - top.a)) / a, g: (top.g * top.a + under.g * under.a * (1 - top.a)) / a, b: (top.b * top.a + under.b * under.a * (1 - top.a)) / a, a: a }; }
                function lum(c) { function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
                function backdrop(el) { var layers = []; for (var n = el; n; n = n.parentElement || (n.getRootNode() && n.getRootNode().host)) { var c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; } } var probe = document.createElement("div"); probe.style.backgroundColor = "var(--bg)"; root.appendChild(probe); var base = parse(getComputedStyle(probe).backgroundColor); probe.remove(); if (!base || base.a === 0) base = { r: 255, g: 255, b: 255, a: 1 }; var res = base; for (var i = layers.length - 1; i >= 0; i--) res = over(layers[i], res); return res; }
                root.querySelectorAll("*").forEach(function (el) {
                    var own = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
                    if (!own.length) return;
                    var b = el.getBoundingClientRect(), cs = getComputedStyle(el);
                    if (b.width < 2 || b.height < 2 || cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.1) return;
                    if (el.closest("[disabled], .disabled, [data-disabled], [aria-disabled='true']") || /placeholder/.test(el.className)) return;
                    var fg = parse(cs.color), bg = backdrop(el); if (!fg) return;
                    fg = over(fg, bg); var l1 = lum(fg), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                    if (ratio < ${MIN_CONTRAST}) out.push(el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : "") + ' "' + own[0].textContent.trim().slice(0, 20) + '" ' + ratio.toFixed(1) + ":1");
                });
                return out;
            })()`);
            for (const b of bad.slice(0, 4)) if (!ALLOW[id + ':theme']) add('theme', id, `${mode}: ${b}`);
            await js('NexaTest.item("t").el.remove()');
        }
        await js('NexaTest.setMode("light")');
        for (const l of logs.slice(mark)) if (/^EXCEPTION|^console\.error/.test(l)) add('errors', id, `theme: ${l.slice(0, 200)}`);
        logs.length = mark;
    }

    // ---- report ---------------------------------------------------------------------------------------------------------------------------------------------
    const byComp = {};
    for (const f of findings) (byComp[f.id] = byComp[f.id] || []).push(f);
    console.log(`${ids.length} components, ${cases} generated cases, ${findings.length} findings in ${Object.keys(byComp).length} components, ${dead.reduce((n, d) => n + d.props.length, 0)} dead-looking props`);
    for (const id of Object.keys(byComp)) {
        const list = byComp[id];
        console.log(`\n✘ ${id} (${list.length})`);
        for (const f of list.slice(0, full ? 1e9 : 6)) console.log(`    [${f.kind}] ${f.what}`);
        if (!full && list.length > 6) console.log(`    … ${list.length - 6} more (--report)`);
    }
    if (full) for (const d of dead) console.log(`\n· dead? ${d.id}: ${d.props.join(', ')}`);
    if (findings.length) { console.log('\nFAILED'); process.exitCode = 1; } else console.log('\nALL OK');
}).catch((e) => { console.error(e); process.exit(1); });
