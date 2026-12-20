// Nexa UI — Menu: an IBM Carbon softened button that opens a nested dropdown menu in 4 layouts:
//   cascading (Classic Carbon flyout), tree (inline accordion tree with filter),
//   rich (Carbon icon tiles + descriptions + badges flyout), columns (Miller multi-pane).
// Items are a native nested `list` (`nested: true`, `children: [...]`) authored directly in the
// Inspector's Properties Tree, with per-parent `previewOpen` toggles for live Design-canvas preview.
import { html, css, nothing } from "../../nexa-sdk/nexa-component-sdk.js";
import {
    PREFIX, CATEGORY_FORM, BASE_CSS, UIElement, part,
    sizeProp, paletteProp, variantProp, radiusProp, disabledProp, iconProp, icon,
    VALUE_IO, VALUE_EVENTS, ValueState, defineUI
} from "./core.js";

const DEFAULT_ITEMS = [
    { id: "new", label: "New Screen", description: "Blank canvas or template", icon: "plus", shortcut: "Ctrl+N" },
    { id: "duplicate", label: "Duplicate", description: "Clone current screen", icon: "inbox", shortcut: "Ctrl+D" },
    { type: "separator" },
    {
        id: "export", label: "Export", description: "CSV, Excel, PDF or ZIP", icon: "external-link", badge: "3",
        children: [
            { type: "group", label: "Export Target" },
            {
                id: "format", label: "Data Format", description: "CSV, XLSX, JSON", icon: "inbox",
                children: [
                    { id: "csv", label: "CSV (UTF-8)" },
                    { id: "xlsx", label: "Excel (.xlsx)" },
                    { id: "json", label: "JSON (Pretty)" }
                ]
            },
            { id: "pdf", label: "Print / PDF", description: "A4 landscape snapshot", shortcut: "Ctrl+P" },
            { id: "zip", label: "Standalone ZIP", description: "HTML + runtime bundle" }
        ]
    },
    { id: "settings", label: "Settings", description: "Display & theme", icon: "settings" },
    { type: "separator" },
    { id: "delete", label: "Delete", description: "Remove permanently", icon: "x", danger: true }
];

const isSep = (it) => !!(it && (it.type === "separator" || it.separator));
const isGrp = (it) => !!(it && it.type === "group");
const isBranch = (it) => !!(it && Array.isArray(it.children) && it.children.length > 0);
const isSelectable = (it) => !!(it && !isSep(it) && !isGrp(it) && !it.disabled);

function normalizeNode(raw, idx) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw !== "object") return { id: String(raw), label: String(raw) };
    if (isSep(raw)) return { type: "separator" };
    if (isGrp(raw)) return { type: "group", label: String(raw.label || "") };
    const id = raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== ""
        ? String(raw.id).trim()
        : (raw.value !== undefined && raw.value !== null && String(raw.value).trim() !== ""
            ? String(raw.value).trim()
            : (raw.label ? String(raw.label).trim() : "item-" + (idx + 1)));
    const out = {
        id,
        label: raw.label !== undefined && raw.label !== "" ? String(raw.label) : id,
        description: raw.description ? String(raw.description) : "",
        icon: raw.icon ? String(raw.icon) : "",
        shortcut: raw.shortcut ? String(raw.shortcut) : "",
        badge: raw.badge !== undefined && raw.badge !== null && raw.badge !== "" ? String(raw.badge) : "",
        checked: !!raw.checked,
        danger: !!raw.danger,
        disabled: !!raw.disabled,
        previewOpen: !!raw.previewOpen,
        footer: !!raw.footer,
        data: raw.data
    };
    if (Array.isArray(raw.children) && raw.children.length) {
        out.children = raw.children.map((c, j) => normalizeNode(c, j)).filter(Boolean);
    }
    return out;
}

function buildTree(rawList) {
    return (Array.isArray(rawList) ? rawList : []).map((r, i) => normalizeNode(r, i)).filter(Boolean);
}

function countLeaves(list) {
    let n = 0;
    (list || []).forEach((it) => { if (it && !isSep(it) && !isGrp(it)) n++; });
    return n;
}

function filterTree(items, query) {
    const q = (query || "").trim().toLowerCase();
    if (!q) return items || [];
    const out = [];
    (items || []).forEach((it) => {
        if (!it || isSep(it) || isGrp(it)) return;
        const selfMatch = it.label.toLowerCase().includes(q) || (it.description && it.description.toLowerCase().includes(q));
        if (isBranch(it)) {
            const kids = filterTree(it.children, q);
            if (selfMatch || kids.length) out.push(Object.assign({}, it, { children: selfMatch && !kids.length ? it.children : kids }));
        } else if (selfMatch) {
            out.push(it);
        }
    });
    return out;
}

/** Collect all parent ids with `previewOpen: true` (for Design canvas preview). */
function previewStateOf(items) {
    const expanded = new Set();
    let deepestPath = [];
    const walk = (list, trail) => {
        (list || []).forEach((it) => {
            if (!isBranch(it)) return;
            const nextTrail = trail.concat([it.id]);
            if (it.previewOpen) {
                nextTrail.forEach((id) => expanded.add(id));
                if (nextTrail.length > deepestPath.length) deepestPath = nextTrail;
            }
            walk(it.children, nextTrail);
        });
    };
    walk(items, []);
    return { any: expanded.size > 0, expanded, path: deepestPath };
}

// =================================================================================================
// IBM Carbon softened Menu styles (matching form.js Button & Select tokens)
// =================================================================================================

const MENU_CSS = css`
    :host { overflow: visible; }
    .root { position: relative; display: inline-flex; width: 100%; height: 100%; align-items: stretch; }
    .trig {
        all: unset; box-sizing: border-box; width: 100%; height: 100%; min-height: var(--h);
        display: inline-flex; align-items: center; justify-content: space-between; gap: var(--gap);
        padding: 0 var(--px); border-radius: var(--r); border: 1px solid transparent;
        font: inherit; font-weight: 500; letter-spacing: 0.16px;
        cursor: pointer; user-select: none; -webkit-user-select: none; white-space: nowrap;
        transition: background-color var(--t) var(--ease), border-color var(--t) var(--ease), color var(--t) var(--ease), box-shadow var(--t) var(--ease);
    }
    .trig-lead { display: inline-flex; align-items: center; gap: var(--gap); min-width: 0; flex: 1 1 auto; }
    .trig-lbl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .trig:focus-visible { outline: none; border-color: var(--ring); box-shadow: inset 0 0 0 1px var(--ring), inset 0 0 0 2px var(--bg); }
    .trig:disabled { cursor: not-allowed; background: var(--bg-emph) !important; color: var(--fg-subtle) !important; border-color: transparent !important; }
    .caret { display: inline-flex; flex: 0 0 auto; width: 14px; height: 14px; transition: transform var(--t) var(--ease); }
    .trig[aria-expanded="true"] .caret { transform: rotate(180deg); }

    /* Trigger button variants — identical to nexa-ui-button (IBM Carbon) */
    :host([data-variant="solid"]) .trig { background: var(--cp-solid); color: var(--cp-contrast); }
    :host([data-variant="solid"]) .trig:hover:not(:disabled) { background: color-mix(in srgb, var(--cp-solid) 88%, #000); }
    :host([data-variant="solid"]) .trig:active:not(:disabled) { background: var(--cp-800); }

    :host([data-variant="secondary"]) .trig { background: var(--nexa-colors-gray-700, #393939); color: var(--nexa-colors-white, #fff); }
    :host([data-variant="secondary"]) .trig:hover:not(:disabled) { background: var(--nexa-colors-gray-600, #525252); }

    :host([data-variant="outline"]) .trig { background: var(--bg-subtle); color: var(--fg); border-color: var(--bd-strong, var(--bd)); }
    :host([data-variant="outline"]) .trig:hover:not(:disabled) { background: var(--bg-muted); }
    :host([data-variant="outline"]) .trig[aria-expanded="true"] { border-color: var(--cp-solid); box-shadow: inset 0 0 0 1px var(--cp-solid); }

    :host([data-variant="subtle"]) .trig { background: var(--cp-subtle); color: var(--cp-fg); }
    :host([data-variant="subtle"]) .trig:hover:not(:disabled) { background: var(--cp-muted); }

    :host([data-variant="ghost"]) .trig { background: transparent; color: var(--cp-fg); }
    :host([data-variant="ghost"]) .trig:hover:not(:disabled) { background: var(--bg-muted); }

    /* Popover container */
    .pop { position: absolute; z-index: 40; top: calc(100% + 2px); left: 0; }
    .pop.end { left: auto; right: 0; }
    .pop.top { top: auto; bottom: calc(100% + 2px); }

    /* Shared Carbon menu primitives */
    .sep { height: 1px; background: var(--bd); margin: 4px 0; }
    .grp { padding: 6px 14px 3px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.32px; color: var(--fg-muted); user-select: none; }
    .ico { flex: 0 0 16px; width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center; color: var(--fg-muted); }
    .ico svg, .caret svg, .sub-ico svg, .rich-ico svg, .search svg { width: 14px; height: 14px; }
    .check-ico { color: var(--cp-solid); }
    .lbl { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
    .kbd { flex: 0 0 auto; font-family: var(--mono); font-size: 10.5px; color: var(--fg-muted); margin-left: 12px; }
    .sub-ico { flex: 0 0 auto; display: inline-flex; color: var(--fg-muted); margin-left: 4px; }
    .pill { flex: 0 0 auto; font-family: var(--mono); font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 10px; background: var(--bg-emph); color: var(--fg); }
    .empty { padding: 14px 12px; font-size: 12px; color: var(--fg-subtle); text-align: center; }

    /* Variant 1: Classic Carbon Cascading */
    .wrap { position: relative; }
    .panel {
        min-width: 216px; background: var(--bg-subtle); border: 1px solid var(--bd);
        border-radius: var(--r); box-shadow: 0 2px 6px color-mix(in srgb, var(--fg) 22%, transparent);
        padding: 4px 0;
    }
    .subpanel { position: absolute; top: -5px; left: calc(100% - 1px); z-index: 41; }
    .pop.end .subpanel { left: auto; right: calc(100% - 1px); }
    .row {
        all: unset; box-sizing: border-box; position: relative;
        display: flex; align-items: center; gap: 8px; width: 100%; min-height: 32px; padding: 0 14px;
        font-size: 13px; letter-spacing: 0.16px; color: var(--fg-muted); cursor: pointer;
        transition: background-color var(--t) var(--ease), color var(--t) var(--ease);
    }
    .panel > .wrap + .wrap > .row::before { content: ""; position: absolute; left: 14px; right: 14px; top: 0; height: 1px; background: var(--bd); opacity: 0.5; }
    .row:hover:not(:disabled), .row.hover:not(:disabled) { background: var(--bg-muted); color: var(--fg); }
    .row:hover::before, .wrap:has(> .row:hover) + .wrap > .row::before,
    .row.on::before, .wrap:has(> .row.on) + .wrap > .row::before { background: transparent; }
    .row.on { background: var(--bg-emph); color: var(--fg); box-shadow: inset 3px 0 0 var(--cp-solid); font-weight: 600; }
    .row.on .ico, .row.on .sub-ico { color: var(--cp-solid); }
    .row.danger { color: var(--nexa-colors-red-600, #da1e28); }
    .row.danger .ico { color: var(--nexa-colors-red-600, #da1e28); }
    .row.danger:hover:not(:disabled) { background: var(--nexa-colors-red-600, #da1e28); color: var(--nexa-colors-white, #fff); }
    .row.danger:hover:not(:disabled) .ico, .row.danger:hover:not(:disabled) .kbd { color: var(--nexa-colors-white, #fff); }
    .row:disabled { color: var(--fg-subtle); opacity: 0.5; cursor: not-allowed; }

    /* Variant 4: Rich Cascading */
    .rich-panel { min-width: 240px; padding: 4px; border-radius: var(--r); }
    .rich-panel .subpanel { top: -5px; left: calc(100% + 4px); }
    .pop.end .rich-panel .subpanel { left: auto; right: calc(100% + 4px); }
    .rich-row {
        all: unset; box-sizing: border-box;
        display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 10px;
        border-radius: var(--r); color: var(--fg); cursor: pointer;
        transition: background-color var(--t) var(--ease);
    }
    .rich-panel .wrap + .wrap { margin-top: 1px; }
    .rich-ico {
        flex: 0 0 26px; width: 26px; height: 26px; border-radius: var(--r);
        background: var(--panel); border: 1px solid var(--bd); color: var(--fg-muted);
        display: inline-flex; align-items: center; justify-content: center;
    }
    .rich-txt { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
    .rich-ttl { font-size: 13px; font-weight: 600; line-height: 1.25; display: flex; align-items: center; gap: 6px; }
    .rich-desc { font-size: 11px; color: var(--fg-muted); line-height: 1.3; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kbd-pill { flex: 0 0 auto; font-family: var(--mono); font-size: 10px; color: var(--fg-muted); background: var(--panel); border: 1px solid var(--bd); padding: 1px 5px; border-radius: 3px; }
    .rich-row:hover:not(:disabled), .rich-row.hover:not(:disabled) { background: var(--bg-muted); }
    .rich-row.on { background: var(--bg-emph); box-shadow: inset 3px 0 0 var(--cp-solid); }
    .rich-row.on .rich-ico { background: var(--cp-solid); border-color: var(--cp-solid); color: var(--cp-contrast); }
    .rich-row.on .rich-ttl, .rich-row.on .sub-ico { color: var(--fg); }
    .rich-row.danger .rich-ico { background: color-mix(in srgb, var(--nexa-colors-red-600, #da1e28) 12%, transparent); border-color: transparent; color: var(--nexa-colors-red-600, #da1e28); }
    .rich-row.danger .rich-ttl { color: var(--nexa-colors-red-600, #da1e28); }
    .rich-row.danger:hover:not(:disabled) { background: var(--nexa-colors-red-600, #da1e28); }
    .rich-row.danger:hover:not(:disabled) .rich-ttl, .rich-row.danger:hover:not(:disabled) .rich-desc { color: var(--nexa-colors-white, #fff); }
    .rich-row.danger:hover:not(:disabled) .rich-ico { background: color-mix(in srgb, var(--nexa-colors-white, #fff) 22%, transparent); color: var(--nexa-colors-white, #fff); }
    .rich-row:disabled { opacity: 0.45; cursor: not-allowed; }

    /* Variant 3: Inline Accordion Tree */
    .tree-card {
        width: 284px; background: var(--bg-subtle); border: 1px solid var(--bd);
        border-radius: var(--r); box-shadow: 0 2px 6px color-mix(in srgb, var(--fg) 22%, transparent);
        overflow: hidden;
    }
    .search { display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border-bottom: 1px solid var(--bd-strong, var(--bd)); background: var(--panel); color: var(--fg-muted); }
    .search:focus-within { box-shadow: inset 0 0 0 2px var(--ring); }
    .search input { all: unset; flex: 1 1 auto; min-width: 0; font-size: 12.5px; color: var(--fg); }
    .tree-body { padding: 4px 0; max-height: 320px; overflow-y: auto; overscroll-behavior: contain; }
    .tree-row {
        all: unset; box-sizing: border-box;
        display: flex; align-items: center; gap: 7px; width: 100%; height: 32px; padding: 0 12px;
        font-size: 13px; color: var(--fg-muted); cursor: pointer;
        transition: background-color var(--t) var(--ease), color var(--t) var(--ease);
    }
    .tree-row:hover:not(:disabled), .tree-row.hover:not(:disabled) { background: var(--bg-muted); color: var(--fg); }
    .tree-row.branch-open { font-weight: 600; color: var(--fg); }
    .tree-row.on { background: var(--bg-emph); color: var(--fg); box-shadow: inset 3px 0 0 var(--cp-solid); font-weight: 600; }
    .tree-row.on .ico { color: var(--cp-solid); }
    .tree-row.danger { color: var(--nexa-colors-red-600, #da1e28); }
    .tree-row.danger .ico { color: var(--nexa-colors-red-600, #da1e28); }
    .tree-row.danger:hover:not(:disabled) { background: var(--nexa-colors-red-600, #da1e28); color: var(--nexa-colors-white, #fff); }
    .tree-row.danger:hover:not(:disabled) .ico { color: var(--nexa-colors-white, #fff); }
    .tree-row:disabled { color: var(--fg-subtle); opacity: 0.5; cursor: not-allowed; }
    .tree-car { flex: 0 0 12px; width: 12px; display: inline-flex; align-items: center; justify-content: center; color: var(--fg-muted); }
    .tree-car svg { width: 11px; height: 11px; transition: transform var(--t) var(--ease); }
    .tree-row.branch-open .tree-car svg { transform: rotate(90deg); }
    .cnt { flex: 0 0 auto; font-family: var(--mono); font-size: 10px; color: var(--fg-muted); background: var(--panel); border: 1px solid var(--bd); padding: 0 5px; border-radius: 9px; }
    .tree-kids { margin-left: 16px; padding-left: 4px; border-left: 1px solid var(--bd); }

    /* Variant 5: Miller Columns */
    .cols-card {
        background: var(--bg-subtle); border: 1px solid var(--bd); border-radius: var(--r);
        box-shadow: 0 2px 6px color-mix(in srgb, var(--fg) 22%, transparent);
        overflow: hidden; min-width: 212px;
    }
    .cols-bar { display: flex; align-items: center; gap: 6px; padding: 7px 12px; background: var(--panel); border-bottom: 1px solid var(--bd); font-size: 11.5px; color: var(--fg-muted); white-space: nowrap; }
    .cols-bar b { color: var(--fg); font-weight: 600; }
    .cols-crumb { all: unset; cursor: pointer; color: var(--cp-fg); }
    .cols-crumb:hover { text-decoration: underline; }
    .cols-grid { display: grid; grid-template-columns: repeat(var(--cols, 1), minmax(186px, 210px)); min-height: 192px; max-height: 320px; }
    .col { padding: 4px 0; border-right: 1px solid var(--bd); overflow-y: auto; overscroll-behavior: contain; }
    .col:last-child { border-right: none; }
    .col-head { padding: 4px 12px 6px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.32px; color: var(--fg-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cols-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 12px; border-top: 1px solid var(--bd); background: var(--panel); font-family: var(--mono); font-size: 10px; color: var(--fg-muted); white-space: nowrap; }
`;

export const menu = defineUI({
    ...VALUE_IO,
    id: PREFIX + "menu",
    label: "Menu",
    category: CATEGORY_FORM,
    icon: "fa fa-bars",
    size: { w: 160, h: 40 },
    version: 1,
    capabilities: { resizable: true, rotatable: false, flippable: false, lockable: true },
    help: "An IBM Carbon button that opens a nested dropdown menu. Choose from 4 layouts (Cascading flyout, Accordion tree, Rich cascading, or Miller columns). Author nested items directly in the Inspector's Menu items tree, and toggle Preview open on the menu or any parent item to inspect it live on the canvas.",
    textCase: "none",
    properties: {
        label: { type: "string", default: "Actions", group: "Content", label: "Button label" },
        icon: iconProp("Button icon", "", "Content"),
        showCaret: { type: "boolean", default: true, group: "Content", label: "Show dropdown arrow" },
        previewOpen: {
            type: "boolean", default: false, group: "Content", label: "Preview open (editor)",
            help: "Shows the menu open on the Design canvas while editing (ignored on deployed pages)."
        },
        items: {
            type: "list", nested: true, group: "Content", label: "Menu items", noun: "item",
            default: DEFAULT_ITEMS,
            itemLabel: (it, i) => isSep(it) ? "─── Separator ───" : (isGrp(it) ? "[Group] " + (it.label || "Group") : (it.label || it.id || "Item " + (i + 1))),
            help: "Nested menu tree. Click + on any item row to add child items, or drag items onto another item to nest.",
            item: {
                nested: true,
                create: (list) => ({ id: "item-" + ((list ? list.length : 0) + 1), label: "New Item" }),
                fields: {
                    type: {
                        type: "enum", label: "Row type", default: "item", style: "segmented",
                        options: [{ value: "item", label: "Item" }, { value: "group", label: "Group" }, { value: "separator", label: "Separator" }]
                    },
                    label: { type: "string", label: "Label", default: "", visibleWhen: (it) => !isSep(it) },
                    id: { type: "string", label: "ID (value)", default: "", visibleWhen: (it) => !isSep(it) && !isGrp(it) },
                    previewOpen: {
                        type: "boolean", label: "Preview open (editor)", default: false,
                        visibleWhen: (it) => isBranch(it),
                        help: "Opens this parent submenu on the Design canvas while editing (ignored on deployed pages)."
                    },
                    description: { type: "string", label: "Description (Rich layout)", default: "", visibleWhen: (it) => !isSep(it) && !isGrp(it) },
                    icon: Object.assign(iconProp("Icon", "", "Content"), { visibleWhen: (it) => !isSep(it) && !isGrp(it) }),
                    shortcut: { type: "string", label: "Shortcut", default: "", visibleWhen: (it) => !isSep(it) && !isGrp(it) },
                    badge: { type: "string", label: "Badge", default: "", visibleWhen: (it) => !isSep(it) && !isGrp(it) },
                    danger: { type: "boolean", label: "Danger (red)", default: false, visibleWhen: (it) => !isSep(it) && !isGrp(it) },
                    disabled: { type: "boolean", label: "Disabled", default: false, visibleWhen: (it) => !isSep(it) && !isGrp(it) }
                }
            }
        },
        menuStyle: {
            type: "enum", default: "cascading", group: "Style", label: "Menu layout",
            options: [
                { value: "cascading", label: "Cascading flyout" },
                { value: "tree", label: "Accordion tree" },
                { value: "rich", label: "Rich cascading" },
                { value: "columns", label: "Miller columns" }
            ]
        },
        placement: {
            type: "enum", default: "bottom-start", group: "Style", label: "Placement",
            options: [
                { value: "bottom-start", label: "Bottom left" },
                { value: "bottom-end", label: "Bottom right" },
                { value: "top-start", label: "Top left" },
                { value: "top-end", label: "Top right" }
            ]
        },
        variant: variantProp([
            { value: "outline", label: "Outline" },
            { value: "solid", label: "Primary" },
            { value: "secondary", label: "Secondary" },
            { value: "subtle", label: "Subtle" },
            { value: "ghost", label: "Ghost" }
        ], "outline"),
        size: sizeProp(),
        colorPalette: paletteProp(),
        radius: radiusProp(),
        searchable: { type: "boolean", default: true, group: "Behaviour", label: "Show search filter", visibleWhen: (p) => p.menuStyle === "tree" },
        searchPlaceholder: { type: "string", default: "Filter menu items...", group: "Behaviour", label: "Search placeholder", visibleWhen: (p) => p.menuStyle === "tree" && p.searchable !== false },
        closeOnSelect: { type: "boolean", default: true, group: "Behaviour", label: "Close on select" },
        disabled: disabledProp()
    },
    inputs: {
        ...VALUE_IO.inputs,
        items: { type: "any", label: "Menu items from data (overrides the tree)", help: "Array of nested { id, label, description, icon, shortcut, badge, danger, disabled, children: [...] } objects." }
    },
    events: {
        ...VALUE_EVENTS,
        select: { label: "On Select", help: "A leaf menu item was clicked or chosen.", payload: { id: "string", label: "string", path: "array", item: "object" } },
        open: { label: "On Open", help: "The menu opened." },
        close: { label: "On Close", help: "The menu closed." }
    },
    actions: {
        openMenu: { label: "Open menu" },
        closeMenu: { label: "Close menu" },
        toggleMenu: { label: "Toggle menu" }
    },
    parts: {
        root: part("Root", "root"),
        trigger: part("Trigger button", "trigger"),
        popover: part("Menu panel", "popover"),
        item: part("Menu item", "item")
    },
    view: class extends UIElement {
        static styles = [BASE_CSS, MENU_CSS];
        static properties = {
            _open: { state: true },
            _activePath: { state: true },
            _focusCol: { state: true },
            _focusId: { state: true },
            _expanded: { state: true },
            _query: { state: true }
        };

        constructor() {
            super();
            this.vs = new ValueState(this);
            this._open = false;
            this._activePath = [];
            this._focusCol = 0;
            this._focusId = null;
            this._expanded = new Set();
            this._query = "";
            this._hoverCancel = null;
        }

        connectedCallback() {
            super.connectedCallback();
            this.listen(document, "pointerdown", (e) => {
                if (!this._open) return;
                const path = e.composedPath ? e.composedPath() : [];
                if (path.includes(this)) return;
                this._setOpen(false);
            }, true);
            this.listen(document, "keydown", (e) => {
                if (!this._open) return;
                if (e.key === "Escape") { e.preventDefault(); this._setOpen(false); }
            }, true);
        }

        _tree() {
            const fromData = this.status("items").bound ? this.in.items : null;
            const raw = Array.isArray(fromData) ? fromData : this.p.items;
            return buildTree(raw);
        }

        _setOpen(next) {
            if (this.p.disabled && next) return;
            const want = !!next;
            if (want === this._open) return;
            this._open = want;
            if (want) {
                this._activePath = [];
                this._focusCol = 0;
                this._focusId = null;
                this._query = "";
            }
            this.lift(want);
            this.fire(want ? "open" : "close");
        }

        openMenu() { this._setOpen(true); }
        closeMenu() { this._setOpen(false); }
        toggleMenu() { this._setOpen(!this._open); }

        _select(it, path) {
            if (!isSelectable(it)) return;
            const ids = path.map((x) => x.id);
            this.vs.set(it.id, { id: it.id, label: it.label, path: ids, item: it });
            this.fire("select", { id: it.id, label: it.label, path: ids, item: it });
            if (this.p.closeOnSelect !== false) this._setOpen(false);
        }

        _openBranch(depth, it) {
            const next = this._activePath.slice(0, depth);
            if (it && isBranch(it) && !it.disabled) next.push(it.id);
            this._activePath = next;
        }

        _scheduleHover(depth, it) {
            if (this._hoverCancel) { this._hoverCancel(); this._hoverCancel = null; }
            this._hoverCancel = this.after(70, () => {
                this._hoverCancel = null;
                this._focusCol = depth;
                this._focusId = it ? it.id : null;
                if (it && isBranch(it) && !it.disabled) this._openBranch(depth, it);
                else if (this._activePath.length > depth) this._activePath = this._activePath.slice(0, depth);
            });
        }

        _toggleBranch(id) {
            const next = new Set(this._expanded);
            if (next.has(id)) next.delete(id); else next.add(id);
            this._expanded = next;
        }

        _levels(tree, activePath) {
            const levels = [{ title: this.p.label || "Menu", parent: null, items: tree }];
            let cur = tree;
            for (const id of activePath) {
                const found = (cur || []).find((x) => x && x.id === id);
                if (!found || !isBranch(found)) break;
                levels.push({ title: found.label, parent: found, items: found.children });
                cur = found.children;
            }
            return levels;
        }

        _renderCascading(items, depth, ancestors, activePath) {
            const activeId = activePath[depth];
            const val = this.vs.value;
            return html`
                <div class="panel ${depth > 0 ? "subpanel" : ""}" part="${depth === 0 ? "popover" : "subpanel"}" role="menu" data-depth="${depth}">
                    ${(items || []).map((it) => {
                        if (isSep(it)) return html`<div class="sep" role="separator"></div>`;
                        if (isGrp(it)) return html`<div class="grp">${it.label}</div>`;
                        const branch = isBranch(it);
                        const active = branch && activeId === it.id;
                        const checked = !branch && (it.checked || (val !== undefined && val !== "" && val === it.id));
                        const path = ancestors.concat([it]);
                        return html`
                            <div class="wrap">
                                <button type="button" part="item" role="menuitem"
                                    class="row ${active ? "on" : ""} ${it.danger ? "danger" : ""}"
                                    data-id="${it.id}" ?disabled="${it.disabled}"
                                    @mouseenter="${() => !this.isEditor && !it.disabled && this._scheduleHover(depth, it)}"
                                    @click="${(e) => { e.stopPropagation(); if (this.isEditor || it.disabled) return; if (branch) this._openBranch(depth, it); else this._select(it, path); }}">
                                    <span class="ico">${checked ? icon("check", "check-ico") : (it.icon ? icon(it.icon) : nothing)}</span>
                                    <span class="lbl">${it.label}</span>
                                    ${it.badge ? html`<span class="pill nocase">${it.badge}</span>` : nothing}
                                    ${it.shortcut ? html`<span class="kbd nocase">${it.shortcut}</span>` : nothing}
                                    ${branch ? html`<span class="sub-ico">${icon("chevron-right")}</span>` : nothing}
                                </button>
                                ${active ? this._renderCascading(it.children, depth + 1, path, activePath) : nothing}
                            </div>
                        `;
                    })}
                </div>
            `;
        }

        _renderRich(items, depth, ancestors, activePath) {
            const activeId = activePath[depth];
            const val = this.vs.value;
            return html`
                <div class="panel rich-panel ${depth > 0 ? "subpanel" : ""}" part="${depth === 0 ? "popover" : "subpanel"}" role="menu" data-depth="${depth}">
                    ${(items || []).map((it) => {
                        if (isSep(it)) return html`<div class="sep" role="separator"></div>`;
                        if (isGrp(it)) return html`<div class="grp">${it.label}</div>`;
                        const branch = isBranch(it);
                        const active = branch && activeId === it.id;
                        const checked = !branch && (it.checked || (val !== undefined && val !== "" && val === it.id));
                        const hasTile = !!(it.icon || it.description);
                        const path = ancestors.concat([it]);
                        return html`
                            <div class="wrap">
                                <button type="button" part="item" role="menuitem"
                                    class="rich-row ${active ? "on" : ""} ${it.danger ? "danger" : ""}"
                                    data-id="${it.id}" ?disabled="${it.disabled}"
                                    @mouseenter="${() => !this.isEditor && !it.disabled && this._scheduleHover(depth, it)}"
                                    @click="${(e) => { e.stopPropagation(); if (this.isEditor || it.disabled) return; if (branch) this._openBranch(depth, it); else this._select(it, path); }}">
                                    ${hasTile
                                        ? html`<span class="rich-ico">${checked ? icon("check") : (it.icon ? icon(it.icon) : nothing)}</span>`
                                        : html`<span class="ico">${checked ? icon("check", "check-ico") : nothing}</span>`}
                                    <span class="rich-txt">
                                        <span class="rich-ttl"><span>${it.label}</span>${it.badge ? html`<span class="pill nocase">${it.badge}</span>` : nothing}</span>
                                        ${it.description ? html`<span class="rich-desc">${it.description}</span>` : nothing}
                                    </span>
                                    ${it.shortcut ? html`<span class="kbd-pill nocase">${it.shortcut}</span>` : nothing}
                                    ${branch ? html`<span class="sub-ico">${icon("chevron-right")}</span>` : nothing}
                                </button>
                                ${active ? this._renderRich(it.children, depth + 1, path, activePath) : nothing}
                            </div>
                        `;
                    })}
                </div>
            `;
        }

        _renderTreeNodes(items, ancestors, expandedSet) {
            const q = this._query.trim();
            const val = this.vs.value;
            return (items || []).map((it) => {
                if (isSep(it)) return html`<div class="sep" role="separator"></div>`;
                if (isGrp(it)) return html`<div class="grp">${it.label}</div>`;
                const branch = isBranch(it);
                const open = branch && (!!q || expandedSet.has(it.id));
                const checked = !branch && (it.checked || (val !== undefined && val !== "" && val === it.id));
                const path = ancestors.concat([it]);
                const cnt = branch ? (it.badge || String(countLeaves(it.children))) : it.badge;
                return html`
                    <div class="tree-node">
                        <button type="button" part="item" role="menuitem"
                            class="tree-row ${open ? "branch-open" : ""} ${checked ? "on" : ""} ${it.danger ? "danger" : ""}"
                            data-id="${it.id}" ?disabled="${it.disabled}"
                            @click="${(e) => { e.stopPropagation(); if (this.isEditor || it.disabled) return; if (branch) this._toggleBranch(it.id); else this._select(it, path); }}">
                            <span class="tree-car">${branch ? icon("chevron-right") : nothing}</span>
                            <span class="ico">${checked ? icon("check", "check-ico") : (it.icon ? icon(it.icon) : nothing)}</span>
                            <span class="lbl">${it.label}</span>
                            ${cnt ? html`<span class="cnt nocase">${cnt}</span>` : nothing}
                            ${it.shortcut ? html`<span class="kbd nocase">${it.shortcut}</span>` : nothing}
                        </button>
                        ${open ? html`<div class="tree-kids">${this._renderTreeNodes(it.children, path, expandedSet)}</div>` : nothing}
                    </div>
                `;
            });
        }

        _renderTree(tree, expandedSet) {
            const filtered = filterTree(tree, this._query);
            return html`
                <div class="tree-card" part="popover" role="menu">
                    ${this.p.searchable !== false ? html`
                        <div class="search">
                            ${icon("search")}
                            <input type="text" .value="${this._query}" placeholder="${this.p.searchPlaceholder || "Filter menu items..."}"
                                @input="${(e) => { this._query = e.target.value; }}" @click="${(e) => e.stopPropagation()}">
                        </div>
                    ` : nothing}
                    <div class="tree-body">
                        ${filtered.length ? this._renderTreeNodes(filtered, [], expandedSet) : html`<div class="empty">No matching items</div>`}
                    </div>
                </div>
            `;
        }

        _renderColumns(tree, activePath) {
            const levels = this._levels(tree, activePath);
            const val = this.vs.value;
            return html`
                <div class="cols-card" part="popover" role="menu">
                    <div class="cols-bar">
                        ${levels.map((lv, i) => html`
                            ${i > 0 ? html`<span>›</span>` : nothing}
                            ${i === levels.length - 1
                                ? html`<b>${lv.title}</b>`
                                : html`<button type="button" class="cols-crumb" @click="${(e) => { e.stopPropagation(); if (!this.isEditor) this._activePath = this._activePath.slice(0, i); }}">${lv.title}</button>`}
                        `)}
                    </div>
                    <div class="cols-grid" style="--cols:${levels.length}">
                        ${levels.map((lv, depth) => {
                            const activeId = activePath[depth];
                            const ancestors = levels.slice(1, depth + 1).map((x) => x.parent);
                            return html`
                                <div class="col" data-depth="${depth}">
                                    <div class="col-head">Level ${depth + 1} · ${lv.title}</div>
                                    ${(lv.items || []).map((it) => {
                                        if (isSep(it)) return html`<div class="sep" role="separator"></div>`;
                                        if (isGrp(it)) return html`<div class="grp">${it.label}</div>`;
                                        const branch = isBranch(it);
                                        const active = branch && activeId === it.id;
                                        const checked = !branch && (it.checked || (val !== undefined && val !== "" && val === it.id));
                                        const path = ancestors.concat([it]);
                                        return html`
                                            <button type="button" part="item" role="menuitem"
                                                class="row ${active ? "on" : ""} ${it.danger ? "danger" : ""}"
                                                data-id="${it.id}" ?disabled="${it.disabled}"
                                                @mouseenter="${() => !this.isEditor && !it.disabled && this._scheduleHover(depth, it)}"
                                                @click="${(e) => { e.stopPropagation(); if (this.isEditor || it.disabled) return; if (branch) this._openBranch(depth, it); else this._select(it, path); }}">
                                                <span class="ico">${checked ? icon("check", "check-ico") : (it.icon ? icon(it.icon) : nothing)}</span>
                                                <span class="lbl">${it.label}</span>
                                                ${branch ? html`<span class="sub-ico">${icon("chevron-right")}</span>` : nothing}
                                            </button>
                                        `;
                                    })}
                                </div>
                            `;
                        })}
                    </div>
                    <div class="cols-foot nocase">
                        <span>Click or hover to drill in</span>
                        <span>${levels.length} ${levels.length === 1 ? "level" : "levels"}</span>
                    </div>
                </div>
            `;
        }

        render() {
            const p = this.p;
            const style = p.menuStyle || "cascading";
            const pl = p.placement || "bottom-start";
            const popCls = "pop" + (pl.startsWith("top") ? " top" : "") + (pl.endsWith("end") ? " end" : "");
            const tree = this._tree();
            const pv = this.isEditor ? previewStateOf(tree) : { any: false, expanded: new Set(), path: [] };
            const isOpen = this.isEditor ? (!!p.previewOpen || pv.any) : this._open;
            const activePath = this.isEditor ? pv.path : this._activePath;
            const expandedSet = this.isEditor ? pv.expanded : this._expanded;
            return html`
                <div class="root" part="root">
                    <button type="button" class="trig" part="trigger"
                        ?disabled="${p.disabled}"
                        aria-haspopup="menu"
                        aria-expanded="${isOpen ? "true" : "false"}"
                        @click="${(e) => { e.stopPropagation(); if (!this.isEditor) this._setOpen(!this._open); }}">
                        <span class="trig-lead">
                            ${p.icon ? icon(p.icon) : nothing}
                            ${p.label ? html`<span class="trig-lbl">${p.label}</span>` : nothing}
                        </span>
                        ${p.showCaret !== false ? html`<span class="caret">${icon("chevron-down")}</span>` : nothing}
                    </button>
                    ${isOpen ? html`
                        <div class="${popCls}">
                            ${style === "tree" ? this._renderTree(tree, expandedSet)
                                : style === "rich" ? this._renderRich(tree, 0, [], activePath)
                                : style === "columns" ? this._renderColumns(tree, activePath)
                                : this._renderCascading(tree, 0, [], activePath)}
                        </div>
                    ` : nothing}
                </div>
            `;
        }
    }
});
