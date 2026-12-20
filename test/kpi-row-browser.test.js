'use strict';

// KPI / Stat as a ROW (the name and the value side by side), in a real browser (headless Chrome, the SDK testkit).
// What it guarantees, for every row style (A–R of the mockup, without the matrix):
//   - an old KPI is untouched: "Name and value" defaults to the column tile, and nothing of the row is drawn;
//   - nothing in a row overlaps, and nothing leaves its tile: the name, the sparkline, the dots, the extras, the value;
//   - a value is NEVER cut: it is the whole number, the same number written short (1.2B), or "###" when not even that fits;
//     a cut number ("1,234,5…") would read as another number;
//   - when the row narrows, things give way in a fixed order (the font, the age, the label, the delta, the arrow, the short
//     number, the target, the name), and once given up a thing does not come back at a narrower width;
//   - the mistakes a person can make: no data, NaN, stale, a value text (0=Off), a huge fixed font, a tiny tile, a long unit,
//     a ring / fill with no scale, a target of 0, an empty name, the value hidden.
//   node test/kpi-row-browser.test.js        (skipped when Chrome is not installed)

const assert = require('assert');
const path = require('path');
const { withHarness } = require('@kufayeka/node-red-nexa-dashboard/sdk/testkit');

let passed = 0;
async function ok(label, fn) { await fn(); passed++; console.log('✔ ' + label); }

const KT = { list: 'tiles', id: 'k1' };
const MOD = '/nexa-component-ui-library/vendor/chart/kpi-row.js';

// numbers a plant shows, and the long ones that break a layout
const LONG = [123456789012.345, -98765432109.87, 1e15, 0.000012345, -0.5, 0, 7, 1480];

withHarness({
    mounts: { '/nexa-component-ui-library/vendor': path.join(__dirname, '..', 'dist') },
    modules: ['/nexa-component-ui-library/vendor/ui-library.js']
}, async ({ js }) => {
    const settle = () => js('NexaTest.settle()');
    // a component's slot resized as a page would (its ResizeObserver redraws it), then two frames
    await js(`NexaTest.resize = function (name, width, height) { var el = NexaTest.items[name].el; el.style.width = width + "px"; el.style.height = height + "px";
        return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { r(1); }); }); }); }; 1`);
    const w = (name) => `NexaTest.wc(${JSON.stringify(name)})`;
    const mount = async (name, props, size) => { await js(`NexaTest.mount(${JSON.stringify(name)}, "nexa-ui-kpi", ${JSON.stringify(props)}, ${JSON.stringify(size)})`); await settle(); };
    const setProps = async (name, props) => { await js(`NexaTest.setProps(${JSON.stringify(name)}, ${JSON.stringify(props)})`); await settle(); };
    // a value as live data (not the editor's sample), on one tile
    const value = async (name, v, id) => { await js(`(function () { var x = ${w(name)}; x.isEditor = false; x.setValue(${JSON.stringify(v)}, { list: "tiles", id: ${JSON.stringify(id || 'k1')} }); return 1; })()`); await settle(); };
    const history = async (name, pts, id) => { await js(`(function () { var x = ${w(name)}; x.isEditor = false; x.setHistory(${JSON.stringify(pts)}, { list: "tiles", id: ${JSON.stringify(id || 'k1')} }); return 1; })()`); await settle(); };
    // draws now and gives back each tile's row plan
    const plans = (name) => js(`(function () { var x = ${w(name)}; x.draw(); return JSON.parse(JSON.stringify(x._rowPlans || {})); })()`);
    const firstPlan = async (name) => { const p = await plans(name); return p[Object.keys(p)[0]]; };
    const ink = (name) => js(`(function () { var c = NexaTest.wc(${JSON.stringify(name)}).renderRoot.querySelector("canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, n = 0; for (var i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })()`);
    const now = Date.now();
    const series = (n, f) => Array.from({ length: n }, (_, i) => ({ x: now - (n - i) * 60000, y: f(i) }));

    /** The parts side by side in a row never overlap, never leave the tile, and the value is never a cut number. */
    function checkRow(plan, what, expect) {
        assert.ok(plan, what + ': a row plan');
        const b = plan.box, P = plan.parts, side = [];
        if (P.ring) side.push(['ring', P.ring]);
        if (P.dot) side.push(['dot', P.dot]);
        if (P.name) side.push(['name', P.name]);
        if (P.spark && P.spark.y > b.y + 1 && P.spark.w < b.w - 1 && !P.name) side.push(['spark', P.spark]);
        if (P.spark && P.name && P.spark.x >= P.name.x + P.name.w - 0.5) side.push(['spark', P.spark]);   // between, not under the name
        if (P.dots) side.push(['dots', P.dots]);
        (P.extras || []).forEach((e) => side.push([e.key, e]));
        if (P.value) side.push(['value', P.value]);
        for (const [k, q] of side) {
            assert.ok(q.w >= 0, what + ': ' + k + ' has a width');
            assert.ok(q.x >= b.x - 0.5 && q.x + q.w <= b.x + b.w + 0.5, what + ': ' + k + ' inside the tile ' + JSON.stringify({ k, q, b }));
        }
        for (let i = 0; i < side.length; i++) for (let j = i + 1; j < side.length; j++) {
            const [ka, a] = side[i], [kb, c] = side[j];
            const overlap = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
            assert.ok(overlap <= 0.5, what + ': ' + ka + ' and ' + kb + ' overlap by ' + overlap.toFixed(1) + ' px ' + JSON.stringify({ [ka]: a, [kb]: c }));
        }
        if (P.value) {
            assert.ok(!/…/.test(P.value.text), what + ': the value is never cut: ' + P.value.text);
            assert.ok(P.value.size >= 10 || P.value.text === '###', what + ': the value at 10 px or more: ' + P.value.size);
            if (expect) assert.ok(expect.indexOf(P.value.text) !== -1, what + ': the value is ' + JSON.stringify(expect) + ', not ' + P.value.text);
        }
    }

    // the texts a value may show: whole, short, or ###
    const allowed = (v, opts) => js(`(function () { var x = ${w('fmt')}; var s = { notation: "standard", decimals: ${JSON.stringify((opts && opts.decimals) || 'auto')}, separators: "locale", thousands: true }; return [x._valueText(${v}, s), x._valueText(${v}, Object.assign({}, s, { notation: "compact" })), "###"]; })()`);
    await mount('fmt', { tiles: [{ id: 'k1', name: 'x' }] }, { width: 200, height: 40 });

    // ---- an old KPI ---------------------------------------------------------------------------------------------------------
    await ok('an old KPI is untouched: Name and value = "Name above the value" by default, no row is planned, the row fields are hidden', async () => {
        await mount('old', { tiles: [{ id: 'k1', name: 'Load', unit: 'kW' }] }, { width: 400, height: 140 });
        await value('old', 42);
        const r = await js(`(function () { var d = NEXA.getComponent("nexa-ui-kpi").nexa.props, x = ${w('old')}; x.draw();
            return { def: d.tileLayout.default, rows: Object.keys(x._rowPlans).length, hidden: ["rowSpark", "statusMark", "deltaStyle", "smallPrint", "showTarget", "scaleMark", "trendArrow", "showAge", "leaderDots"].filter(function (k) { return d[k].visibleWhen({}) !== false; }),
                shownInRow: ["rowSpark", "statusMark", "leaderDots"].filter(function (k) { return d[k].visibleWhen({ tileLayout: "row" }) !== true; }) }; })()`);
        assert.deepStrictEqual(r, { def: 'column', rows: 0, hidden: [], shownInRow: [] });
        // the defaults of every new field: nothing extra drawn until the person picks it
        const defs = await js(`(function () { var d = NEXA.getComponent("nexa-ui-kpi").nexa.props; return ["rowSpark", "leaderDots", "statusMark", "deltaStyle", "smallPrint", "showTarget", "scaleMark", "trendArrow", "showAge"].map(function (k) { return d[k].default; }); })()`);
        assert.deepStrictEqual(defs, ['between', false, 'none', 'text', 'subtitle', false, 'none', false, false]);
    });

    // ---- the plan on its own ------------------------------------------------------------------------------------------------
    await ok('planRow: room for everything at full size; narrowed step by step it gives way in its order and never brings a thing back', async () => {
        const r = await js(`import(${JSON.stringify(MOD)}).then(function (M) {
            var c = document.createElement("canvas").getContext("2d");
            var measure = function (s, px, wt) { c.font = (wt || "500") + " " + px + "px sans-serif"; return c.measureText(s).width; };
            var base = { measure: measure, start: 0, name: "Feed pump discharge pressure", nameSize: 12, weight: "600", maxSize: 28, target: "1,000",
                value: { pre: "Rp", text: "123,456,789,012.35", unit: "kWh", compact: "123B" },
                extras: [{ key: "age", w: 40 }, { key: "label", w: 50 }, { key: "delta", w: 45 }, { key: "trend", w: 10 }], sparkBetween: true };
            var out = [];
            for (var width = 900; width >= 0; width -= 5) { var p = M.planRow(Object.assign({}, base, { width: width })); out.push({ width: width, p: p }); }
            return { out: out, MIN: M.MIN_VALUE, GAP: M.GAP };
        })`);
        const first = r.out[0].p;
        assert.deepStrictEqual([first.text, first.size, first.targetShown, first.extras], ['123,456,789,012.35', 28, true, ['age', 'label', 'delta', 'trend']], 'wide: all of it');
        assert.ok(first.nameW > 100 && first.sparkW > 0, 'wide: the whole name and a sparkline');
        // the stages in the order they come, as the row narrows
        const stage = (p) => p.text === '###' ? 7 : !p.nameW && p.text !== '' && p.text === '123B' && !p.targetShown ? 6 : !p.targetShown ? 5 : p.text === '123B' ? 4 : 4 - p.extras.length / 4;
        let prev = -1, prevExtras = 4;
        for (const { width, p } of r.out) {
            const used = p.valueW + p.extras.length * 0 + (p.nameW ? p.nameW + r.GAP : 0);
            assert.ok(used <= width + 0.5 || p.text === '###', 'width ' + width + ': the plan fits: ' + JSON.stringify(p));
            assert.ok(p.size >= r.MIN || p.text === '###', 'width ' + width + ': the size ' + p.size);
            assert.ok(p.extras.length <= prevExtras, 'width ' + width + ': an extra came back');
            assert.ok(stage(p) >= prev - 1e-9, 'width ' + width + ': the order went back: ' + JSON.stringify(p));
            // the extras go from the front: what is left is always the end of the list
            assert.deepStrictEqual(p.extras, ['age', 'label', 'delta', 'trend'].slice(4 - p.extras.length), 'width ' + width);
            prev = stage(p); prevExtras = p.extras.length;
        }
        assert.ok(r.out.some((o) => o.p.text === '123B'), 'some width writes it short');
        assert.strictEqual(r.out[r.out.length - 1].p.text, '###', 'no width at all: ###');
    });

    await ok('planRow: no value (hidden) gives the name the whole row; no name gives the value all of it; a fixed size too big for the row shrinks', async () => {
        const r = await js(`import(${JSON.stringify(MOD)}).then(function (M) {
            var c = document.createElement("canvas").getContext("2d");
            var measure = function (s, px, wt) { c.font = (wt || "500") + " " + px + "px sans-serif"; return c.measureText(s).width; };
            return {
                noValue: M.planRow({ measure: measure, width: 300, start: 0, name: "Speed", value: null, maxSize: 20 }),
                noName: M.planRow({ measure: measure, width: 300, start: 0, name: "", value: { text: "1,480" }, maxSize: 20 }),
                huge: M.planRow({ measure: measure, width: 120, start: 0, name: "Speed", value: { text: "1,480", unit: "rpm" }, maxSize: 200 }),
                zero: M.planRow({ measure: measure, width: 0, start: 0, name: "Speed", value: { text: "1" }, maxSize: 20 }),
                negative: M.planRow({ measure: measure, width: -20, start: 0, name: "", value: { text: "1" }, maxSize: 20 }),
                // Stale (sticky) stays while the delta goes and the number is written short; it goes only when nothing fits with it
                sticky: [400, 200, 150, 110, 60].map(function (width) { return M.planRow({ measure: measure, width: width, start: 0, name: "Level", maxSize: 24,
                    value: { text: "123,456,789", unit: "%", compact: "123M" }, extras: [{ key: "delta", w: 40 }, { key: "age", w: 70, sticky: true }] }); })
            };
        })`);
        assert.strictEqual(r.noValue.valueW, 0); assert.ok(r.noValue.nameW > 20, 'the name drawn: ' + JSON.stringify(r.noValue));
        assert.strictEqual(r.noName.nameW, 0); assert.strictEqual(r.noName.size, 20);
        assert.ok(r.huge.size < 200 && r.huge.size >= 10 && r.huge.text === '1,480', 'a fixed 200 px shrinks to fit: ' + JSON.stringify(r.huge));
        assert.strictEqual(r.zero.text, '###'); assert.strictEqual(r.negative.text, '###');
        assert.ok(r.negative.valueW >= 0, 'never a negative width');
        const sk = r.sticky.map((p) => p.extras.join(',') + ' ' + p.text);
        assert.strictEqual(sk[0], 'delta,age 123,456,789', 'wide: both');
        assert.ok(sk.some((s) => s === 'age 123M'), 'the delta gone and the number short, Stale kept: ' + sk.join(' | '));
        assert.ok(r.sticky.every((p, i) => i === 0 || p.extras.indexOf('age') !== -1 || r.sticky.slice(i).every((q) => q.extras.indexOf('age') === -1)), 'Stale goes once, at the end: ' + sk.join(' | '));
    });

    // ---- every row style drawn ------------------------------------------------------------------------------------------------
    const STYLES = {
        'A name left, value right': {},
        'B sparkline between': { rowSpark: 'between' },
        'C name + subtitle, value + delta': { _tile: { subtitle: 'Line 2 · this shift', deltaFrom: 'previous' } },
        'D sparkline faint behind': { rowSpark: 'behind' },
        'E list, dividers, a dot': { tileBorder: false, statusMark: 'dot', columns: 1 },
        'F value first': { tileLayout: 'valueFirst', _tile: { subtitle: 'Line 2' } },
        'G leader dots': { leaderDots: true, spark: 'off' },
        'H stripe + label chip': { statusMark: 'stripe', _also: { statusMark: 'label' } },
        'I progress to the target': { _tile: { target: 2000 } },
        'J the row filled as a bar': { scaleMark: 'fill', _tile: { sparkMin: 0, sparkMax: 2000 } },
        'K chips in one line': { columns: 6, _size: { width: 900, height: 34 } },
        'L delta as a chip': { deltaStyle: 'chip', _tile: { deltaFrom: 'previous' } },
        'M actual / target': { showTarget: true, _tile: { target: 2000 } },
        'N min · avg · max': { smallPrint: 'stats' },
        'P hero: big value, sparkline under the name': { rowSpark: 'underName', _size: { width: 520, height: 110 } },
        'Q a ring at the start': { scaleMark: 'ring', _tile: { target: 2000 } },
        'R trend arrow + age': { trendArrow: true, showAge: true }
    };
    let n = 0;
    for (const [label, style] of Object.entries(STYLES)) {
        await ok('style ' + label + ': drawn, nothing overlaps or leaves its tile, at a wide and a narrow width', async () => {
            const name = 'st' + (n++);
            const props = Object.assign({ tileLayout: 'row' }, style); delete props._tile; delete props._size; delete props._also;
            const tiles = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'].slice(0, style.columns === 6 ? 6 : 3).map((id, i) => Object.assign({ id, name: ['Pump speed', 'Discharge pressure', 'Motor current', 'Flow', 'Level', 'Temp'][i], unit: ['rpm', 'bar', 'A', 'm³/h', '%', '°C'][i] }, style._tile || {}));
            const size = style._size || { width: 520, height: 150 };
            await mount(name, Object.assign(props, { tiles, columns: props.columns || 1 }), size);
            for (const t of tiles) await history(name, series(30, (i) => 1400 + i * 3 + (i % 4) * 7), t.id);
            for (const width of [size.width, 300, 170]) {
                await js(`NexaTest.resize ? NexaTest.resize(${JSON.stringify(name)}, ${width}, ${size.height}) : 0`);
                await settle();
                const all = await plans(name);
                assert.strictEqual(Object.keys(all).length, tiles.length, label + ': every tile planned as a row');
                for (const k of Object.keys(all)) checkRow(all[k], label + ' @' + width + ' ' + k, null);
            }
            assert.ok(await ink(name) > 300, label + ': something is drawn');
            if (style._also) { await setProps(name, style._also); for (const k of Object.keys(await plans(name))) checkRow((await plans(name))[k], label + ' (also)', null); }
        });
    }

    await ok('the style parts are really there: the dot, the stripe, the label chip, the ring, the fill, the leader dots, the arrow, the age, the target, the stats, the divider', async () => {
        await mount('parts', { tileLayout: 'row', columns: 1, spark: 'off', tiles: [{ id: 'k1', name: 'Pump', unit: 'rpm', target: 2000, sparkMin: 0, sparkMax: 2000, deltaFrom: 'previous' }] }, { width: 600, height: 60 });
        await history('parts', series(10, (i) => 1000 + i * 10));
        const has = async (props, want) => { await setProps('parts', props); const p = await firstPlan('parts'); checkRow(p, JSON.stringify(props)); return want(p); };
        assert.ok(await has({ statusMark: 'dot' }, (p) => !!p.parts.dot), 'dot');
        assert.ok(await has({ statusMark: 'stripe' }, (p) => !!p.parts.stripe), 'stripe');
        assert.ok(await has({ statusMark: 'label' }, (p) => p.parts.extras.some((e) => e.key === 'label')), 'label chip');
        assert.ok(await has({ statusMark: 'none', scaleMark: 'ring' }, (p) => !!p.parts.ring), 'ring');
        assert.ok(await has({ scaleMark: 'fill' }, (p) => p.parts.fill && Math.abs(p.parts.fill.w - 600 * 1090 / 2000) < 1), 'fill: 1090 of 0 – 2000 of the row');
        assert.ok(await has({ scaleMark: 'none', leaderDots: true }, (p) => !!p.parts.dots), 'leader dots');
        assert.ok(await has({ trendArrow: true, showAge: true }, (p) => ['trend', 'age', 'delta'].every((k) => p.parts.extras.some((e) => e.key === k))), 'arrow, age, delta');
        assert.ok(await has({ showTarget: true }, (p) => p.row.targetShown), 'the target after the value');
        assert.ok(await has({ showProgress: true }, (p) => !!p.parts.progress), 'progress to the target');
        await setProps('parts', { smallPrint: 'stats' }); await js(`NexaTest.resize ? NexaTest.resize("parts", 600, 80) : 0`); await settle();
        const s = await firstPlan('parts');
        assert.ok(s.parts.small && /^min 1,000 · avg 1,045 · max 1,090/.test(s.parts.small.text), 'min · avg · max: ' + JSON.stringify(s.parts.small));
    });

    // ---- long digits ----------------------------------------------------------------------------------------------------------
    await ok('long digits: every long number × every width × a prefix / long unit / target: whole, short or ###, never cut, never over the name', async () => {
        await mount('long', { tileLayout: 'row', columns: 1, spark: 'off', showTarget: true, trendArrow: true, deltaStyle: 'chip',
            tiles: [{ id: 'k1', name: 'Energy delivered to the grid this month', prefix: 'Rp', unit: 'kWh per shift', target: 99999999999, deltaFrom: 'previous' }] }, { width: 520, height: 48 });
        for (const v of LONG) {
            await value('long', v - 1); await value('long', v);
            const can = await allowed(v);
            for (const width of [900, 520, 360, 260, 180, 120, 80, 48, 24]) {
                await js(`NexaTest.resize ? NexaTest.resize("long", ${width}, 48) : 0`); await settle();
                const p = await firstPlan('long');
                checkRow(p, v + ' @' + width, can);
                // "/ target" is written at half size: never shown under 7 px (unreadable), given up instead
                if (p.row.targetShown) assert.ok(p.row.size * 0.5 >= 7, v + ' @' + width + ': the target readable: ' + JSON.stringify(p.row));
                // the name keeps its place beside a value that fits (it was lost once: the room kept for it was never given back)
                if (width >= 180) assert.ok(p.parts.name && p.parts.name.w >= 20, v + ' @' + width + ': the name is drawn: ' + JSON.stringify(p.row));
            }
        }
        // wide enough: the whole number
        await js(`NexaTest.resize ? NexaTest.resize("long", 1400, 48) : 0`); await value('long', 123456789012.345);
        const p = await firstPlan('long');
        assert.strictEqual(p.parts.value.text, (await allowed(123456789012.345))[0], 'wide: the whole number');
    });

    await ok('long digits in a value-first row and with the value at a fixed 96 px: the same guarantees', async () => {
        await mount('long2', { tileLayout: 'valueFirst', valueSize: 96, columns: 1, statusMark: 'label', showAge: true,
            tiles: [{ id: 'k1', name: 'Cumulative production counter', unit: 'pcs', subtitle: 'since the last reset' }] }, { width: 520, height: 120 });
        await history('long2', series(20, (i) => 1e12 + i));
        for (const width of [900, 520, 300, 200, 120, 60]) {
            await js(`NexaTest.resize ? NexaTest.resize("long2", ${width}, 120) : 0`); await settle();
            const p = await firstPlan('long2');
            checkRow(p, 'value first @' + width, await allowed(1e12 + 19));
            assert.ok(p.parts.value.size <= 96, 'never above the size set');
        }
    });

    // ---- the mistakes -----------------------------------------------------------------------------------------------------------
    await ok('mistakes: no data / NaN shows —; a value text (0=Off) gets no prefix, unit or target; a tiny tile; a big name font in a short row; an empty name', async () => {
        await mount('bad', { tileLayout: 'row', columns: 1, showTarget: true, tiles: [{ id: 'k1', name: 'Pump', prefix: 'Rp', unit: 'rpm', target: 100, valueMap: '0=Off' }] }, { width: 400, height: 40 });
        await js(`(function () { var x = ${w('bad')}; x.isEditor = false; x._ctx = Object.assign({}, x._ctx, { mode: "runtime" }); x.clearAll(); return 1; })()`); await settle();
        let p = await firstPlan('bad');
        checkRow(p, 'no data', ['—']);
        await value('bad', 'not a number');
        checkRow(await firstPlan('bad'), 'NaN in', ['—']);
        await value('bad', 0);
        p = await firstPlan('bad');
        checkRow(p, 'a value text', ['Off']);
        assert.strictEqual(p.row.targetShown, false, 'a word has no target');
        await js(`NexaTest.resize ? NexaTest.resize("bad", 30, 20) : 0`); await value('bad', 123456);
        checkRow(await firstPlan('bad'), 'a 30 × 20 tile', await allowed(123456));
        await setProps('bad', { nameSize: 40 }); await js(`NexaTest.resize ? NexaTest.resize("bad", 400, 24) : 0`); await settle();
        checkRow(await firstPlan('bad'), 'name 40 px in a 24 px row', await allowed(123456));
        await setProps('bad', { nameSize: 12, tiles: [{ id: 'k1', name: '', unit: 'rpm' }] }); await value('bad', 5);
        p = await firstPlan('bad');
        assert.ok(!p.parts.name, 'an empty name: no name drawn'); checkRow(p, 'empty name', ['5']);
        await setProps('bad', { showValue: false, tiles: [{ id: 'k1', name: 'Only the name' }] });
        p = await firstPlan('bad');
        assert.ok(!p.parts.value && p.parts.name, 'the value hidden: the name only'); checkRow(p, 'value hidden');
    });

    await ok('mistakes: a ring / fill with no scale draws no fill and an empty ring; a scale the wrong way round; a target of 0; stale keeps its chip', async () => {
        await mount('bad2', { tileLayout: 'row', columns: 1, scaleMark: 'fill', tiles: [{ id: 'k1', name: 'Level', unit: '%' }] }, { width: 400, height: 48 });
        await value('bad2', 50);
        assert.ok(!(await firstPlan('bad2')).parts.fill, 'no scale: no fill (a guess would lie)');
        await setProps('bad2', { tiles: [{ id: 'k1', name: 'Level', sparkMin: 100, sparkMax: 0 }] });
        assert.ok(!(await firstPlan('bad2')).parts.fill, 'from 100 to 0: no fill');
        await setProps('bad2', { tiles: [{ id: 'k1', name: 'Level', target: 0, showProgress: true }] });
        const p0 = await firstPlan('bad2');
        assert.ok(!p0.parts.fill && !p0.parts.progress, 'a target of 0: no scale, no progress');
        await setProps('bad2', { scaleMark: 'ring', tiles: [{ id: 'k1', name: 'Level', sparkMin: 0, sparkMax: 100 }] });
        await value('bad2', 250);
        checkRow(await firstPlan('bad2'), 'over the scale');
        // stale: its chip stays to the end (it says the number is old), the value stays
        await setProps('bad2', { showAge: true, statusMark: 'label', tiles: [{ id: 'k1', name: 'Level with a long name', unit: '%', staleAfter: 1000 }] });
        await value('bad2', 123456789);
        await js(`(function () { var x = ${w('bad2')}, st = x._state(x.tileList()[0]); st.lastAt = Date.now() - 300000; x._checkStale(); return 1; })()`); await settle();
        for (const width of [400, 220]) {
            await js(`NexaTest.resize ? NexaTest.resize("bad2", ${width}, 48) : 0`); await settle();
            const p = await firstPlan('bad2');
            checkRow(p, 'stale @' + width, await allowed(123456789));
            assert.deepStrictEqual(p.parts.extras.map((e) => e.key), ['age'], 'stale @' + width + ': the Stale chip, no label');
        }
    });

    await ok('K: six chips in one line at 900 px, a value each, none over its neighbour', async () => {
        const tiles = ['A', 'B', 'C', 'D', 'E', 'F'].map((s, i) => ({ id: 'k' + i, name: 'Line ' + s, unit: 'pcs' }));
        await mount('chips', { tileLayout: 'row', columns: 6, gap: 6, spark: 'off', tiles }, { width: 900, height: 34 });
        for (const t of tiles) await value('chips', 123456 * (+t.id.slice(1) + 1), t.id);
        const all = await plans('chips');
        const rects = Object.values(all).map((p) => p.box);
        assert.strictEqual(new Set(rects.map((q) => q.y)).size, 1, 'one line');
        for (const k of Object.keys(all)) {
            checkRow(all[k], 'chip ' + k);
            assert.ok(all[k].parts.name && /^Line [A-F]$/.test(all[k].parts.name.text), 'chip ' + k + ': its whole name: ' + JSON.stringify(all[k].parts.name));
        }
    });

    // ---- KPI value kinds (duration, date, time, datetime, text) — KPI only, basis untouched ----------------
    await ok('value kinds: KPI-only fields (Gauge / Bar Gauge / Pie untouched), visibleWhen per kind, valueKind first in Numbers', async () => {
        const r = await js(`(function () {
            var kpiFields = NEXA.getComponent("nexa-ui-kpi").nexa.props.tiles.item.fields;
            var gaugeFields = NEXA.getComponent("nexa-ui-gauge").nexa.props.gauges.item.fields;
            var barFields = NEXA.getComponent("nexa-ui-bar-gauge").nexa.props.bars.item.fields;
            var pieFields = NEXA.getComponent("nexa-ui-pie").nexa.props.slices.item.fields;
            var keys = Object.keys(kpiFields);
            var numberKeys = keys.filter(function (k) { return kpiFields[k].section === "Numbers"; });
            return {
                gaugeHas: "valueKind" in gaugeFields,
                barHas: "valueKind" in barFields,
                pieHas: "valueKind" in pieFields,
                firstNumberField: numberKeys[0],
                numberShowsPrefix: kpiFields.prefix.visibleWhen({ valueKind: "number" }),
                durationHidesPrefix: !kpiFields.prefix.visibleWhen({ valueKind: "duration" }),
                durationShowsUnit: kpiFields.durationUnit.visibleWhen({ valueKind: "duration" }),
                durationShowsProgress: kpiFields.showProgress.visibleWhen({ valueKind: "duration" }),
                dateHidesProgress: !kpiFields.showProgress.visibleWhen({ valueKind: "date" }),
                dateHidesDeltaAs: !kpiFields.deltaAs.visibleWhen({ valueKind: "date", deltaFrom: "previous" }),
                textHidesSpark: !kpiFields.spark.visibleWhen({ valueKind: "text" }),
                textHidesReduce: !kpiFields.reduceBy.visibleWhen({ valueKind: "text" }),
                textHidesValueMap: !kpiFields.valueMap.visibleWhen({ valueKind: "text" })
            };
        })()`);
        assert.deepStrictEqual(r, {
            gaugeHas: false, barHas: false, pieHas: false,
            firstNumberField: 'valueKind',
            numberShowsPrefix: true, durationHidesPrefix: true, durationShowsUnit: true,
            durationShowsProgress: true, dateHidesProgress: true, dateHidesDeltaAs: true,
            textHidesSpark: true, textHidesReduce: true, textHidesValueMap: true
        });
    });

    await ok('value kinds: duration, date/time/datetime (ms, s, iso), valueMap wins, and text (setValue + setData) in column and row layouts', async () => {
        const ts = Date.UTC(2026, 9, 2, 14, 35, 7);
        const tiles = [
            { id: 'k1', name: 'Uptime', valueKind: 'duration', durationUnit: 's', durationStyle: 'hms', prefix: 'Rp', unit: 'x', valueMap: '0=Stopped', deltaFrom: 'previous', deltaAs: 'value', target: 7200 },
            { id: 'k2', name: 'Last batch', valueKind: 'datetime', momentSource: 'iso', momentStyle: 'long', momentZone: 'UTC', deltaFrom: 'previous' },
            { id: 'k3', name: 'Operator', valueKind: 'text', prefix: '$', unit: 'kg' }
        ];
        await mount('vk', { tileLayout: 'row', columns: 1, tiles }, { width: 480, height: 150 });
        await js(`(function () {
            var x = ${w('vk')};
            x.isEditor = false;
            x.setValue(3600, { list: "tiles", id: "k1" });
            x.setValue(3902, { list: "tiles", id: "k1" });
            x.setValue("2026-10-02T12:20:07Z", { list: "tiles", id: "k2" });
            x.setValue("2026-10-02T14:35:07Z", { list: "tiles", id: "k2" });
            x.setValue("BATCH-042", { list: "tiles", id: "k3" });
            return 1;
        })()`);
        await settle();
        const p = await plans('vk');
        assert.strictEqual(p.k1.parts.value.text, '1:05:02');
        assert.strictEqual(p.k2.parts.value.text, '2 Oct 2026 14:35');
        assert.strictEqual(p.k3.parts.value.text, 'BATCH-042');
        checkRow(p.k1, 'duration row', ['1:05:02']);
        checkRow(p.k2, 'datetime row', ['2 Oct 2026 14:35']);
        checkRow(p.k3, 'text row', ['BATCH-042']);
        // delta checks: duration delta as duration, moment delta as duration (never %)
        const deltas = await js(`(function () {
            var x = ${w('vk')}, list = x.tileList();
            return {
                dur: x._tileDelta(list[0], 3902, 3600).text,
                mom: x._tileDelta(list[1], ${ts}, ${ts - 8100000}).text,
                txt: x._tileDelta(list[2], NaN, NaN)
            };
        })()`);
        assert.strictEqual(deltas.dur, '▲ 0:05:02');
        assert.strictEqual(deltas.mom, '▲ 2h 15m');
        assert.strictEqual(deltas.txt, null);
        // valueMap (0=Stopped) wins over duration format
        await value('vk', 0, 'k1');
        assert.strictEqual((await plans('vk')).k1.parts.value.text, 'Stopped');
        // setData accepts text and ISO strings without skipping them
        const res = await js(`(function () {
            var x = ${w('vk')};
            return x.setData({ data: { u: 120, dt: "2026-10-03T08:15:00Z", op: "Alice" }, fields: { k1: "u", k2: "dt", k3: "op" } });
        })()`);
        await settle();
        assert.deepStrictEqual(res.skipped, []);
        assert.deepStrictEqual(res.set, ['Uptime', 'Last batch', 'Operator']);
        const p2 = await plans('vk');
        assert.strictEqual(p2.k1.parts.value.text, '0:02:00');
        assert.strictEqual(p2.k2.parts.value.text, '3 Oct 2026 08:15');
        assert.strictEqual(p2.k3.parts.value.text, 'Alice');
        // export xlsx: datetime is written as Excel serial date (s="1"), duration as number, text as string
        const xlsx = await js(`(function () {
            var x = ${w('vk')};
            x._download = function () {};
            x.exportData({ format: "xlsx" });
            return x._lastExport.blob.text();
        })()`);
        assert.ok(xlsx.indexOf('s="1"><v>') !== -1, 'xlsx writes datetime cell with Excel date style s="1"');
        assert.ok(xlsx.indexOf('<v>120</v>') !== -1, 'xlsx keeps duration as number');
        assert.ok(xlsx.indexOf('Alice') !== -1, 'xlsx writes text tile value');
    });

    console.log('\n' + passed + ' passed\nALL OK');
});
