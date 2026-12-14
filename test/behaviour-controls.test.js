'use strict';

// What the choice controls DO (the sibling of behaviour-fields.test.js): the test clicks and presses keys like an operator and reads what is written to the tag.
//   Checkbox / Switch : Space, readonly, disabled, indeterminate
//   Select            : multiple, clearable, custom item keys, disabled
//   Combobox          : allowCustomValue, openOnClick, disabled
//   Slider            : Home / End, step, the limits, decimals + unit, disabled
//   Date Time         : every output format, the clear button, readonly, disabled, UTC
// Each scenario is independent; all of them run, then the failures are listed together.
//
//   node test/behaviour-controls.test.js
//   node test/behaviour-controls.test.js --only "slider"

const path = require('path');
const assert = require('assert');
const { withHarness } = require('@kufayeka/node-red-nexa-dashboard/sdk/testkit');

const onlyAt = process.argv.indexOf('--only'), only = onlyAt !== -1 ? new RegExp(process.argv[onlyAt + 1] || '.', 'i') : null;
const TAG = '{sparkplug:Plant::Line1::Mixer::Speed}';

withHarness({
    mounts: { '/nexa-component-ui-library/vendor': path.join(__dirname, '..', 'dist') },
    modules: ['/nexa-component-ui-library/vendor/ui-library.js']
}, async ({ js, type, key, send, logs }) => {
    const settle = () => js('NexaTest.settle()');
    const q = (name, sel) => `NexaTest.wc(${JSON.stringify(name)}).renderRoot.querySelector(${JSON.stringify(sel)})`;
    const qa = (name, sel) => `NexaTest.wc(${JSON.stringify(name)}).renderRoot.querySelectorAll(${JSON.stringify(sel)})`;
    let seq = 0;

    const mount = async (id, props, size) => {
        const name = 'c' + (seq++);
        await js(`NexaTest.mount(${JSON.stringify(name)}, "nexa-ui-${id}", ${JSON.stringify(Object.assign({ outputValue: TAG }, props))}, { width: ${(size && size[0]) || 260}, height: ${(size && size[1]) || 48} })`);
        await settle();
        return name;
    };
    const writes = (name) => js(`NexaTest.item(${JSON.stringify(name)}).writes.map(function (w) { return w[1]; })`);
    const events = (name, kind) => js(`NexaTest.item(${JSON.stringify(name)}).events.filter(function (e) { return e[0] === ${JSON.stringify(kind)}; }).map(function (e) { return e[1]; })`);
    // A real mouse click in the middle of an element. Every mount adds a slot, so by the later scenarios the page is taller than the
    // window and the element has to be scrolled to. scrollIntoView({ block: "center" }) only centres what it CAN: an element inside the
    // last window-height of the page stays wherever the end of the scroll leaves it, which left the combobox a few pixels from the
    // bottom edge and its click never opened the list. One window of empty space below the slots means "centre" is always reachable,
    // so a click lands in the middle of the element whatever ran before it.
    const clickAt = async (expr) => {
        await js('(function () { if (!document.querySelector("[data-scroll-tail]")) { var t = document.createElement("div");'
            + ' t.setAttribute("data-scroll-tail", "1"); t.style.height = window.innerHeight + "px"; document.body.appendChild(t); } return 1; })()');
        const r = await js(`(function () { var e = ${expr}; e.scrollIntoView({ block: "center" }); var b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
        for (const t of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type: t, x: r.x, y: r.y, button: 'left', buttons: t === 'mousePressed' ? 1 : 0, clickCount: 1 });
        await settle();
    };
    const focus = async (expr) => { await js(`${expr}.focus()`); await settle(); };
    const isOpen = (name, sel) => js(`${q(name, sel)}.getAttribute("aria-expanded") === "true"`);

    const failures = [];
    let ran = 0;
    const scenario = async (title, fn) => {
        if (only && !only.test(title)) return;
        ran++;
        const mark = logs.length;
        try { await fn(); } catch (e) { failures.push({ title, why: String(e.message).split('\n').slice(0, 4).join(' | ') }); }
        for (const l of logs.slice(mark)) if (/^EXCEPTION|^console\.error/.test(l)) failures.push({ title, why: 'page error: ' + l.slice(0, 160) });
        logs.length = mark;
    };

    // ======================= Checkbox / Switch ===========================================================================================================================
    for (const id of ['checkbox', 'switch']) {
        const input = (n) => q(n, 'input');
        await scenario(`${id}: Space toggles it and writes`, async () => {
            const n = await mount(id, {});
            await focus(input(n)); await key(' ');
            assert.deepStrictEqual(await writes(n), [true]);
            await key(' ');
            assert.deepStrictEqual(await writes(n), [true, false]);
        });
        await scenario(`${id}: readonly refuses a click and Space`, async () => {
            const n = await mount(id, { readonly: true });
            await clickAt(input(n)); await focus(input(n)); await key(' ');
            assert.deepStrictEqual(await writes(n), [], 'a read-only control wrote');
        });
        await scenario(`${id}: disabled refuses a click`, async () => {
            const n = await mount(id, { disabled: true });
            await clickAt(q(n, 'label, .ctl, .sw') || input(n));
            assert.deepStrictEqual(await writes(n), [], 'a disabled control wrote');
        });
    }
    await scenario('checkbox: indeterminate shows the third state, and a click settles it to true', async () => {
        const n = await mount('checkbox', { indeterminate: true });
        assert.strictEqual(await js(`${q(n, 'input')}.indeterminate`), true, 'not shown as indeterminate');
        await clickAt(q(n, 'input'));
        assert.deepStrictEqual(await writes(n), [true]);
    });

    // ======================= Select ======================================================================================================================================
    await scenario('Select: multiple writes the list of picked values', async () => {
        const n = await mount('select', { multiple: true });
        await clickAt(q(n, '.trigger'));
        await clickAt(`${qa(n, '.opt')}[0]`);
        const after1 = await writes(n);
        if (await isOpen(n, '.trigger') === false) await clickAt(q(n, '.trigger'));
        await clickAt(`${qa(n, '.opt')}[1]`);
        const w = await writes(n);
        assert.deepStrictEqual(w[w.length - 1], ['a', 'b'], 'writes: ' + JSON.stringify(w) + ' (after the first pick: ' + JSON.stringify(after1) + ')');
    });

    await scenario('Select: clearable shows a clear button that empties the value', async () => {
        const n = await mount('select', { clearable: true, defaultValue: 'b' });
        assert.strictEqual(await js(`${q(n, '.val')}.textContent.trim()`), 'Option B', 'the default value is not shown');
        assert.ok(await js(`!!${q(n, '.clear, .tool, [aria-label="Clear"]')}`), 'no clear button');
        await clickAt(q(n, '.clear, .tool, [aria-label="Clear"]'));
        const w = await writes(n);
        assert.ok(w.length === 1 && (w[0] === '' || w[0] === null), 'writes: ' + JSON.stringify(w));
    });

    // itemValue / itemLabel are the fields to read from OPTIONS THAT COME FROM DATA (the Options-from-data input); the static list always has value + label
    await scenario('Select: options from data read the fields named in itemValue / itemLabel, and a pick writes that field', async () => {
        const n = await mount('select', { inputItems: TAG, itemValue: 'id', itemLabel: 'name' });
        await js(`NexaTest.setTag(${JSON.stringify(n)}, [{ id: 7, name: 'Line seven' }, { id: 8, name: 'Line eight' }], 'inputItems')`); await settle();
        await clickAt(q(n, '.trigger'));
        assert.deepStrictEqual(await js(`Array.prototype.map.call(${qa(n, '.opt')}, function (e) { return e.textContent.trim(); })`), ['Line seven', 'Line eight']);
        await clickAt(`${qa(n, '.opt')}[1]`);
        assert.deepStrictEqual(await writes(n), ['8'], 'a pick writes the value as text');
    });

    await scenario('Select: disabled does not open and writes nothing', async () => {
        const n = await mount('select', { disabled: true });
        await clickAt(q(n, '.trigger'));
        assert.strictEqual(await isOpen(n, '.trigger'), false, 'a disabled select opened');
        assert.deepStrictEqual(await writes(n), []);
    });

    // ======================= Combobox ====================================================================================================================================
    const OPTS = [{ value: 'p1', label: 'Pump 1' }, { value: 'p2', label: 'Pump 2' }, { value: 'v1', label: 'Valve 1' }];
    await scenario('Combobox: allowCustomValue keeps a typed text that is not in the list; off, it does not', async () => {
        const on = await mount('combobox', { options: OPTS, allowCustomValue: true });
        await focus(q(on, 'input')); await type('Pump 9'); await key('Enter'); await js(`${q(on, 'input')}.blur()`); await settle();
        const chOn = (await events(on, 'change')).map((e) => e.value);
        assert.ok(chOn.includes('Pump 9'), 'allowCustomValue on, nothing written for the typed text: ' + JSON.stringify(chOn));
        const off = await mount('combobox', { options: OPTS, allowCustomValue: false });
        await focus(q(off, 'input')); await type('Pump 9'); await key('Enter'); await js(`${q(off, 'input')}.blur()`); await settle();
        const chOff = (await events(off, 'change')).map((e) => e.value);
        assert.ok(!chOff.includes('Pump 9'), 'allowCustomValue off, but the typed text was taken: ' + JSON.stringify(chOff));
    });

    const comboOpen = (n) => js(`${q(n, 'input')}.getAttribute('aria-expanded') === 'true'`);
    await scenario('Combobox: openOnClick opens the list on a click; off, it waits for typing', async () => {
        const on = await mount('combobox', { options: OPTS, openOnClick: true });
        await clickAt(q(on, 'input'));
        assert.strictEqual(await comboOpen(on), true, 'the list did not open on a click');
        const off = await mount('combobox', { options: OPTS, openOnClick: false });
        await clickAt(q(off, 'input'));
        assert.strictEqual(await comboOpen(off), false, 'the list opened on a click although openOnClick is off');
        await type('Pu');
        assert.strictEqual(await comboOpen(off), true, 'typing did not open it');
    });

    await scenario('Combobox: disabled does not open and writes nothing', async () => {
        const n = await mount('combobox', { options: OPTS, disabled: true });
        await clickAt(q(n, 'input'));
        assert.strictEqual(await comboOpen(n), false, 'a disabled combobox opened');
        assert.strictEqual(await js(`${q(n, 'input')}.disabled`), true, 'its input is not disabled');
        assert.deepStrictEqual(await writes(n), []);
    });

    // ======================= Slider ======================================================================================================================================
    const thumb = (n) => q(n, '.thumb');
    await scenario('Slider: End goes to max and Home to min', async () => {
        const n = await mount('slider', { min: 0, max: 80, defaultValue: 40 });
        await focus(thumb(n)); await key('End');
        let w = await writes(n);
        assert.strictEqual(w[w.length - 1], 80, 'End: ' + JSON.stringify(w));
        await key('Home');
        w = await writes(n);
        assert.strictEqual(w[w.length - 1], 0, 'Home: ' + JSON.stringify(w));
    });

    await scenario('Slider: an arrow key moves by `step`, and never past max', async () => {
        const n = await mount('slider', { min: 0, max: 60, step: 20, defaultValue: 40 });
        await focus(thumb(n)); await key('ArrowRight');
        let w = await writes(n);
        assert.strictEqual(w[w.length - 1], 60, 'from 40 with step 20 and max 60: ' + JSON.stringify(w));
        await key('ArrowRight');
        w = await writes(n);
        assert.ok(w.every((v) => v <= 60), 'went past max: ' + JSON.stringify(w));
    });

    await scenario('Slider: decimals and unit are in the shown value', async () => {
        const n = await mount('slider', { defaultValue: 40, decimals: 1, unit: 'rpm', showValue: true });
        assert.strictEqual(await js(`${q(n, '.out')}.textContent.trim()`), '40.0 rpm');
        const off = await mount('slider', { defaultValue: 40, showValue: false });
        assert.ok(await js(`!${q(off, '.out')}`), 'a value is shown although showValue is off');
    });

    await scenario('Slider: disabled does not move', async () => {
        const n = await mount('slider', { disabled: true, defaultValue: 40 });
        await focus(thumb(n)); await key('ArrowRight'); await key('End');
        assert.deepStrictEqual(await writes(n), [], 'a disabled slider wrote');
    });

    // ======================= Date Time ===================================================================================================================================
    const ISO = '2026-12-12T08:30:00.000Z';
    const pickDay = async (n, day) => {
        await clickAt(q(n, '.input-field'));
        const idx = await js(`Array.prototype.findIndex.call(${qa(n, '.cal-day')}, function (b) { return b.textContent.trim() === ${JSON.stringify(String(day))}; })`);
        await clickAt(`${qa(n, '.cal-day')}[${idx}]`);
    };
    await scenario('Date Time: outputType gives the value in the chosen form (ISO, ms, seconds, formatted)', async () => {
        const base = { defaultValue: ISO, timezoneMode: 'utc', format: 'YYYY-MM-DD HH:mm:ss' };
        const out = {};
        for (const t of ['iso', 'timestamp-ms', 'timestamp-s', 'formatted']) {
            const n = await mount('datetime', Object.assign({ outputType: t }, base), [260, 48]);
            await pickDay(n, 15);
            const w = await writes(n);
            out[t] = w[w.length - 1];
        }
        assert.strictEqual(out.iso, '2026-12-15T08:30:00.000Z', 'iso: ' + JSON.stringify(out));
        assert.strictEqual(out['timestamp-ms'], Date.parse('2026-12-15T08:30:00.000Z'), 'timestamp-ms: ' + JSON.stringify(out));
        assert.strictEqual(out['timestamp-s'], Date.parse('2026-12-15T08:30:00.000Z') / 1000, 'timestamp-s: ' + JSON.stringify(out));
        assert.strictEqual(out.formatted, '2026-12-15 08:30:00', 'formatted: ' + JSON.stringify(out));
    });

    await scenario('Date Time: clearable shows a clear button that writes null', async () => {
        const n = await mount('datetime', { defaultValue: ISO, timezoneMode: 'utc', clearable: true });
        await clickAt(q(n, '.clear-btn'));
        assert.deepStrictEqual(await writes(n), [null]);
        assert.strictEqual(await js(`${q(n, '.input-field')}.value`), '', 'the field still shows the old date');
        const off = await mount('datetime', { defaultValue: ISO, timezoneMode: 'utc', clearable: false });
        assert.ok(await js(`!${q(off, '.clear-btn')}`), 'a clear button although clearable is off');
    });

    await scenario('Date Time: readonly and disabled do not open the calendar', async () => {
        for (const p of ['readonly', 'disabled']) {
            const n = await mount('datetime', { defaultValue: ISO, [p]: true });
            await clickAt(q(n, '.input-field'));
            assert.ok(await js(`!${q(n, '[popover]')}`), p + ': the calendar opened');
            assert.deepStrictEqual(await writes(n), []);
        }
    });

    await scenario('Date Range: clearable shows a clear button that empties both ends; readonly does not open', async () => {
        const n = await mount('daterange', { outputStart: TAG, outputEnd: TAG, defaultStart: '2026-12-01T00:00:00.000Z', defaultEnd: '2026-12-12T23:59:59.000Z', timezoneMode: 'utc', clearable: true }, [360, 48]);
        await clickAt(q(n, '.clear-btn'));
        const w = await writes(n);
        assert.ok(w.length >= 1 && w.every((v) => v === null || v === ''), 'writes: ' + JSON.stringify(w));
        assert.strictEqual(await js(`${qa(n, '.range-display-segment.placeholder')}.length`), 2, 'both ends show their placeholder after Clear (the default dates did not come back)');
        const ro = await mount('daterange', { defaultStart: '2026-12-01T00:00:00.000Z', defaultEnd: '2026-12-12T23:59:59.000Z', readonly: true }, [360, 48]);
        await clickAt(q(ro, '.range-display-segment'));
        assert.ok(await js(`!${q(ro, '[popover]')}`), 'a read-only range opened');
    });

    // ======================= report ======================================================================================================================================
    console.log(`${ran} scenarios, ${failures.length} failed`);
    for (const f of failures) console.log(`\n✘ ${f.title}\n    ${f.why}`);
    if (failures.length) { console.log('\nFAILED'); process.exitCode = 1; } else console.log('\nALL OK');
}).catch((e) => { console.error(e); process.exit(1); });
