'use strict';
// The charts' Data and Actions nodes end to end, on a LIVE page of an isolated Node-RED (its own userDir in the temp folder, never
// the user's data/): a project is made through the Studio's API (as the Studio saves it), deployed, and its page opened in Chrome.
// A Function node per chart builds the message the way a flow would, and the Data node feeds the chart:
//   - Line (points: Append with the time and each line's field typed);
//   - Column (points with a Category X: Replace, then Append with a category sent again: its value replaced in place) and its
//     Actions node (Hide a series by its name);
//   - State Timeline (points, an event log: each row of the message is one change, its row named in a field);
//   - Pareto (rows: the chart's own Category / Value fields typed in the node, set on the chart when it runs; Append one more event);
//   - KPI (values: each tile's value and setpoint from the fields typed);
//   - Histogram (points without an X: measurements, a field per series).
// No page errors.
//   node test/chart-data-e2e.test.js      (needs Chrome, the dashboard built, ports 1899 / 1898 free)
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const { spawn } = require('child_process');
const D = path.dirname(require.resolve('@kufayeka/node-red-nexa-dashboard/package.json'));
const { withPage } = require(path.join(D, 'sdk/testkit/cdp.js'));
const RED_JS = path.resolve(__dirname, '../../../node-red/red.js');
const PORTS = { editor: 1899, pages: 1898 };
const S = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-chart-data-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0, passed = 0, skipped = false;
const check = (label, ok, actual) => { if (!ok) failures++; else passed++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : '   actual: ' + JSON.stringify(actual))); };

// ---- the screen: one chart of each kind
const T0 = Date.UTC(2026, 11, 7, 8, 0, 0);
const components = [
    { id: 'LC', type: 'nexa-ui-line-chart', name: 'Trend', x: 20, y: 20, w: 600, h: 240, props: { series: [{ id: 's1', name: 'Shift 1' }, { id: 's2', name: 'Shift 2' }] } },
    { id: 'CC', type: 'nexa-ui-column-chart', name: 'Energy per Floor', x: 640, y: 20, w: 600, h: 240, props: { series: [{ id: 'e', name: 'Energy' }, { id: 'w', name: 'Water' }] } },
    { id: 'ST', type: 'nexa-ui-state-timeline', name: 'Machines', x: 20, y: 280, w: 600, h: 200,
        props: { rows: [{ id: 'm1', name: 'Filler' }, { id: 'm2', name: 'Capper' }], states: [{ label: 'Running', value: '1', color: '#10b981' }, { label: 'Stopped', value: '0', color: '#ef4444' }] } },
    { id: 'PA', type: 'nexa-ui-pareto', name: 'Downtime', x: 640, y: 280, w: 600, h: 240, props: {} },
    { id: 'KP', type: 'nexa-ui-kpi', name: 'Plant', x: 20, y: 540, w: 600, h: 140, props: { tiles: [{ id: 'k1', name: 'Energy', setpoint: 1000 }, { id: 'k2', name: 'PF' }] } },
    { id: 'AN', type: 'nexa-ui-stat', name: 'Answer', x: 20, y: 700, w: 400, h: 80, props: { label: 'none', change: '' } },
    { id: 'HG', type: 'nexa-ui-histogram', name: 'Diameter', x: 640, y: 540, w: 600, h: 240, props: { series: [{ id: 'a', name: 'Line A' }, { id: 'b', name: 'Line B' }] } }
];

// a start (once, after a delay) -> a Function building the message -> the node under test
const nodes = [], wires = [];
let n = 0;
function feed(delayMs, code, target) {
    const i = 'i' + (++n), f = 'f' + n;
    nodes.push({ id: i, type: 'inject', x: 60, y: 40 * n, props: { payloadType: 'date', once: true, onceDelay: delayMs / 1000 } });
    nodes.push({ id: f, type: 'function', x: 260, y: 40 * n, props: { code } });
    nodes.push(Object.assign({ x: 480, y: 40 * n }, target));
    wires.push({ id: 'w' + i, from: i, fromPort: 0, to: f }, { id: 'w' + f, from: f, fromPort: 0, to: target.id });
}
feed(1500, `msg.payload = { ts: ${T0}, line1: 42, line2: 17 }; return msg;`,
    { id: 'dLine', type: 'ui-data', props: { compId: 'LC', from: 'payload', time: 'ts', fields: { s1: 'line1', s2: 'line2' } } });
feed(1500, 'msg.payload = [{ floor: "F1", kwh: 12, m3: 3 }, { floor: "F2", kwh: 18, m3: 5 }]; return msg;',
    { id: 'dCol', type: 'ui-data', props: { compId: 'CC', from: 'payload', mode: 'replace', time: 'floor', fields: { e: 'kwh', w: 'm3' } } });
feed(2500, 'msg.payload = { floor: "F2", kwh: 30, m3: 6 }; return msg;',
    { id: 'dCol2', type: 'ui-data', props: { compId: 'CC', from: 'payload', time: 'floor', fields: { e: 'kwh', w: 'm3' } } });
feed(3000, 'return msg;', { id: 'aCol', type: 'ui-action', props: { compId: 'CC', action: 'hideSeries', params: { series: 'Water' } } });
feed(1500, `msg.payload = [{ at: ${T0}, machine: "Filler", state: 1 }, { at: ${T0 + 60000}, machine: "Capper", state: 0 }, { at: ${T0 + 120000}, machine: "Filler", state: 0 }]; return msg;`,
    { id: 'dSt', type: 'ui-data', props: { compId: 'ST', from: 'payload', mode: 'replace', time: 'at', layout: 'long', seriesField: 'machine', valueField: 'state' } });
feed(1500, 'msg.payload = [{ reason: "Jam", minutes: 42 }, { reason: "Setup", minutes: 25 }, { reason: "Jam", minutes: 8 }]; return msg;',
    { id: 'dPa', type: 'ui-data', props: { compId: 'PA', from: 'payload', map: { catField: 'reason', valueField: 'minutes' } } });
feed(2500, 'msg.payload = { reason: "No material", minutes: 5 }; return msg;',
    { id: 'dPa2', type: 'ui-data', props: { compId: 'PA', from: 'payload', mode: 'append', map: { catField: 'reason', valueField: 'minutes' } } });
feed(1500, 'msg.payload = { kwh: 1250, sp: 1200, meter: { pf: 0.92 } }; return msg;',
    { id: 'dKp', type: 'ui-data', props: { compId: 'KP', from: 'payload', fields: { k1: 'kwh', k2: 'meter.pf' }, setpoints: { k1: 'sp' } } });
// what the KPI data node passes on: msg.applied / msg.skipped, shown in a Stat
nodes.push({ id: 'fAns', type: 'function', x: 700, y: 400, props: { code: 'msg.payload = JSON.stringify([msg.applied, msg.skipped.map(function (x) { return x.key; })]); return msg;' } },
    { id: 'uAns', type: 'ui-update', x: 900, y: 400, props: { compId: 'AN', config: { label: { $bind: [{ src: 'msg', ref: 'payload' }], static: '?' } } } });
feed(1500, 'msg.payload = [{ d1: 10.1, d2: 9.9 }, { d1: 10.2, d2: 10.0 }, { d1: 9.8 }]; return msg;',
    { id: 'dHg', type: 'ui-data', props: { compId: 'HG', from: 'payload', mode: 'replace', fields: { a: 'd1', b: 'd2' } } });

wires.push({ id: 'wK1', from: 'dKp', fromPort: 0, to: 'fAns' }, { id: 'wK2', from: 'fAns', fromPort: 0, to: 'uAns' });

const DRAFT = {
    meta: { name: 'Chart data', description: '', icon: '', runOnStart: false }, connections: { sparkplug: null },
    screens: [{ id: 'sD', name: 'Data', path: '/data', parentId: null, width: 1260, height: 800, gridSize: 10, snap: false, layout: { mode: 'none' }, fit: { mode: 'fixed' }, orphans: [], components }],
    templates: [], flows: [],
    sheets: [{ id: 'shD', name: 'Main', owner: { kind: 'screen', id: 'sD' }, order: 0, nodes, wires }]
};

const portFree = (port) => new Promise((resolve) => { const t = net.createServer().once('error', () => resolve(false)).once('listening', () => t.close(() => resolve(true))).listen(port); });   // every address: a Node-RED listens on all of them, not only 127.0.0.1
const api = async (method, p, body) => {
    const r = await fetch('http://127.0.0.1:' + PORTS.editor + '/nexa-studio' + p, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    if (!r.ok) throw new Error(method + ' ' + p + ' -> ' + r.status + ' ' + text.slice(0, 300));
    return text ? JSON.parse(text) : null;
};

(async () => {
    for (const p of Object.values(PORTS)) {
        if (!(await portFree(p))) { console.error(`port ${p} is in use (a Node-RED running?) - stop it first`); process.exit(1); }
    }
    const dir = path.join(S, 'nr');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'settings.js'), 'module.exports = { uiPort: ' + PORTS.editor + ', flowFile: "flows.json", nexaDashboard: { screenWorkerPort: ' + PORTS.pages + ' }, logging: { console: { level: "warn" } }, editorTheme: { tours: false, projects: { enabled: false } } };');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'nr-chart-data', version: '0.0.1', private: true }));
    fs.writeFileSync(path.join(dir, 'flows.json'), '[]');
    const nr = spawn(process.execPath, [RED_JS, '-u', dir], { cwd: path.resolve(RED_JS, '../../..'), stdio: ['ignore', fs.openSync(path.join(S, 'nr.log'), 'w'), fs.openSync(path.join(S, 'nr.err'), 'w')] });
    try {
        let up = false;
        for (let i = 0; i < 60 && !up; i++) { try { up = await fetch('http://127.0.0.1:' + PORTS.editor + '/nexa-studio/projects').then((r) => r.status === 200); } catch (e) { /* not yet */ } if (!up) await wait(1000); }
        if (!up) throw new Error('Node-RED did not start: ' + fs.readFileSync(path.join(S, 'nr.err'), 'utf8').slice(0, 500));
        const made = await api('POST', '/projects', { name: 'Chart data' });
        const slug = made.slug || (made.project && made.project.slug) || 'chart-data';
        const content = await api('GET', '/projects/' + slug + '/content');
        await api('PUT', '/projects/' + slug + '/content', { revision: content.revision, draft: DRAFT });
        const deployed = await api('POST', '/projects/' + slug + '/deploy');
        // the pages of the project: the port its deploy says (the screen worker port of the settings)
        const port = (deployed.deployed && deployed.deployed.port) || PORTS.pages;
        let page = false;
        for (let i = 0; i < 40 && !page; i++) { try { page = await fetch('http://127.0.0.1:' + port + '/nexa/data').then((r) => r.status === 200); } catch (e) { /* not yet */ } if (!page) await wait(500); }
        if (!page) throw new Error('the project page did not come up on ' + port + ': ' + JSON.stringify(deployed).slice(0, 400) + ' ' + fs.readFileSync(path.join(S, 'nr.err'), 'utf8').slice(0, 400));

        const r = await withPage('http://127.0.0.1:' + port + '/nexa/data', async ({ js, logs }) => {
            const el = (id) => `document.querySelector('[data-id="${id}"] > *')`;
            const until = async (fn, ok, ms) => { let v; for (let i = 0; i < (ms || 8000) / 200; i++) { v = await fn(); if (ok(v)) return v; await wait(200); } return v; };
            const json = (code) => js(code).then(JSON.parse);

            // Line: Append one point with its time, each line from its typed field
            const line = () => json(`(function () { var w = ${el('LC')}; return JSON.stringify(w.seriesList().map(function (s) { var b = w._state(s).buf; return b.count ? [b.getX(b.count - 1), b.getY(b.count - 1)] : null; })); })()`);
            const l1 = await until(line, (v) => v[0] && v[1]);
            check('Line data: the time and each line from the fields typed', JSON.stringify(l1) === JSON.stringify([[T0, 42], [T0, 17]]), l1);

            // Column: Replace, then Append F2 again (its value replaced in place); the Actions node hides Water by its name
            const cols = () => json(`(function () { var w = ${el('CC')}, a = w._align(); return JSON.stringify({ cats: a.cats, e: Array.from(w._col(w.seriesList()[0]) || []) }); })()`);
            const c1 = await until(cols, (v) => v.e[1] === 30);
            check('Column data: Replace, then Append with a category sent again: replaced in place', JSON.stringify(c1) === '{"cats":["F1","F2"],"e":[12,30]}', c1);
            check('Column actions: Hide a series by its name', (await until(() => js(`${el('CC')}._hidden.has("w")`), (v) => v === true)) === true, null);

            // State Timeline: an event log, a row named in a field
            const states = () => json(`(function () { var w = ${el('ST')}; return JSON.stringify(w.rowList().map(function (r) { return w._row(r).ch.map(function (c) { return String(c.v); }); })); })()`);
            const s1 = await until(states, (v) => v[0].length === 2);
            check('State data: an event log, one change a row, its row by name', JSON.stringify(s1) === '[["1","0"],["0"]]', s1);

            // Pareto: the fields typed in the node are set on the chart; Append adds an event
            const bars = () => json(`(function () { var d = ${el('PA')}._data(); return JSON.stringify(d.length ? Array.from(d[0].cats.entries()).map(function (e) { return [e[0], e[1].total]; }) : []); })()`);
            const b1 = await until(bars, (v) => v.length === 3);
            check('Pareto data: Category <- reason, Value <- minutes (the chart’s own fields, set by the node); Append adds an event', JSON.stringify(b1) === '[["Jam",50],["Setup",25],["No material",5]]', b1);
            const fieldsNow = await json(`JSON.stringify([${el('PA')}.p.catField, ${el('PA')}.p.valueField])`);
            check('... the chart reads reason / minutes now', JSON.stringify(fieldsNow) === '["reason","minutes"]', fieldsNow);

            // KPI: a value and a setpoint per tile
            const tiles = () => json(`(function () { var w = ${el('KP')}; return JSON.stringify(w.itemList().map(function (t) { var b = w._state(t).buf; return [b.count ? b.getY(b.count - 1) : null, Number(t.setpoint) || null]; })); })()`);
            const k1 = await until(tiles, (v) => v[0][0] === 1250);
            check('KPI data: each tile’s value and setpoint from the fields typed', JSON.stringify(k1) === '[[1250,1200],[0.92,null]]', k1);

            // the Data node passes the message on with what the chart did
            const ans = await until(() => js("(function () { var r = document.querySelector('[data-id=\"AN\"] > *'); var l = r && r.renderRoot && r.renderRoot.querySelector('.lbl'); return l ? l.textContent.trim() : null; })()"), (v) => v && v !== '?' && v !== 'none');
            check('KPI data passes msg on: msg.applied = the tiles set, msg.skipped = none', ans === '[["Energy","PF"],[]]', ans);

            // Histogram: measurements, a field per series
            const hist = () => json(`(function () { var w = ${el('HG')}; return JSON.stringify(w.seriesList().map(function (s) { return w._seriesState(s).data.length; })); })()`);
            const h1 = await until(hist, (v) => v[0] === 3);
            check('Histogram data: Replace with a field per series', JSON.stringify(h1) === '[3,2]', h1);

            const errs = logs.filter((l) => !/dev mode|DevTools|download|skipped: Water/i.test(l) && /error|uncaught/i.test(l));
            check('no errors on the page', errs.length === 0, errs.slice(0, 5));
        }, { width: 1300, height: 900, ready: "!!document.querySelector('[data-id=\"HG\"] > *')", readyTries: 120 });
        if (r === null) { console.log('skipped: no Chrome'); skipped = true; }
    } catch (e) {
        failures++;
        console.log('ERROR', e && e.stack || e);
    } finally {
        nr.kill();
        try { fs.rmSync(S, { recursive: true, force: true }); } catch (e) { /* its log may still be open */ }
        console.log(skipped ? '\nSKIPPED' : failures ? `\n${failures} FAILED` : `\n${passed} passed\nALL OK`);
        setTimeout(() => process.exit(failures ? 1 : 0), 300);
    }
})();
