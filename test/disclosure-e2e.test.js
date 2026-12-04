'use strict';
// Accordion, Collapsible and Steps on a LIVE page of an isolated Node-RED (its own userDir in the temp folder, never the user's data/),
// driven with the real mouse. They can take the height of what they show (capabilities.hug, docs/SDK.md): in a Column, set to Hug,
// opening a section pushes what is below it down; set to Fixed (here in a free layout) the box stays as it is.
// Checks:
//   1. Accordion (Hug, in a Column): one section open at first; a click on another header opens it and closes the first (not "Several");
//      its height follows the content, and the marker button under it moves with it; its value goes to an app variable (two-way);
//   2. Collapsible (Hug): closed at first; open, it grows by its content; closed, back;
//   3. Steps (Hug): the first step current; Next from Logic shows the second step's content, the first is marked done;
//   4. Accordion (Fixed, free layout): opening a section does not change its box;
//   5. keyboard: Enter on a focused header opens it; no page errors.
//   node test/disclosure-e2e.test.js     (needs Chrome, the dashboard built, ports 1899 / 1898 free)
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const { spawn } = require('child_process');
const D = path.dirname(require.resolve('@kufayeka/node-red-nexa-dashboard/package.json'));
const { withPage } = require(path.join(D, 'sdk/testkit/cdp.js'));
const RED_JS = path.resolve(__dirname, '../../../node-red/red.js');
const PORTS = { editor: 1899, pages: 1898 };
const S = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-ui-disclosure-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0, passed = 0, skipped = false;
const check = (label, ok, actual) => { if (!ok) failures++; else passed++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : '   actual: ' + JSON.stringify(actual))); };

// a slot's frame: a Column holding one block of `h` px, so the open content has a known height
const slot = (host, name, h) => ({ id: host + '-' + name, type: '@frame', inSlot: name, slotLabel: name, x: 0, y: 0, w: 300, h: 100,
    layout: { mode: 'vertical', padding: { t: 8, r: 8, b: 8, l: 8 }, gap: 0 }, style: {},
    children: [{ id: host + '-' + name + '-b', type: 'nexa-ui-button', x: 0, y: 0, w: 200, h, props: { text: name } }] });

const column = { id: 'col', type: '@frame', name: 'Column', x: 20, y: 20, w: 400, h: 900, layout: { mode: 'vertical', gap: 12 }, style: {}, children: [
    { id: 'acc', type: 'nexa-ui-accordion', slots: true, x: 0, y: 0, w: 400, h: 300, layoutChild: { h: 'hug' },
        props: { sections: [{ value: 'motor', label: 'Motor' }, { value: 'pump', label: 'Pump' }], defaultValue: 'motor', inputValue: undefined },
        children: [slot('acc', 'motor', 60), slot('acc', 'pump', 140)] },
    { id: 'col2', type: 'nexa-ui-collapsible', slots: true, x: 0, y: 0, w: 400, h: 200, layoutChild: { h: 'hug' }, props: { label: 'Details', defaultValue: false },
        children: [slot('col2', 'content', 80)] },
    { id: 'stp', type: 'nexa-ui-steps', slots: true, x: 0, y: 0, w: 400, h: 300, layoutChild: { h: 'hug' },
        props: { steps: [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }], defaultValue: 'one' },
        children: [slot('stp', 'one', 40), slot('stp', 'two', 120)] },
    { id: 'marker', type: 'nexa-ui-button', x: 0, y: 0, w: 120, h: 32, props: { text: 'Below' } },
    { id: 'next', type: 'nexa-ui-button', x: 0, y: 0, w: 120, h: 32, props: { text: 'Next' } }
] };
// the same Accordion, Fixed, in the free layout of the screen: its box does not move
const fixed = { id: 'accf', type: 'nexa-ui-accordion', slots: true, x: 480, y: 20, w: 360, h: 240,
    props: { sections: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], defaultValue: '' }, children: [slot('accf', 'a', 60), slot('accf', 'b', 60)] };
// the Accordion's value goes to an app variable (two-way through its binding); a stat's label shows the variable
const shown = { id: 'shown', type: 'nexa-ui-stat', x: 480, y: 300, w: 220, h: 96, props: { label: { $bind: [{ src: 'app', ref: 'openSection' }], static: 'none' }, inputValue: 0, change: '' } };
column.children[0].props.inputValue = { $bind: [{ src: 'app', ref: 'openSection' }] };

const LOGIC = { nodes: [
    { id: 'e1', type: 'ui-event', props: { compId: 'next', event: 'click' } },
    { id: 'u1', type: 'ui-update', props: { compId: 'stp', action: 'next', config: {} } }
], wires: [{ id: 'w1', from: 'e1', to: 'u1' }] };

function writeSettings() {
    const dir = path.join(S, 'nr');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'settings.js'), 'module.exports = { uiPort: ' + PORTS.editor + ', flowFile: "flows.json", nexaDashboard: { screenWorkerPort: ' + PORTS.pages + ' }, nexa: { workspace: ' + JSON.stringify(path.join(dir, 'nexa-projects')) + ' }, logging: { console: { level: "warn" } }, editorTheme: { tours: false, projects: { enabled: false } } };\n');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'nr-disclosure', version: '0.0.1', private: true }));
    fs.writeFileSync(path.join(dir, 'flows.json'), '[]');
    return dir;
}
async function studio(method, route, body) {
    const response = await fetch('http://127.0.0.1:' + PORTS.editor + '/nexa-studio' + route, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const answer = await response.json().catch(() => null);
    if (!response.ok) throw new Error(method + ' ' + route + ' -> ' + response.status + ' ' + JSON.stringify(answer));
    return answer;
}
async function studioSetup() {
    const project = await studio('POST', '/projects', { name: 'Disclosure' });
    const content = await studio('GET', '/projects/' + project.slug + '/content');
    const screen = { id: 'sD', name: 'Disclosure', path: '/disclosure', width: 900, height: 1000, gridSize: 10, snap: false, treeVersion: 1, orphans: [], components: [column, fixed, shown], variables: [] };
    const sheet = { id: 'main', name: 'Main', owner: { kind: 'screen', id: 'sD' }, order: 0, nodes: LOGIC.nodes, wires: LOGIC.wires };
    await studio('PUT', '/projects/' + project.slug + '/content', { revision: content.revision, draft: Object.assign({}, content.draft, {
        screens: [screen], sheets: [sheet], variables: [{ id: 'v1', name: 'openSection', type: 'string', defaultValue: 'motor' }] }) });
    await studio('POST', '/projects/' + project.slug + '/deploy');
}
const portFree = (port) => new Promise((resolve) => { const t = net.createServer().once('error', () => resolve(false)).once('listening', () => t.close(() => resolve(true))).listen(port, '127.0.0.1'); });

(async () => {
    for (const p of Object.values(PORTS)) if (!(await portFree(p))) { console.error('port ' + p + ' is in use — stop it first'); process.exit(1); }
    const dir = writeSettings();
    const nr = spawn(process.execPath, [RED_JS, '-u', dir], { cwd: path.resolve(RED_JS, '../../..'), stdio: ['ignore', fs.openSync(path.join(S, 'nr.log'), 'w'), fs.openSync(path.join(S, 'nr.err'), 'w')] });
    try {
        for (let i = 0; i < 60; i++) { try { if (await fetch('http://127.0.0.1:' + PORTS.editor + '/nexa-studio/info').then((r) => r.status === 200)) break; } catch (e) { /* not yet */ } await wait(1000); }
        await studioSetup();
        for (let i = 0; i < 60; i++) { try { if (await fetch('http://127.0.0.1:' + PORTS.pages + '/nexa/disclosure').then((r) => r.status === 200)) break; } catch (e) { /* not yet */ } await wait(1000); }
        const r = await withPage('http://127.0.0.1:' + PORTS.pages + '/nexa/disclosure', async ({ js, send, logs }) => {
            const R = (id) => `(function () { var h = document.querySelector('[data-id="${id}"] > *'); return h && h.renderRoot; })()`;
            const box = (id) => js(`(function () { var e = document.querySelector('[data-id="${id}"]'); if (!e) return null; var b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; })()`);
            const until = async (test, ms) => { const end = Date.now() + (ms || 5000); while (Date.now() < end) { if (await test()) return true; await wait(100); } return false; };
            const clickAt = async (x, y) => {
                await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
                await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
                await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
                await wait(250);
            };
            const clickIn = async (id, sel) => {
                const p = await js(`(function () { var e = ${R(id)}.querySelector(${JSON.stringify(sel)}); var b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
                await clickAt(p.x, p.y);
            };
            const openSections = (id) => js(`Array.from(${R(id)}.querySelectorAll(".item.open")).map(function (e) { return e.dataset.value; })`);
            await until(async () => !!(await box("marker")));
            await wait(800);

            // ---- 1. Accordion, Hug
            const a0 = await box('acc'), m0 = await box('marker');
            check('Accordion: Motor open at first', JSON.stringify(await openSections('acc')) === '["motor"]', await openSections('acc'));
            await clickIn('acc', '.head[data-value="pump"]');
            const a1 = await box('acc'), m1 = await box('marker');
            check('Accordion: a click on Pump opens it and closes Motor (one at a time)', JSON.stringify(await openSections('acc')) === '["pump"]', await openSections('acc'));
            check('Accordion: Hug — it grew by the difference of the contents (140 - 60 = 80 px)', Math.abs((a1.h - a0.h) - 80) <= 2, [a0.h, a1.h]);
            check('Accordion: the button under it moved down with it', Math.abs((m1.y - m0.y) - (a1.h - a0.h)) <= 2, [m0.y, m1.y]);
            const label = () => js(`(function () { var r = ${R('shown')}; var l = r && r.querySelector(".lbl"); return l ? l.textContent.trim() : null; })()`);
            check('Accordion: its value went to the app variable openSection (a label bound to it says pump)', await until(async () => (await label()) === 'pump'), await label());

            // ---- 2. Collapsible, Hug
            const c0 = await box('col2');
            check('Collapsible: closed at first', (await js(`${R('col2')}.querySelector(".head").getAttribute("aria-expanded")`)) === 'false');
            await clickIn('col2', '.head');
            const c1 = await box('col2');
            check('Collapsible: open, it grows by its content (80 px + its padding of 16)', Math.abs((c1.h - c0.h) - 96) <= 3, [c0.h, c1.h]);
            await clickIn('col2', '.head');
            check('Collapsible: closed again, back to its first height', Math.abs((await box('col2')).h - c0.h) <= 1, [(await box('col2')).h, c0.h]);

            // ---- 3. Steps, Hug: Next from Logic
            const s0 = await box('stp');
            const nb = await box('next');
            await clickAt(nb.x + nb.w / 2, nb.y + nb.h / 2);
            await until(async () => (await js(`${R('stp')}.querySelector('.step[aria-current="step"]').dataset.value`)) === 'two');
            const s1 = await box('stp');
            check('Steps: Next (a Logic Update action) shows step Two', (await js(`${R('stp')}.querySelector('.step[aria-current="step"]').dataset.value`)) === 'two');
            check('Steps: step One is marked done', (await js(`${R('stp')}.querySelector('.step[data-value="one"]').classList.contains("done")`)) === true);
            check('Steps: Hug — it grew by the difference of the contents (120 - 40 = 80 px)', Math.abs((s1.h - s0.h) - 80) <= 2, [s0.h, s1.h]);

            // ---- 4. Accordion, Fixed in a free layout
            const f0 = await box('accf');
            await clickIn('accf', '.head[data-value="a"]');
            const f1 = await box('accf');
            check('Fixed Accordion: section A opens', JSON.stringify(await openSections('accf')) === '["a"]', await openSections('accf'));
            check('Fixed Accordion: its box stays 360 x 240', f1.w === 360 && f1.h === 240 && f0.h === 240, [f0, f1]);

            // ---- 5. keyboard
            await js(`${R('accf')}.querySelector('.head[data-value="b"]').focus(); 1`);
            await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) });
            await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
            await wait(250);
            check('keyboard: Enter on a focused header opens its section', JSON.stringify(await openSections('accf')) === '["b"]', await openSections('accf'));

            if (process.env.NEXA_SHOT) { const png = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(process.env.NEXA_SHOT, Buffer.from(png.result ? png.result.data : png.data, 'base64')); }
            const errs = logs.filter((l) => !/dev mode|DevTools/.test(l));
            check('no errors on the page', errs.length === 0, errs.slice(0, 5));
        }, { width: 1000, height: 1100, ready: "!!document.querySelector('[data-id=\"marker\"]')", readyTries: 120 });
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
