// The Nav Bar's two answers to a small screen, in one picture (node screenshots/scripts/navbar-responsive.js).
//
// ONE design throughout: only the width of the Nav Bar changes. Nothing is ever re-laid-out into a shape the
// user did not design -- a cell either stays where it is or is not there, and the hamburger's drawer is a
// frame of its own that he fills himself.
const path = require('path'), fs = require('fs');
const UI = path.resolve(__dirname, '../..');
const SC = path.resolve(__dirname, '..');
const { withHarness } = require('@kufayeka/node-red-nexa-dashboard/sdk/testkit');

const T = (v, l) => ({ kind: 'tab', value: v, label: l });
const L = (v, width, hideBelow) => ({ kind: 'layout', value: v, label: v, width: width || 'hug', hideBelow: hideBelow || 0 });

// one design, used by every picture below
const DESIGN = [
    L('logo'),
    T('a', 'Overview'), T('b', 'Trends'), T('c', 'Alarms'), T('d', 'Quality'),
    L('search', 'fill', 760),
    L('clock', 'hug', 640),
    L('user', 90)
];

const CASES = [
    ['STRIP only -- no hamburger at all',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], strip: true, drawer: false, defaultValue: 'a' }, 620, 200],
    ['DRAWER only -- no strip; the hamburger floats in the corner',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], strip: false, drawer: true, defaultValue: 'a' }, 620, 200],
    ['the same, opened: the drawer has its OWN cells, not the strip\'s',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], strip: false, drawer: true, defaultValue: 'a' }, 620, 320, { open: true }],
    ['BOTH at once -- the strip keeps every tab, and the hamburger takes no room in it',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], strip: true, drawer: true, defaultValue: 'a' }, 620, 200],
    ['both, opened: Overview is lit in the drawer because it is lit in the strip -- ONE chosen tab',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], strip: true, drawer: true, defaultValue: 'a' }, 620, 320, { open: true }],
    ['the drawer on the RIGHT, 45% of the Nav Bar wide',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], strip: true, drawer: true, drawerSide: 'right', drawerWidth: '45%', defaultValue: 'a' }, 620, 320, { open: true }],
    ['the four hamburger icons: three bars',
        { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], drawer: true, burgerIcon: 'bars', strip: false }, 300, 110],
    ['last bar short', { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], drawer: true, burgerIcon: 'short', strip: false }, 300, 110],
    ['three dots', { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], drawer: true, burgerIcon: 'dots', strip: false }, 300, 110],
    ['a grid', { cells: [{ kind: 'layout', value: 'logo', label: 'ACME', width: 110 }, { kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'c', label: 'Alarms' }], menuCells: [{ kind: 'tab', value: 'a', label: 'Overview' }, { kind: 'tab', value: 'b', label: 'Trends' }, { kind: 'tab', value: 'r', label: 'Reports' }, { kind: 'layout', value: 'prof', label: 'Profile' }], drawer: true, burgerIcon: 'grid', strip: false }, 300, 110],
];

withHarness({ mounts: { '/v': path.join(UI, 'dist') }, modules: ['/v/ui-library.js'], width: 1040, height: 1700 }, async ({ js, send, logs }) => {
    for (let i = 0; i < CASES.length; i++) {
        const [title, props, w, h, opt] = CASES[i];
        const o = Object.assign({ width: w, height: h }, opt && opt.design ? { design: true } : {});
        await js(`NexaTest.mount(${JSON.stringify('r' + i)}, "nexa-ui-navbar", ${JSON.stringify(props)}, ${JSON.stringify(o)})`);
        await js('NexaTest.settle()');
        await js(`(function () { var el = NexaTest.items[${JSON.stringify('r' + i)}].el;
            var c = document.createElement('p'); c.textContent = ${JSON.stringify((i + 1) + '. ' + title)};
            c.style.cssText = 'font:600 12px/1.4 sans-serif;margin:18px 0 5px;color:#525252';
            el.parentNode.insertBefore(c, el); return 1; })()`);
        if (opt && opt.open) {
            await js(`(function () { var w = NexaTest.wc(${JSON.stringify('r' + i)}); var b = w.renderRoot.querySelector('.burger'); if (b) b.click(); return 1; })()`);
            await js('NexaTest.settle()');
        }
    }

    // something in each layout cell and in the drawer's frame, or an empty frame proves little
    await js(`(function () {
        function fill(s) {
            var k = s.dataset.slot, b = document.createElement('span');
            var css = 'display:inline-flex;align-items:center;font:500 12px sans-serif;white-space:nowrap;box-sizing:border-box;';
            if (k === 'logo') { b.textContent = 'ACME'; b.style.cssText = css + 'font:700 14px sans-serif'; }
            else if (k === 'user') { b.textContent = 'AL'; b.style.cssText = css + 'width:26px;height:26px;border-radius:50%;background:#d0e2ff;color:#0043ce;justify-content:center;font-size:11px'; }
            else if (k === 'clock') { b.textContent = '14:32:07'; b.style.cssText = css + 'font-family:monospace;color:#525252'; }
            else if (k === 'search') { b.textContent = 'Search…'; b.style.cssText = css + 'width:100%;height:28px;padding:0 10px;border:1px solid #8d8d8d;border-radius:4px;color:#8d8d8d'; }
            else if (k === '@menu') {
                b.innerHTML = '<span style="display:flex;flex-direction:column;gap:10px;padding:14px 16px;width:100%;box-sizing:border-box">'
                    + '<span style="display:flex;align-items:center;gap:8px;font:400 13px sans-serif"><span style="width:9px;height:9px;border-radius:50%;background:#24a148"></span>Line 3 — Running</span>'
                    + '<span style="font:500 12px monospace;color:#525252">Shift B · 14:32:07</span>'
                    + '<span style="height:1px;background:#e0e0e0"></span>'
                    + '<span style="display:flex;align-items:center;height:34px;padding:0 12px;border:1px solid #8d8d8d;border-radius:4px;font:400 13px sans-serif">Settings</span>'
                    + '<span style="display:flex;align-items:center;height:34px;padding:0 12px;border:1px solid #8d8d8d;border-radius:4px;font:400 13px sans-serif">Sign out</span></span>';
                b.style.cssText = 'display:block;width:100%';
            } else { b.textContent = k; b.style.cssText = css + 'color:#525252'; }
            s.appendChild(b);
        }
        document.querySelectorAll('nx-c-nexa-ui-navbar').forEach(function (n) {
            if (!n.shadowRoot) return;
            n.shadowRoot.querySelectorAll('.cell-slot, .drawer-slot').forEach(fill);
        });
        return 1; })()`);
    await js('new Promise(function (r) { setTimeout(r, 400); })');

    for (const m of ['light', 'dark']) {
        await js(`document.documentElement.setAttribute("data-nexa-mode", "${m}"); NexaSDK.setTheme(null, "${m}"); 1`);
        await js('new Promise(function (r) { setTimeout(r, 400); })');
        await js('NexaTest.settle()');
        const img = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        fs.writeFileSync(SC + '/navbar-responsive-' + m + '.png', Buffer.from(img.result.data, 'base64'));
    }
    console.log('logs', logs.filter((x) => !/dev mode/.test(x)).slice(0, 8));
}).then(() => process.exit(0));
