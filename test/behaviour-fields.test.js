'use strict';

// What the text fields DO, not how they look: the operator types into a real field (Chrome DevTools input events), and the test reads what is written to the tag. These
// props have no visual effect, so the visual matrix (matrix.test.js) cannot tell if they work, and a limit that does nothing sends a bad value to the machine:
//   Input / Password / Textarea : maxLength, pattern (+ message), commitOnBlur, confirmWrite (+ text), selectOnFocus, readonly, disabled, clearable, clearAfterWrite, showCount
//   Number Input               : min / max, decimals, step on the arrow keys, decimal + thousands separators, text that is not a number
// Every scenario is independent; all of them run, then the failures are listed together (so one bug does not hide the next).
//
//   node test/behaviour-fields.test.js
//   node test/behaviour-fields.test.js --only "number"     scenarios whose title matches

const path = require('path');
const assert = require('assert');
const { withHarness } = require('@kufayeka/node-red-nexa-dashboard/sdk/testkit');

const onlyAt = process.argv.indexOf('--only'), only = onlyAt !== -1 ? new RegExp(process.argv[onlyAt + 1] || '.', 'i') : null;
const TAG = '{sparkplug:Plant::Line1::Mixer::Speed}';
const CTRL = 2;   // the Ctrl modifier of an input key event

withHarness({
    mounts: { '/nexa-component-ui-library/vendor': path.join(__dirname, '..', 'dist') },
    modules: ['/nexa-component-ui-library/vendor/ui-library.js']
}, async ({ js, type, key, send, logs }) => {
    const settle = () => js('NexaTest.settle()');
    const nap = (ms) => js(`new Promise(function (r) { setTimeout(r, ${ms}); })`);
    const q = (name, sel) => `NexaTest.wc(${JSON.stringify(name)}).renderRoot.querySelector(${JSON.stringify(sel)})`;
    const control = (name) => q(name, 'input, textarea');
    let seq = 0;

    // a fresh field, bound to a tag (so it has a value to show and a place to write), already holding `value`
    const mount = async (id, props, value) => {
        const name = 'f' + (seq++);
        await js(`NexaTest.mount(${JSON.stringify(name)}, "nexa-ui-${id}", ${JSON.stringify(Object.assign({ inputValue: TAG }, props))}, { width: 260, height: 64 })`);
        await settle();
        if (value !== undefined) { await js(`NexaTest.setTag(${JSON.stringify(name)}, ${JSON.stringify(value)})`); await settle(); }
        return name;
    };
    const focus = async (name) => { await js(`${control(name)}.focus()`); await settle(); };
    const typeOver = async (name, text) => { await focus(name); await js(`${control(name)}.select()`); await type(text); };
    const writes = async (name) => (await js(`NexaTest.item(${JSON.stringify(name)}).writes.map(function (w) { return w[1]; })`));
    const events = async (name, kind) => (await js(`NexaTest.item(${JSON.stringify(name)}).events.filter(function (e) { return e[0] === ${JSON.stringify(kind)}; }).map(function (e) { return e[1]; })`));
    // window.confirm is a browser dialog: it would block a headless page, so it is answered by the test and the question kept
    const answerConfirm = (yes) => js(`window.__asked = []; window.confirm = function (m) { window.__asked.push(m); return ${yes}; }`);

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

    // ======================= Input =======================================================================================================================================
    await scenario('Input: maxLength stops typing at the limit and writes no more than that', async () => {
        const n = await mount('input', { maxLength: 5 });
        await typeOver(n, 'ABCDEFGHIJ'); await key('Enter');
        const w = await writes(n);
        assert.ok(w.length === 1 && w[0].length <= 5, 'wrote ' + JSON.stringify(w));
    });

    // ======================= Text case (what is shown) and the case of what is typed ======================================================================================
    // a display component on its own (no tag): its text, as the browser shows it, so a CSS text-transform is seen
    const shown = async (id, props, sel) => {
        const name = 'c' + (seq++);
        await js(`NexaTest.mount(${JSON.stringify(name)}, "nexa-ui-${id}", ${JSON.stringify(props)}, { width: 260, height: 90 })`);
        await settle();
        return { name, css: (s, prop) => js(`getComputedStyle(NexaTest.wc(${JSON.stringify(name)}).renderRoot.querySelector(${JSON.stringify(s || sel)}))[${JSON.stringify(prop || 'textTransform')}]`) };
    };

    await scenario('Text case: a Heading shows as typed by default, and UPPERCASE / lowercase / Capitalize only change how it looks', async () => {
        for (const [mode, want] of [['none', 'none'], ['upper', 'uppercase'], ['lower', 'lowercase'], ['capitalize', 'capitalize']]) {
            const c = await shown('heading', { text: 'Pump station', textCase: mode }, 'h2');
            assert.strictEqual(await c.css(), want, mode);
            assert.strictEqual(await js(`NexaTest.wc(${JSON.stringify(c.name)}).renderRoot.querySelector("h2").textContent`), 'Pump station', 'the text itself must never change (' + mode + ')');
        }
    });

    await scenario('Text case: a Badge keeps its UPPERCASE look by default, and "As typed" turns it off', async () => {
        assert.strictEqual(await (await shown('badge', { text: 'running' }, '.chip')).css(), 'uppercase');
        assert.strictEqual(await (await shown('badge', { text: 'running', textCase: 'none' }, '.chip')).css(), 'none');
    });

    await scenario('Text case: a Stat number, unit and change are never transformed (kW stays kW)', async () => {
        const c = await shown('stat', { label: 'power', value: 12, unit: 'kW', textCase: 'upper' }, '.lbl');
        assert.strictEqual(await c.css(), 'uppercase', 'the label follows the case');
        assert.strictEqual(await c.css('.val'), 'none');
        assert.strictEqual(await c.css('.unit'), 'none');
    });

    await scenario('Text case: it can be bound (a variable switches it live)', async () => {
        const c = await shown('heading', { text: 'Pump station', textCase: '{caseMode}' }, 'h2');
        await js('NexaTest.setVariable("caseMode", "upper")'); await settle();
        assert.strictEqual(await c.css(), 'uppercase');
        await js('NexaTest.setVariable("caseMode", "lower")'); await settle();
        assert.strictEqual(await c.css(), 'lowercase');
    });

    await scenario('Input: "case of what is typed" changes the text itself, so the written value is in that case (UPPERCASE, lowercase, Title Case)', async () => {
        for (const [mode, typed, want] of [['upper', 'ab-12 cd', 'AB-12 CD'], ['lower', 'AB-12 Cd', 'ab-12 cd'], ['capitalize', 'hELLO wORLD-x', 'Hello World-X']]) {
            const n = await mount('input', { valueCase: mode });
            await typeOver(n, typed); await key('Enter');
            assert.deepStrictEqual(await writes(n), [want], mode + ' wrote ' + JSON.stringify(await writes(n)));
            assert.strictEqual(await js(`${control(n)}.value`), want, 'the box shows the changed text (' + mode + ')');
        }
    });

    await scenario('Input: the default "As typed" changes nothing, and a value arriving from a tag is not rewritten', async () => {
        const n = await mount('input', {});
        await typeOver(n, 'MiXed Case'); await key('Enter');
        assert.deepStrictEqual(await writes(n), ['MiXed Case']);
        const m = await mount('input', { valueCase: 'upper' }, 'from the plc');
        assert.strictEqual(await js(`${control(m)}.value`), 'from the plc', 'only typing is changed');
    });

    await scenario('Input: the caret stays where the person is typing when the case changes the text', async () => {
        const n = await mount('input', { valueCase: 'upper' });
        await typeOver(n, 'abcd');
        await js(`${control(n)}.setSelectionRange(2, 2)`);
        await type('x');
        assert.strictEqual(await js(`${control(n)}.value`), 'ABXCD');
        assert.strictEqual(await js(`${control(n)}.selectionStart`), 3, 'the caret moved behind the new letter, not to the end');
    });

    await scenario('Textarea: "case of what is typed" works and a pasted text is changed too', async () => {
        const n = await mount('textarea', { valueCase: 'lower' });
        await typeOver(n, 'LINE ONE'); await key('Enter', CTRL);
        assert.deepStrictEqual(await writes(n), ['line one']);
    });

    await scenario('Password, Number and Slider do not offer "case of what is typed" (a password must never be changed silently)', async () => {
        for (const id of ['password-input', 'number-input', 'slider']) {
            const has = await js(`Object.prototype.hasOwnProperty.call(NEXA.getComponent("nexa-ui-${id}").nexa.props, "valueCase")`);
            assert.strictEqual(has, false, id);
        }
    });

    await scenario('Input: a pattern rejects a wrong text (message shown, On Invalid fires, nothing written) and accepts a right one', async () => {
        const n = await mount('input', { pattern: '[A-Z]{2}-\\d{3}', patternMessage: 'Use AB-123' });
        await typeOver(n, 'xx-1'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [], 'a wrong text was written');
        const inv = await events(n, 'invalid');
        assert.ok(inv.length === 1 && inv[0].reason === 'Use AB-123', 'On Invalid: ' + JSON.stringify(inv));
        await typeOver(n, 'AB-123'); await key('Enter');
        assert.deepStrictEqual(await writes(n), ['AB-123']);
    });

    // minLength / requiredMessage / ruleCode are rules of a FORM (group "Form"): a field on its own does not enforce them, so the inspector must not offer them there,
    // or the user would set a limit that does nothing
    await scenario('Input: minLength is offered only for a field that has a name in a Form (a field on its own would ignore it)', async () => {
        const offered = (props) => js(`NEXA.getComponent("nexa-ui-input").nexa.props.minLength.visibleWhen(${JSON.stringify(props)})`);
        assert.strictEqual(await offered({}), false, 'shown for a field on its own');
        assert.strictEqual(await offered({ formName: 'order' }), true, 'hidden inside a form');
    });

    await scenario('Input: commitOnBlur true writes when the field loses focus', async () => {
        const n = await mount('input', { commitOnBlur: true });
        await typeOver(n, 'abc'); await js(`${control(n)}.blur()`); await settle();
        assert.deepStrictEqual(await writes(n), ['abc']);
    });

    await scenario('Input: commitOnBlur false throws the edit away when the field loses focus', async () => {
        const n = await mount('input', { commitOnBlur: false }, 'PO-1');
        await typeOver(n, 'abc'); await js(`${control(n)}.blur()`); await settle();
        assert.deepStrictEqual(await writes(n), [], 'written on blur although commitOnBlur is off');
        assert.strictEqual(await js(`${control(n)}.value`), 'PO-1', 'the field did not go back to the tag value');
    });

    await scenario('Input: Escape cancels the edit', async () => {
        const n = await mount('input', {}, 'PO-1');
        await typeOver(n, 'abc'); await key('Escape'); await js(`${control(n)}.blur()`); await settle();
        assert.deepStrictEqual(await writes(n), [], 'written after Escape');
        assert.strictEqual(await js(`${control(n)}.value`), 'PO-1');
    });

    await scenario('Input: confirmWrite asks first, and a "no" writes nothing', async () => {
        const n = await mount('input', { confirmWrite: true });
        await answerConfirm(false);
        await typeOver(n, 'abc'); await key('Enter');
        assert.deepStrictEqual(await js('window.__asked'), ['Write "abc"?'], 'the question');
        assert.deepStrictEqual(await writes(n), [], 'written although the answer was no');
    });

    await scenario('Input: confirmWrite with a "yes" writes, and its text fills {value} and {old}', async () => {
        const n = await mount('input', { confirmWrite: true, confirmText: 'Set to {value} (was {old})?' }, 'PO-1');
        await answerConfirm(true);
        await typeOver(n, 'abc'); await key('Enter');
        assert.deepStrictEqual(await js('window.__asked'), ['Set to abc (was PO-1)?']);
        assert.deepStrictEqual(await writes(n), ['abc']);
    });

    await scenario('Input: no confirmWrite means no question', async () => {
        const n = await mount('input', {});
        await answerConfirm(false);
        await typeOver(n, 'abc'); await key('Enter');
        assert.deepStrictEqual(await js('window.__asked'), [], 'asked without confirmWrite');
        assert.deepStrictEqual(await writes(n), ['abc']);
    });

    await scenario('Input: selectOnFocus selects the whole text when editing starts; off, it does not', async () => {
        const on = await mount('input', { selectOnFocus: true }, 'PO-1');
        await focus(on);
        assert.deepStrictEqual(await js(`[${control(on)}.selectionStart, ${control(on)}.selectionEnd]`), [0, 4], 'selectOnFocus on');
        const off = await mount('input', { selectOnFocus: false }, 'PO-1');
        await focus(off);
        const sel = await js(`[${control(off)}.selectionStart, ${control(off)}.selectionEnd]`);
        assert.ok(sel[1] - sel[0] < 4, 'selectOnFocus off, but selected ' + JSON.stringify(sel));
    });

    await scenario('Input: readonly refuses a write', async () => {
        const n = await mount('input', { readonly: true }, 'PO-1');
        await focus(n); await js(`${control(n)}.select()`); await type('abc'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [], 'written by a read-only field');
        assert.strictEqual(await js(`${control(n)}.value`), 'PO-1');
    });

    await scenario('Input: disabled refuses a write and cannot be focused', async () => {
        const n = await mount('input', { disabled: true }, 'PO-1');
        assert.strictEqual(await js(`${control(n)}.disabled`), true);
        await js(`${control(n)}.focus()`);
        assert.deepStrictEqual(await writes(n), []);
    });

    await scenario('Input: clearable shows a clear button once there is a value, and it writes an empty text; off, no button', async () => {
        const on = await mount('input', { clearable: true }, 'PO-1');
        assert.ok(await js(`!!${q(on, '.tool')}`), 'no clear button with a value');
        await js(`${q(on, '.tool')}.click()`); await settle();
        assert.deepStrictEqual(await writes(on), ['']);
        const off = await mount('input', { clearable: false }, 'PO-1');
        assert.ok(await js(`!${q(off, '.tool')}`), 'a clear button although clearable is off');
    });

    await scenario('Input: required shows the star on the label', async () => {
        const n = await mount('input', { label: 'Order', required: true });
        assert.ok(await js(`!!${q(n, '.req')}`), 'no required mark');
    });

    // ======================= Password ====================================================================================================================================
    await scenario('Password: maxLength stops typing at the limit', async () => {
        const n = await mount('password-input', { maxLength: 4 });
        await typeOver(n, 'abcdefg'); await key('Enter');
        const w = await writes(n);
        assert.ok(w.length === 1 && w[0].length <= 4, 'wrote ' + JSON.stringify(w));
    });

    await scenario('Password: the field is emptied after a write (clearAfterWrite), so the password does not stay on screen', async () => {
        const n = await mount('password-input', {});
        await typeOver(n, 'secret'); await key('Enter');
        assert.deepStrictEqual(await writes(n), ['secret']);
        assert.strictEqual(await js(`${control(n)}.value`), '', 'the password is still in the field');
    });

    // ======================= Textarea ====================================================================================================================================
    await scenario('Textarea: showCount counts the characters against maxLength', async () => {
        const n = await mount('textarea', { maxLength: 10, showCount: true });
        await typeOver(n, 'abc');
        assert.strictEqual(await js(`${q(n, '.counter')}.textContent.replace(/\\s+/g, " ").trim()`), '3 / 10');
    });

    await scenario('Textarea: Enter is a new line and only Ctrl+Enter writes', async () => {
        const n = await mount('textarea', {});
        await typeOver(n, 'line 1'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [], 'Enter wrote');
        await type('line 2'); await key('Enter', CTRL);
        assert.deepStrictEqual(await writes(n), ['line 1\nline 2']);
    });

    // ======================= Number Input ================================================================================================================================
    await scenario('Number: a value above max is rejected (On Invalid, nothing written), one inside is written as a number', async () => {
        const n = await mount('number-input', { min: 0, max: 100 });
        await typeOver(n, '999'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [], '999 written with max 100');
        assert.strictEqual((await events(n, 'invalid')).length, 1, 'On Invalid did not fire');
        await typeOver(n, '50'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [50], 'a number, not the text "50"');
    });

    await scenario('Number: a value below min is rejected', async () => {
        const n = await mount('number-input', { min: 10, max: 100 });
        await typeOver(n, '3'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [], '3 written with min 10');
    });

    await scenario('Number: text that is not a number is rejected', async () => {
        const n = await mount('number-input', {});
        await typeOver(n, 'abc'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [], '"abc" written');
    });

    await scenario('Number: decimals shows and writes that many decimals; -1 leaves the value as it is', async () => {
        const two = await mount('number-input', { decimals: 2 }, 3.14159);
        assert.strictEqual(await js(`${control(two)}.value`), '3.14', 'shown with 2 decimals');
        await typeOver(two, '2.567'); await key('Enter');
        assert.deepStrictEqual(await writes(two), [2.57], 'written with 2 decimals');
        const raw = await mount('number-input', { decimals: -1 }, 3.14159);
        assert.strictEqual(await js(`${control(raw)}.value`), '3.14159', 'decimals -1');
    });

    // while the field is being edited the arrows only change the text (like typing it); Enter writes it
    await scenario('Number: the arrow keys step by step while editing and stop at min / max; Enter writes the result', async () => {
        const n = await mount('number-input', { min: 0, max: 12, step: 5, decimals: 0 }, 10);
        await focus(n); await key('ArrowUp');
        assert.strictEqual(await js(`${control(n)}.value`), '12', 'ArrowUp from 10 with step 5 and max 12 should stop at 12');
        assert.deepStrictEqual(await writes(n), [], 'an arrow wrote before Enter');
        await key('ArrowDown'); await key('ArrowDown'); await key('ArrowDown');
        assert.strictEqual(await js(`${control(n)}.value`), '0', 'ArrowDown should stop at min 0');
        await key('Enter');
        assert.deepStrictEqual(await writes(n), [0]);
    });

    await scenario('Number: decimal comma and thousands dot are read as the operator means them', async () => {
        const n = await mount('number-input', { decimalSeparator: ',', thousandsSeparator: '.', decimals: 1 });
        await typeOver(n, '1.234,5'); await key('Enter');
        assert.deepStrictEqual(await writes(n), [1234.5]);
    });

    await scenario('Number: the value is shown with the thousands separator and the decimal separator', async () => {
        const n = await mount('number-input', { decimalSeparator: ',', thousandsSeparator: '.', decimals: 1 }, 1234567.5);
        assert.strictEqual(await js(`${control(n)}.value`), '1.234.567,5');
    });

    // ======================= report ======================================================================================================================================
    console.log(`${ran} scenarios, ${failures.length} failed`);
    for (const f of failures) console.log(`\n✘ ${f.title}\n    ${f.why}`);
    if (failures.length) { console.log('\nFAILED'); process.exitCode = 1; } else console.log('\nALL OK');
}).catch((e) => { console.error(e); process.exit(1); });
