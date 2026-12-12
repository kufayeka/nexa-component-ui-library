// Nexa UI — disclosure: components that show and hide parts of their content, each part a SLOT (a frame of the page, what you drop in it).
//   Accordion: sections under one another, each opened by its header (one at a time, or several).
//   Collapsible: one section that opens and closes.
//   Steps: numbered steps (a wizard); the current step's content shows under them.
// All three can take the height of what they show (capabilities.hug): set to Hug in a Column, opening a section pushes what is below it
// down. Set to Fixed (or in a free layout) they keep their box, and the open content shares it and scrolls.
import { html, css, nothing } from "../../nexa-sdk/nexa-component-sdk.js";
import { PREFIX, BASE_CSS, UIElement, part, sizeProp, paletteProp, disabledProp, icon, VALUE_IO, VALUE_EVENTS, ValueState, defineUI } from "./core.js";
import { CATEGORY_LAYOUT } from "./containers.js";

// the content's height is theirs: Hug in an auto layout (docs/SDK.md capabilities.hug)
const CAPS = { resizable: true, rotatable: false, flippable: false, lockable: true, hug: ["h"] };
const common = { category: CATEGORY_LAYOUT, capabilities: CAPS, css: "" };

/** The items of a list prop as { value, label, ...extra }: a value names a slot; an empty one comes from the label, else "<prefix>-n". */
function itemsOf(list, prefix, extra) {
    return (Array.isArray(list) ? list : []).map((t, i) => {
        const o = t !== null && typeof t === "object" ? t : { label: t };
        const label = o.label !== undefined && o.label !== "" ? String(o.label) : "";
        const value = o.value !== undefined && o.value !== null && String(o.value).trim() !== "" ? String(o.value).trim() : label ? label.trim() : prefix + "-" + (i + 1);
        return Object.assign({ value, label: label || value, disabled: !!o.disabled }, extra ? extra(o) : {});
    });
}

/** A value of the Accordion as the list of open sections: an array, or text with commas ("motor, pump"). */
function openList(v) {
    if (Array.isArray(v)) return v.map(String);
    if (v === null || v === undefined || v === "") return [];
    return String(v).split(",").map((s) => s.trim()).filter(Boolean);
}

const idOf = (v) => String(v).replace(/[^A-Za-z0-9_-]/g, "_");

// the shared look of a header row (Accordion, Collapsible): Carbon's accordion, a chevron that turns when it opens
const DISCLOSURE_CSS = css`
    .root { width: 100%; height: 100%; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .item { display: flex; flex-direction: column; min-height: 0; border-top: 1px solid var(--border, var(--bg-emph, #e0e0e0)); }
    .item:last-child { border-bottom: 1px solid var(--border, var(--bg-emph, #e0e0e0)); }
    .item.open { flex: 1 1 auto; }
    .head { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: var(--gap); width: 100%; min-height: var(--h);
        padding: 0 var(--px); cursor: pointer; color: var(--fg); font-size: var(--fs); }
    .head:hover { background: var(--bg-muted, #f4f4f4); }
    .head:focus-visible { outline: 2px solid var(--ring); outline-offset: -2px; }
    .head[aria-disabled="true"] { cursor: not-allowed; color: var(--fg-subtle, #a8a8a8); }
    .head .title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .chev { transition: transform var(--t) var(--ease); }
    .open > .head .chev { transform: rotate(180deg); }
    :host([data-chevron="start"]) .head { flex-direction: row-reverse; justify-content: flex-end; }
    :host([data-chevron="start"]) .head .title { flex: 1 1 auto; }
    /* the open content: its own height while the component hugs (the page gives it no height); a share of the box while it is fixed */
    .content { flex: 1 1 auto; min-height: 0; overflow: auto; position: relative; padding: 0; }
    .content .nx-slot { min-height: 100%; }
`;

// =================================================================================================
// Accordion
// =================================================================================================

export const accordion = defineUI({
    ...common,
    ...VALUE_IO,
    id: PREFIX + "accordion",
    label: "Accordion",
    icon: "fa fa-list-alt",
    size: { w: 360, h: 320 },
    help: "Sections under one another, each with its own content (a frame of the page: drop components into it on the canvas; click a header to open it). " +
        "Value = the open section's value (several: a list). Set its Height to Hug in a Column and opening a section pushes what is below it down.",
    properties: {
        sections: {
            type: "list", group: "Content", label: "Sections",
            default: [{ value: "motor", label: "Motor" }, { value: "pump", label: "Pump" }, { value: "valves", label: "Valves" }],
            help: "Each section's value names its content: renaming a value gives it a new (empty) content — the old one is kept, not shown, until the value comes back.",
            item: { fields: {
                value: { type: "string", label: "Value", default: "", bindable: false },
                label: { type: "string", label: "Label", default: "" },
                disabled: { type: "boolean", label: "Disabled", default: false }
            } }
        },
        multiple: { type: "boolean", group: "Content", label: "Several open at once", default: false,
            help: "Off: opening a section closes the one that was open." },
        defaultValue: { type: "string", group: "Content", label: "Open at first (its value)", default: "motor",
            help: "Empty: all closed. Several (with \"Several open at once\"): values separated by commas." },
        chevron: { type: "enum", group: "Style", label: "Arrow", default: "end", style: "segmented",
            options: [{ value: "end", label: "Right" }, { value: "start", label: "Left" }] },
        size: sizeProp(),
        colorPalette: paletteProp(),
        disabled: disabledProp()
    },
    slots: (p) => itemsOf(p.sections, "section").map((s) => ({ name: s.value, label: s.label })),
    events: VALUE_EVENTS,
    actions: {
        open: { label: "Open a section", params: { value: { type: "string", label: "The section's value" } } },
        close: { label: "Close a section", params: { value: { type: "string", label: "The section's value" } } },
        toggle: { label: "Open or close a section", params: { value: { type: "string", label: "The section's value" } } },
        closeAll: { label: "Close every section" }
    },
    editor: { interactive: [".head"] },
    parts: {
        item: part("A section", "item"),
        head: part("A section's header", "head"),
        content: part("A section's content", "content")
    },
    view: class extends UIElement {
        static styles = [BASE_CSS, DISCLOSURE_CSS];
        vs = new ValueState(this, { coerce: openList });
        // the canvas: the sections open while designing (not saved); the first open section of the props at first
        editorOpen = null;
        editorSeenDefault = "";

        get list() { return itemsOf(this.p.sections, "section"); }

        openNow() {
            if (this.isEditor) {
                // the sections "Open at first" names (or "Several open at once") changed in the inspector: the canvas follows at once;
                // before, they were read the first time only and a change showed after a reload
                const seen = JSON.stringify([this.p.defaultValue, !!this.p.multiple]);
                if (this.editorOpen === null || seen !== this.editorSeenDefault) this.editorOpen = openList(this.p.defaultValue).slice(0, this.p.multiple ? undefined : 1);
                this.editorSeenDefault = seen;
                return this.editorOpen;
            }
            return this.vs.value || [];
        }

        setOpen(next) {
            const list = this.p.multiple ? next : next.slice(-1);
            if (this.isEditor) { this.editorOpen = list; this.requestUpdate(); return; }
            // what is written: a list when several may be open, else the one value ("" for none) — the shape of the tag or variable it goes to
            this.vs.set(this.p.multiple ? list : (list[0] || ""));
        }

        toggleSection(value, force) {
            const s = this.list.find((x) => x.value === value);
            if (!s || s.disabled || this.p.disabled) return;
            const now = this.openNow();
            const isOpen = now.indexOf(value) !== -1;
            const want = force === undefined ? !isOpen : force;
            if (want === isOpen) return;
            this.setOpen(want ? now.concat([value]) : now.filter((v) => v !== value));
            if (want) this.slotShown(value);
        }

        // Logic actions
        open(params) { this.toggleSection(String(params && typeof params === "object" ? params.value : params), true); }
        close(params) { this.toggleSection(String(params && typeof params === "object" ? params.value : params), false); }
        toggle(params) { this.toggleSection(String(params && typeof params === "object" ? params.value : params)); }
        closeAll() { this.setOpen([]); }

        // the editor wants a section seen (something in it was picked in the Hierarchy)
        revealSlot(name) {
            const now = this.openNow();
            if (now.indexOf(name) === -1) { this.editorOpen = this.p.multiple ? now.concat([name]) : [name]; this.requestUpdate(); }
        }

        key(e, i) {
            const heads = Array.from(this.renderRoot.querySelectorAll(".head"));
            const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? heads.length - 1 : -1;
            if (to < 0 || to >= heads.length) return;
            heads[to].focus();
            e.preventDefault();
        }

        render() {
            const p = this.p, list = this.list, open = this.openNow();
            this.setAttribute("data-chevron", p.chevron === "start" ? "start" : "end");
            if (!list.length) return html`<div class="root" part="root"><div class="head">No sections</div></div>`;
            return html`<div class="root" part="root">${list.map((s, i) => {
                const isOpen = open.indexOf(s.value) !== -1;
                const off = s.disabled || p.disabled;
                return html`<div class="item ${isOpen ? "open" : ""}" part="item" data-value="${s.value}">
                    <button class="head" part="head" type="button" id="h-${idOf(s.value)}" aria-expanded="${isOpen}" aria-controls="c-${idOf(s.value)}"
                        aria-disabled="${off ? "true" : "false"}" data-value="${s.value}"
                        @click="${() => this.toggleSection(s.value)}" @keydown="${(e) => this.key(e, i)}">
                        <span class="title">${s.label}</span>${icon("chevron-down", "chev")}
                    </button>
                    ${isOpen ? html`<div class="content" part="content" role="region" id="c-${idOf(s.value)}" aria-labelledby="h-${idOf(s.value)}">${this.renderSlot(s.value)}</div>` : nothing}
                </div>`;
            })}</div>`;
        }
    }
});

// =================================================================================================
// Collapsible
// =================================================================================================

export const collapsible = defineUI({
    ...common,
    ...VALUE_IO,
    id: PREFIX + "collapsible", textCase: "none",
    label: "Collapsible",
    icon: "fa fa-caret-square-o-down",
    size: { w: 360, h: 200 },
    help: "One section with a header that opens and closes its content (a frame of the page). Value = open (true) or closed (false). " +
        "Set its Height to Hug in a Column and opening it pushes what is below it down.",
    properties: {
        label: { type: "string", group: "Content", label: "Header", default: "Details" },
        defaultValue: { type: "boolean", group: "Content", label: "Open at first", default: false },
        chevron: { type: "enum", group: "Style", label: "Arrow", default: "end", style: "segmented",
            options: [{ value: "end", label: "Right" }, { value: "start", label: "Left" }] },
        size: sizeProp(),
        colorPalette: paletteProp(),
        disabled: disabledProp()
    },
    slots: () => [{ name: "content", label: "Content" }],
    events: VALUE_EVENTS,
    actions: {
        open: { label: "Open" },
        close: { label: "Close" },
        toggle: { label: "Open or close" }
    },
    editor: { interactive: [".head"] },
    parts: {
        head: part("The header", "head"),
        content: part("The content", "content")
    },
    view: class extends UIElement {
        static styles = [BASE_CSS, DISCLOSURE_CSS];
        vs = new ValueState(this, { coerce: (v) => v === true || v === "true" || v === 1 || v === "1", kind: "boolean" });
        // the canvas: open while designing, so its content can be filled (not saved)
        editorIsOpen = true;
        editorSeenDefault = undefined;

        isOpen() {
            if (!this.isEditor) return !!this.vs.value;
            // "Open at first" changed in the inspector: the canvas shows it at once (before, the canvas stayed open whatever it said).
            // It starts open as before, so its content can be filled; a click on the header still opens and closes it.
            const want = this.p.defaultValue === true || this.p.defaultValue === "true";
            if (this.editorSeenDefault !== undefined && want !== this.editorSeenDefault) this.editorIsOpen = want;
            this.editorSeenDefault = want;
            return this.editorIsOpen;
        }

        setOpen(on) {
            if (this.p.disabled) return;
            if (this.isEditor) { this.editorIsOpen = on; if (on) this.slotShown("content"); this.requestUpdate(); return; }
            this.vs.set(!!on);
        }

        open() { this.setOpen(true); }
        close() { this.setOpen(false); }
        toggle() { this.setOpen(!this.isOpen()); }
        revealSlot() { if (!this.editorIsOpen) { this.editorIsOpen = true; this.requestUpdate(); } }

        render() {
            const p = this.p, on = this.isOpen();
            this.setAttribute("data-chevron", p.chevron === "start" ? "start" : "end");
            return html`<div class="root" part="root"><div class="item ${on ? "open" : ""}">
                <button class="head" part="head" type="button" id="h" aria-expanded="${on}" aria-controls="c" aria-disabled="${p.disabled ? "true" : "false"}"
                    @click="${() => this.toggle()}"><span class="title">${p.label || "Details"}</span>${icon("chevron-down", "chev")}</button>
                ${on ? html`<div class="content" part="content" role="region" id="c" aria-labelledby="h">${this.renderSlot("content")}</div>` : nothing}
            </div></div>`;
        }
    }
});

// =================================================================================================
// Steps
// =================================================================================================

const STEPS_CSS = css`
    .root { width: 100%; height: 100%; display: flex; flex-direction: column; gap: var(--gap); min-width: 0; min-height: 0; }
    .bar { display: flex; align-items: flex-start; gap: var(--gap); min-width: 0; }
    .step { all: unset; box-sizing: border-box; flex: 1 1 0; min-width: 0; display: flex; align-items: center; gap: var(--gap); padding: 4px 0;
        color: var(--fg-muted); cursor: default; }
    .step.go { cursor: pointer; }
    .step:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
    .dot { flex: 0 0 auto; width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
        border: 1px solid var(--fg-subtle, #a8a8a8); font-size: 12px; font-family: var(--mono); color: var(--fg-muted); background: var(--panel, #fff); }
    .done .dot { background: var(--cp-solid, #0f62fe); border-color: var(--cp-solid, #0f62fe); color: #fff; }
    .done .dot .icon svg { width: 14px; height: 14px; }
    .current .dot { border: 2px solid var(--cp-solid, #0f62fe); color: var(--fg); font-weight: 600; }
    .current { color: var(--fg); }
    .text { display: flex; flex-direction: column; min-width: 0; }
    .label { font-size: var(--fs); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .current .label { font-weight: 600; }
    .desc { font-size: var(--fs-label); color: var(--fg-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .line { flex: 1 1 16px; height: 1px; margin-top: 12px; background: var(--fg-subtle, #c6c6c6); }
    .line.done { background: var(--cp-solid, #0f62fe); }
    .content { flex: 1 1 auto; min-height: 0; overflow: auto; position: relative; }
    .content .nx-slot { min-height: 100%; }
    .vertical.root { flex-direction: row; }
    .vertical .bar { flex-direction: column; flex: 0 0 auto; max-width: 40%; }
    .vertical .line { display: none; }
`;

export const steps = defineUI({
    ...common,
    ...VALUE_IO,
    id: PREFIX + "steps",
    label: "Steps",
    icon: "fa fa-list-ol",
    size: { w: 560, h: 320 },
    help: "Numbered steps, a wizard: the current step's content (a frame of the page) shows under them; the steps before it are done. " +
        "Value = the current step's value. Next / Previous / Go to step from Logic (a Next button's click). Set its Height to Hug in a Column to follow its content.",
    properties: {
        steps: {
            type: "list", group: "Content", label: "Steps",
            default: [{ value: "order", label: "Order", description: "What to make" }, { value: "material", label: "Material", description: "What it takes" },
                { value: "check", label: "Check", description: "Before the start" }],
            help: "Each step's value names its content: renaming a value gives it a new (empty) content.",
            item: { fields: {
                value: { type: "string", label: "Value", default: "", bindable: false },
                label: { type: "string", label: "Label", default: "" },
                description: { type: "string", label: "Description", default: "" },
                disabled: { type: "boolean", label: "Disabled", default: false }
            } }
        },
        defaultValue: { type: "string", group: "Content", label: "Current at first (its value)", default: "order" },
        clickable: { type: "enum", group: "Content", label: "A click on a step", default: "previous",
            options: [{ value: "previous", label: "goes back to it (a step already done)" }, { value: "any", label: "goes to it" }, { value: "none", label: "does nothing (Logic only)" }] },
        orientation: { type: "enum", group: "Style", label: "Steps", default: "horizontal", style: "segmented",
            options: [{ value: "horizontal", label: "On top" }, { value: "vertical", label: "On the left" }] },
        size: sizeProp(),
        colorPalette: paletteProp(),
        disabled: disabledProp()
    },
    slots: (p) => itemsOf(p.steps, "step").map((s) => ({ name: s.value, label: s.label })),
    events: VALUE_EVENTS,
    actions: {
        next: { label: "Next step" },
        previous: { label: "Previous step" },
        goTo: { label: "Go to a step", params: { value: { type: "string", label: "The step's value" } } }
    },
    editor: { interactive: [".step"] },
    parts: {
        bar: part("The steps", "bar"),
        step: part("A step", "step"),
        content: part("The current step's content", "content")
    },
    view: class extends UIElement {
        static styles = [BASE_CSS, STEPS_CSS];
        vs = new ValueState(this, { coerce: (v) => (v === null || v === undefined ? v : String(v)) });
        editorValue = undefined;

        get list() { return itemsOf(this.p.steps, "step", (o) => ({ description: o.description ? String(o.description) : "" })); }

        currentIndex() {
            const list = this.list;
            const want = this.isEditor && this.editorValue !== undefined ? this.editorValue : this.vs.value;
            const i = list.findIndex((s) => s.value === want);
            return i !== -1 ? i : (list.length ? 0 : -1);
        }

        goTo(params) {
            const value = String(params && typeof params === "object" ? params.value : params);
            const s = this.list.find((x) => x.value === value);
            if (!s || s.disabled || this.p.disabled) return;
            if (this.isEditor) { this.editorValue = value; this.slotShown(value); this.requestUpdate(); return; }
            this.vs.set(value);
        }

        step(d) {
            const list = this.list;
            for (let i = this.currentIndex() + d; i >= 0 && i < list.length; i += d) {
                if (!list[i].disabled) { this.goTo(list[i].value); return; }
            }
        }

        next() { this.step(1); }
        previous() { this.step(-1); }
        revealSlot(name) { this.editorValue = name; this.requestUpdate(); }

        canClick(i, cur) {
            const c = this.p.clickable || "previous";
            if (this.isEditor) return true;     // the canvas: any step, to fill its content
            return c === "any" || (c === "previous" && i < cur);
        }

        render() {
            const p = this.p, list = this.list, cur = this.currentIndex();
            if (!list.length) return html`<div class="root" part="root">No steps</div>`;
            const s = list[cur];
            return html`<div class="root ${p.orientation === "vertical" ? "vertical" : ""}" part="root">
                <div class="bar" part="bar" role="list">${list.map((x, i) => {
                    const state = i < cur ? "done" : i === cur ? "current" : "next";
                    const go = this.canClick(i, cur) && !x.disabled && !p.disabled;
                    return html`${i ? html`<span class="line ${i <= cur ? "done" : ""}" aria-hidden="true"></span>` : nothing}
                        <button class="step ${state} ${go ? "go" : ""}" part="step" type="button" role="listitem" data-value="${x.value}"
                            aria-current="${i === cur ? "step" : "false"}" ?disabled="${!go}" @click="${() => go && this.goTo(x.value)}">
                            <span class="dot">${state === "done" ? icon("check") : i + 1}</span>
                            <span class="text"><span class="label">${x.label}</span>${x.description ? html`<span class="desc">${x.description}</span>` : nothing}</span>
                        </button>`;
                })}</div>
                <div class="content" part="content" role="region" aria-label="${s.label}">${this.renderSlot(s.value)}</div>
            </div>`;
        }
    }
});
