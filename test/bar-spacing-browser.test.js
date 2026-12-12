'use strict';

// Bars on a time axis after a browser tab was hidden (his report 2026-12-08: "kadang mereka dempet2 klo habis pindah tab ... beberapa
// saat sembuh"). A hidden tab holds the page's timers back, so a live series once a second gets a HOLE (the timers stopped) or a BURST
// (held-back timers fired together, a few ms apart). A bar must stay as wide as the usual distance between the points either way:
//   - Line Chart bars took the AVERAGE distance: a hole made them wider than the distance, so they overlapped until the hole had
//     scrolled out of the window;
//   - Column Chart columns took the SMALLEST distance: a burst made every column a hair;
//   - KPI sparkline bars took the box width / the count: a hole made them overlap.
// Each chart is drawn with a steady second of data, a hole and a burst, and its bars are measured as drawn.
//   node test/bar-spacing-browser.test.js        (skipped when Chrome is not installed)

const assert = require('assert');
const path = require('path');
const { withHarness } = require('@kufayeka/node-red-nexa-dashboard/sdk/testkit');

let passed = 0;
async function ok(label, fn) { await fn(); passed++; console.log('✔ ' + label); }

// the points of a live series once a second over the last 30 s, as a hidden tab leaves them
function pattern(kind) {
    const now = Date.now(), steady = (from, n) => Array.from({ length: n }, (_, i) => from + i * 1000);
    let xs;
    if (kind === 'steady') xs = steady(now - 29000, 30);
    else if (kind === 'hole') xs = steady(now - 29000, 8).concat(steady(now - 14000, 15));
    // the tab hidden for half the window
    else if (kind === 'bighole') xs = steady(now - 29000, 6).concat(steady(now - 8000, 9));
    else xs = steady(now - 29000, 15).concat([now - 14000 + 2, now - 14000 + 4, now - 14000 + 6]).concat(steady(now - 13000, 14));
    return xs.map((x, i) => ({ x, y: 10 + ((i * 37) % 90) }));
}

withHarness({
    mounts: { '/nexa-component-ui-library/vendor': path.join(__dirname, '..', 'dist') },
    modules: ['/nexa-component-ui-library/vendor/ui-library.js']
}, async ({ js }) => {
    const settle = () => js('NexaTest.settle()');
    const w = (name) => `NexaTest.wc(${JSON.stringify(name)})`;

    // ---- Line Chart: a series drawn as bars ---------------------------------------------------------------------------------
    // the bars as drawn: every fillRect while the series is drawn, and how many px one second is
    const lineBars = (name) => js(`(function () {
        var c = ${w(name)}, ctx = c.ctx, rects = [], orig = c._drawSeries, f = ctx.fillRect;
        c._drawSeries = function () { ctx.fillRect = function (x, y, ww, hh) { rects.push([x, ww]); return f.apply(this, arguments); }; try { return orig.apply(this, arguments); } finally { ctx.fillRect = f; } };
        try { c.draw(); } finally { c._drawSeries = orig; }
        var s = c._scale; return { rects: rects, second: s.toX(s.vMinX + 1000) - s.toX(s.vMinX) };
    })()`);
    for (const kind of ['steady', 'hole', 'burst']) {
        await ok('Line Chart bars, ' + kind + ': each bar 0.7 of a second wide, never over its neighbour a second away', async () => {
            const name = 'line-' + kind;
            await js(`NexaTest.mount(${JSON.stringify(name)}, "nexa-ui-line-chart", ${JSON.stringify({ timeWindow: '30s', series: [{ id: 's1', name: 'kWh', variant: 'bars' }] })}, { width: 820, height: 300 })`);
            await settle();
            await js(`(function () { var c = ${w(name)}; c.isEditor = false; c.appendPoints(${JSON.stringify(pattern(kind))}, { list: "series", id: "s1" }); return 1; })()`);
            await settle();
            const r = await lineBars(name);
            assert.ok(r.rects.length >= 20, 'bars drawn: ' + r.rects.length);
            const want = Math.min(24, r.second * 0.7);
            for (const [, bw] of r.rects) assert.ok(Math.abs(bw - want) < 1, kind + ': a bar ' + bw.toFixed(1) + ' px, the usual is ' + want.toFixed(1) + ' px (a second = ' + r.second.toFixed(1) + ' px)');
            // bars a second apart never touch (a burst's own points a few ms apart are the same moment: they may)
            const xs = r.rects.map((q) => q[0]).sort((a, b) => a - b);
            for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > r.second * 0.5) assert.ok(xs[i] - xs[i - 1] >= want, kind + ': bars ' + (xs[i] - xs[i - 1]).toFixed(1) + ' px apart overlap');
        });
    }

    // ---- Column Chart on a time axis --------------------------------------------------------------------------------------------
    for (const kind of ['steady', 'hole', 'burst']) {
        await ok('Column Chart on time, ' + kind + ': a column as wide as the usual second, never a hair', async () => {
            const name = 'col-' + kind;
            await js(`NexaTest.mount(${JSON.stringify(name)}, "nexa-ui-column-chart", ${JSON.stringify({ xType: 'time', series: [{ id: 's1', name: 'kWh' }] })}, { width: 820, height: 300 })`);
            await settle();
            await js(`(function () { var c = ${w(name)}; c.isEditor = false; c._xt = "time"; c._pushTime("s1", "kWh", ${JSON.stringify(pattern(kind))}); c.draw(); return 1; })()`);
            const g = await js(`(function () { var g = ${w(name)}._geo; return { each: g.each, second: g.kx * 1000, slot: g.slotLen }; })()`);
            assert.ok(Math.abs(g.slot - g.second) < 0.5, kind + ': the slot is one second: ' + JSON.stringify(g));
            assert.ok(g.each >= g.second * 0.5, kind + ': a column ' + g.each.toFixed(1) + ' px for a second of ' + g.second.toFixed(1) + ' px');
        });
    }

    // ---- KPI sparkline as bars ----------------------------------------------------------------------------------------------------
    for (const kind of ['steady', 'hole', 'bighole']) {
        await ok('KPI sparkline bars, ' + kind + ': bars a second apart never over each other', async () => {
            const name = 'kpi-' + kind;
            await js(`NexaTest.mount(${JSON.stringify(name)}, "nexa-ui-kpi", ${JSON.stringify({ spark: 'bars', tiles: [{ id: 'k1', name: 'kWh' }] })}, { width: 420, height: 160 })`);
            await settle();
            await js(`(function () { var c = ${w(name)}; c.isEditor = false; c.setHistory(${JSON.stringify(pattern(kind))}, { list: "tiles", id: "k1" }); return 1; })()`);
            await settle();
            const rects = await js(`(function () {
                var c = ${w(name)}, ctx = c.ctx, rects = [], orig = c._drawSpark, f = ctx.fillRect;
                c._drawSpark = function () { ctx.fillRect = function (x, y, ww, hh) { if (hh > 0) rects.push([x, ww]); return f.apply(this, arguments); }; try { return orig.apply(this, arguments); } finally { ctx.fillRect = f; } };
                try { c.draw(); } finally { c._drawSpark = orig; }
                return rects;
            })()`);
            const bars = rects.sort((a, b) => a[0] - b[0]);
            assert.ok(bars.length >= 12, 'bars drawn: ' + bars.length);
            for (let i = 1; i < bars.length; i++) assert.ok(bars[i][0] >= bars[i - 1][0] + bars[i - 1][1] - 0.5, kind + ': bar ' + i + ' over the one before: ' + JSON.stringify([bars[i - 1], bars[i]]));
        });
    }

    console.log('\n' + passed + ' passed\nALL OK');
});
