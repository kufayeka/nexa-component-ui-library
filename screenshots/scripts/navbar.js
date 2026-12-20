// The Nav Bar in one picture, light and dark (node screenshots/scripts/navbar.js).
//
// What the picture has to prove: a strip whose cells are Tabs and Layout frames mixed, each sized from its own
// row (hug / fill / a number of px); an empty Fill cell working as a spacer; the five variants leaving the
// layout cells alone; the four sides; and a tall cell making the whole strip taller with every cell still the
// same height as the rest.
const path = require('path'), fs = require('fs');
const UI = path.resolve(__dirname, '../..');
const SC = path.resolve(__dirname, '..');
const { withHarness } = require('@kufayeka/node-red-nexa-dashboard/sdk/testkit');

const T = (v, l) => ({ kind: 'tab', value: v, label: l });
const L = (v, width) => ({ kind: 'layout', value: v, label: v, width: width || 'hug' });

// the header used for every variant, so that only the tab styling differs between those pictures
const HEADER = [L('logo'), T('a', 'Overview'), T('b', 'Trends'), T('c', 'Alarms'), L('gap', 'fill'), L('user', 110)];

const CASES = [
    ['Strip shadow: None, Card, Raised, Floating -- the strip lifts off the page it sits over',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME' }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }], defaultValue: 'a', stripShadow: 'none' }, 460, 150],
    ['the same with Card',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME' }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }], defaultValue: 'a', stripShadow: 'card' }, 460, 150],
    ['the same with Raised',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME' }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }], defaultValue: 'a', stripShadow: 'raised' }, 460, 150],
    ['the same with Floating',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME' }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }], defaultValue: 'a', stripShadow: 'floating' }, 460, 150],
    ['Raised on a LEFT strip: the shadow is cast to the right, towards the content, not downwards',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME' }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }], defaultValue: 'a', stripShadow: 'raised', side: 'left' }, 460, 220],
    ['a strip of Tabs and Layout cells mixed, each sized from its own row', { cells: HEADER }, 620, 150],
    ['an EMPTY Layout cell with Width: Fill is a spacer, so the rest goes to the far end',
        { cells: [T('a', 'Overview'), T('b', 'Trends'), L('gap', 'fill'), L('clock'), L('user', 90)] }, 620, 150],
    ['Width: Fill on the TABS, so they share what the layout cells leave',
        { cells: [L('logo'), { ...T('a', 'Overview'), width: 'fill' }, { ...T('b', 'Trends'), width: 'fill' }, { ...T('c', 'Alarms'), width: 'fill' }, L('user', 90)] }, 620, 150],
    ['no tab at all: a header, with one panel below it', { cells: [L('logo'), L('gap', 'fill'), L('search', 200), L('user', 90)] }, 620, 150],

    ['variant Underline (the default)', { cells: HEADER, variant: 'underline' }, 620, 150],
    ['variant Segmented', { cells: HEADER, variant: 'segmented' }, 620, 150],
    ['variant Folder', { cells: HEADER, variant: 'folder' }, 620, 150],
    ['variant Plain', { cells: HEADER, variant: 'plain' }, 620, 150],
    ['variant Sidebar (meant for a Left or Right strip)', { cells: HEADER, variant: 'sidebar', side: 'left', stripWidth: 170 }, 620, 230],

    ['the strip on the Bottom', { cells: HEADER, side: 'bottom' }, 620, 150],
    ['the strip on the Left', { cells: HEADER, side: 'left', stripWidth: 170 }, 620, 230],
    ['the strip on the Right', { cells: HEADER, side: 'right', stripWidth: 150 }, 620, 230],

    ['a TALL cell makes the whole strip taller, and every cell is still the same height',
        { cells: [L('logo'), T('a', 'Overview'), T('b', 'Trends'), L('tall', 'fill'), L('user', 90)] }, 620, 160]
];

withHarness({ mounts: { '/v': path.join(UI, 'dist') }, modules: ['/v/ui-library.js'], width: 700, height: 2900 }, async ({ js, send, logs }) => {
    for (let i = 0; i < CASES.length; i++) {
        const [title, props, w, h] = CASES[i];
        await js(`NexaTest.mount(${JSON.stringify('n' + i)}, "nexa-ui-navbar", ${JSON.stringify(props)}, { width: ${w}, height: ${h} })`);
        await js('NexaTest.settle()');
        await js(`(function () { var el = NexaTest.items[${JSON.stringify('n' + i)}].el;
            var c = document.createElement('p'); c.textContent = ${JSON.stringify((i + 1) + '. ' + title)};
            c.style.cssText = 'font:600 12px/1.4 sans-serif;margin:16px 0 5px;color:#525252';
            el.parentNode.insertBefore(c, el); return 1; })()`);
    }

    // something in each layout cell, or an empty frame shows nothing and the picture proves little
    await js(`(function () { document.querySelectorAll('nx-c-nexa-ui-navbar').forEach(function (n) {
        (n.shadowRoot ? n.shadowRoot.querySelectorAll('.cell-slot') : []).forEach(function (s) {
            var k = s.dataset.slot, b = document.createElement('span');
            var css = 'display:inline-flex;align-items:center;font:500 12px sans-serif;white-space:nowrap;box-sizing:border-box;';
            if (k === 'gap') return;                                  // the spacer stays empty: that is the point
            if (k === 'logo') { b.textContent = 'ACME'; b.style.cssText = css + 'font:700 14px sans-serif;letter-spacing:-.2px'; }
            else if (k === 'user') { b.textContent = 'AL'; b.style.cssText = css + 'width:26px;height:26px;border-radius:50%;background:#d0e2ff;color:#0043ce;justify-content:center;font-size:11px'; }
            else if (k === 'clock') { b.textContent = '14:32:07'; b.style.cssText = css + 'font-family:monospace;color:#525252'; }
            else if (k === 'search') { b.textContent = 'Search…'; b.style.cssText = css + 'width:100%;height:28px;padding:0 10px;border:1px solid #8d8d8d;border-radius:4px;color:#8d8d8d'; }
            else if (k === 'tall') { b.innerHTML = '<span style="display:flex;flex-direction:column;gap:2px;padding:9px 0"><b style="font:600 12px sans-serif">Line 3 — Packing</b><span style="font:400 11px sans-serif;color:#525252">Shift B · 08:00–16:00</span></span>'; b.style.cssText = css; }
            else { b.textContent = k; b.style.cssText = css + 'color:#525252'; }
            s.appendChild(b);
        });
    }); return 1; })()`);
    await js('new Promise(function (r) { setTimeout(r, 400); })');

    for (const m of ['light', 'dark']) {
        await js(`document.documentElement.setAttribute("data-nexa-mode", "${m}"); NexaSDK.setTheme(null, "${m}"); 1`);
        await js('new Promise(function (r) { setTimeout(r, 400); })');
        await js('NexaTest.settle()');
        const img = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        fs.writeFileSync(SC + '/navbar-' + m + '.png', Buffer.from(img.result.data, 'base64'));
    }
    console.log('logs', logs.filter((x) => !/dev mode/.test(x)).slice(0, 8));
}).then(() => process.exit(0));
