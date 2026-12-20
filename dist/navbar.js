// Nexa UI — Nav Bar: one strip whose cells are either a Tab or a Layout frame.
//
// This is the component for a navbar or a header: a logo, some tabs, a search box, a status light and a user
// menu, all on one strip, with a panel below (or beside) it. Tabs once tried to do this with a second kind of
// row inside its own list, and one list with two meanings forced three rules that contradicted each other, so
// the strip that holds content lives here instead and Tabs is plain tabs again.
//
// The model in one line: a strip is ONE auto-layout row of cells; a Tab cell and a Layout cell are equals, and
// both take their width from the SAME field on their own row.
import { html, css, nothing } from "../../nexa-sdk/nexa-component-sdk.js";
import {
    PREFIX, BASE_CSS, UIElement, part,
    sizeProp, paletteProp, variantProp, disabledProp, icon, iconProp,
    VALUE_IO, VALUE_EVENTS, ValueState, defineUI } from "./core.js";
import { CATEGORY_LAYOUT } from "./containers.js";

// =================================================================================================
// Reading the props
// =================================================================================================

/**
 * Which side the strip is on, and whether it comes after the panel rather than before it.
 *
 * The axis and the order are two separate facts, so everything that asks "is this a column of cells?" asks
 * `vertical`, and only the flex direction cares about `reverse`.
 * @param {any} p the props @returns {{ vertical: boolean, reverse: boolean }}
 */
function sideOf(p) {
    const s = String((p && p.side) || "top");
    return { vertical: s === "left" || s === "right", reverse: s === "bottom" || s === "right" };
}

/**
 * The cells of the strip, in order, each one filled in: [{ kind, value, label, icon, width, disabled }].
 *
 * A cell's `value` names its slot, and a slot's name IS its frame's identity. So a value must never depend on
 * where the cell happens to sit: if it did, moving a cell would rename its slot, and Nexa would keep the old
 * frame as "not used" -- holding whatever had been dropped into it -- and make a new empty one in its place.
 * A cell added in the inspector is named as it is added (see `create` below) and keeps that name for ever.
 * @param {any} p the props @returns {Array<any>}
 */
function cellsOf(p, which) {
    // "strip" reads p.cells, "drawer" reads p.menuCells. One rule, two lists: a cell of either surface is
    // filled in the same way, so a Tab behaves the same wherever it sits.
    const drawer = which === "drawer";
    const list = Array.isArray(p && (drawer ? p.menuCells : p.cells)) ? (drawer ? p.menuCells : p.cells) : [];

    return list.map((c, i) => {
        const o = c !== null && typeof c === "object" ? c : { label: c };
        const kind = o.kind === "layout" ? "layout" : "tab";

        // A generated name carries which surface it belongs to. Without that, the first cell of the strip and
        // the first cell of the drawer would both be "tab-1" -- ONE slot, so whatever was dropped into the
        // drawer would show in the strip as well. A name the user typed is his, and is left exactly as it is.
        const made = (drawer ? "menu-" : "") + (kind === "layout" ? "cell-" : "tab-") + (i + 1);
        let value =
            o.value !== undefined && o.value !== null && String(o.value).trim() !== ""
                ? String(o.value).trim()
                : made;

        return {
            kind,
            value,
            label: o.label !== undefined && o.label !== "" ? String(o.label) : value,
            icon: kind === "tab" ? (o.icon || "") : "",
            // Hug | fill | a number of px | "25%". Supports both the structured widthMode + width fields and
            // legacy saved cells that stored "hug" / "fill" / 120 / "25%" in width alone.
            width: cellWidthOf(o),
            // 0 = always shown. Read as a number here so that nothing downstream has to guess at "" or "0".
            hideBelow: Math.max(0, Number(o.hideBelow) || 0),
            disabled: kind === "tab" && !!o.disabled
        };
    });
}

/**
 * The cells that are drawn at a given size of the Nav Bar: `hideBelow` applied.
 *
 * The number is compared with the NAV BAR's own size, not the window's, so a Nav Bar inside a narrow column
 * answers the same question the same way. On a Left or Right strip the strip runs down the component, so what
 * is short of room there is the height.
 * @param {Array<any>} cells @param {number} room the Nav Bar's width (its height on a vertical strip)
 */
function shownCells(cells, room) {
    // room 0 means "not measured yet" (the first frame): show everything rather than flash an empty strip.
    if (!room) return cells;
    return cells.filter((c) => !c.hideBelow || room >= c.hideBelow);
}

/** A cell's sizing mode: "hug", "fill", or "fixed" (inferred from legacy `width` when `widthMode` is absent). */
function cellWidthModeOf(o) {
    if (!o || typeof o !== "object") return "hug";
    if (o.widthMode === "hug" || o.widthMode === "fill" || o.widthMode === "fixed") return o.widthMode;
    const w = widthOf(o.width);
    return w === "hug" ? "hug" : w === "fill" ? "fill" : "fixed";
}

/** A cell's resolved size along the strip from `{ widthMode, width }` (backwards compatible with legacy `width`). */
function cellWidthOf(o) {
    const mode = cellWidthModeOf(o);
    if (mode === "hug") return "hug";
    if (mode === "fill") return "fill";
    const w = widthOf(o && o.width);
    return (w === "hug" || w === "fill") ? 120 : w;
}

/** A cell's saved size as one of: "hug", "fill", a positive number of px, or a string like "50%". */
function widthOf(w) {
    if (w === "fill") return "fill";

    // A percentage is kept AS a string ("50%"), because it has to stay apart from a number of px all the way
    // to the CSS: 50 and "50%" are different sizes, and a value that had to be guessed at where it is used
    // would be guessed at differently in two places sooner or later.
    if (typeof w === "string") {
        const pc = /^\s*(-?[\d.]+)\s*%\s*$/.exec(w);
        if (pc) {
            const v = parseFloat(pc[1]);
            if (isFinite(v) && v > 0) return Math.min(100, v) + "%";
        }
    }

    const n = typeof w === "number" ? w : parseFloat(w);
    return isFinite(n) && n > 0 ? n : "hug";
}

/** Whether a size read by widthOf is a percentage of the strip. */
function isPercent(width) {
    return typeof width === "string" && width.slice(-1) === "%";
}

/** Only the cells that are tabs: what can be chosen, and what the arrow keys walk. */
function tabsOf(p) {
    // Both surfaces, merged by value: a Tab in the strip and a Tab in the drawer with the same Value are
    // ONE tab, so it is offered once. This is the list the arrow keys walk and the actions choose from.
    const seen = {};
    const out = [];
    cellsOf(p, "strip").concat(cellsOf(p, "drawer")).forEach((c) => {
        if (c.kind !== "tab" || seen[c.value]) return;
        seen[c.value] = true;
        out.push(c);
    });
    return out;
}

/**
 * The flex of one cell, from its Width.
 *
 * Hug: as big as its content. Fill: an equal share of what the hugging cells leave -- which is also how an
 * EMPTY layout cell becomes a spacer that pushes everything after it to the far end. A number: exactly that
 * many px, and it does not grow or shrink.
 */
/**
 * The strip's shadow, cast towards the content.
 *
 * The offsets are Nexa's own frame presets (SHADOW_PRESETS in the dashboard's layout model), turned to point the
 * right way: a frame always casts downwards, but a strip has to cast away from itself, or a Bottom strip would
 * throw its shadow off the page and a Left strip would darken its own edge.
 */
function stripShadowCss(preset, side) {
    const name = String(preset || "none");
    if (name === "none") return "none";

    // [blur, spread-ish second layer] per preset: the same numbers a frame uses, kept in one place.
    const SHADOWS = {
        card: [[3, 0.12], [2, 0.08]],
        raised: [[12, 0.15], [4, 0.08]],
        floating: [[32, 0.22], [8, 0.10]]
    };
    const layers = SHADOWS[name];
    if (!layers) return "none";

    // which way "away from the strip" is: a Top strip casts down, a Left strip casts right.
    const s = String(side || "top");
    const dir =
        s === "bottom" ? { x: 0, y: -1 } :
        s === "left" ? { x: 1, y: 0 } :
        s === "right" ? { x: -1, y: 0 } :
        { x: 0, y: 1 };

    const DIST = { card: [1, 1], raised: [4, 2], floating: [12, 4] }[name];

    return layers
        .map((layer, i) => {
            const d = DIST[i];
            return (dir.x * d) + "px " + (dir.y * d) + "px " + layer[0] + "px rgba(0,0,0," + layer[1] + ")";
        })
        .join(", ");
}

/** How a layout cell arranges what is dropped into it, in the words the Hierarchy row uses. */
function layoutWord(cell, where) {
    // A cell of a Top or Bottom strip is wide and short, so its contents sit in a Row; a cell of the drawer runs
    // down the side, so its contents stack in a Column. The word matches the layout the slot is really given.
    return where === "drawer" ? "Column" : "Row";
}

/**
 * The drawer's width as CSS: a number of px, or a percentage of the Nav Bar.
 *
 * A percentage is handed to CSS as a percentage rather than worked out here, so the drawer keeps its share
 * while the Nav Bar is resized, with nothing to recompute. Anything that is not a usable number falls back to
 * the default rather than leaving the drawer with no width at all.
 */
function drawerWidthCss(w) {
    const text = String(w === undefined || w === null ? "" : w).trim();

    const pc = /^(-?[\d.]+)\s*%$/.exec(text);
    if (pc) {
        const v = parseFloat(pc[1]);
        if (isFinite(v) && v > 0) return Math.min(100, v) + "%";
    }

    const n = parseFloat(text);
    return isFinite(n) && n > 0 ? n + "px" : "280px";
}

/** The \u2630 button's marks: four shapes, each drawn from plain elements rather than an icon font. */
function burgerIcon(kind) {
    const name = String(kind || "bars");

    if (name === "dots") return html`<i class="dot"></i><i class="dot"></i><i class="dot"></i>`;
    if (name === "grid") {
        return html`<span class="grid"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>`;
    }
    if (name === "short") return html`<i></i><i></i><i class="short"></i>`;
    return html`<i></i><i></i><i></i>`;
}

function flexOf(width) {
    if (width === "fill") return "1 1 0";

    // A percentage needs nothing measured in JavaScript: a flex basis in % is already worked out from the
    // container's size along the main axis, and the container here IS the strip.
    if (isPercent(width)) return "0 0 " + width;

    if (typeof width === "number") return "0 0 " + width + "px";
    return "0 0 auto";
}

// =================================================================================================
// Style
// =================================================================================================

const NAVBAR_CSS = css`
    .bar {
        --accent-size: 2px;
        --tab-align: center;

        width: 100%;
        height: 100%;

        display: flex;
        flex-direction: column;

        min-width: 0;
        min-height: 0;

        /* the hamburger's drawer and its scrim are placed against THIS box: the whole Nav Bar, strip and
           panel together, and never the page (see .drawer) */
        position: relative;
    }

    .bar.vertical { flex-direction: row; }
    .bar.reverse:not(.vertical) { flex-direction: column-reverse; }
    .bar.vertical.reverse { flex-direction: row-reverse; }

    /* ---------------------------------------------------------------------------------------------
       The strip
       --------------------------------------------------------------------------------------------- */

    /*
     * The strip is given NO height. It is as tall as its tallest cell and it grows with it, which is what
     * makes every cell the same height however much is dropped into one of them (align-items: stretch).
     *
     * Tabs did the opposite -- the strip was a PERCENTAGE of the component -- and that one decision is where
     * its troubles came from: with the height fixed, anything bigger had nowhere to go but a scrollbar, so
     * every variant then needed its own overflow and max-height rules to stay in the box.
     */
    .strip {
        /* set per side below, from --strip-shadow, so the shadow falls towards the content */
        box-shadow: var(--strip-shadow-cast, none);

        flex: 0 0 auto;

        display: flex;
        align-items: stretch;

        min-width: 0;
        min-height: 0;

        position: relative;

        /* No background here: what the strip looks like is the variant's business, and each one answers it
           differently (Plain is the page itself with a line under it; Folder is a shelf the chosen tab sits on).
           A background on the frame would have to be undone by four of the five variants. */
    }

    .bar.vertical .strip {
        flex-direction: column;
        width: var(--strip-w, 180px);
    }

    /* the cells scroll together; the thin bars are left out, as a tab strip has none */
    .cells {
        flex: 1 1 auto;

        display: flex;
        align-items: stretch;

        min-width: 0;
        min-height: 0;

        overflow-x: auto;
        overflow-y: hidden;

        scrollbar-width: none;
    }

    .cells::-webkit-scrollbar { display: none; }

    .bar.vertical .cells {
        flex-direction: column;

        overflow-x: hidden;
        overflow-y: auto;
    }

    /*
     * On a Left or Right strip the cells are a COLUMN, so a cell's Width is the size along that column -- its
     * height -- and the strip's own width is what it is wide. Saying it here, once, is what keeps "Width" one
     * field rather than two: the inspector asks for one number and the axis decides what it measures.
     */
    .bar.vertical .cells > * {
        width: 100%;
    }

    /* overflow: "nothing" — do not scroll the strip; squeeze tabs to fit instead */
    .bar.overflow-nothing .cells {
        overflow: hidden;
    }

    .bar.overflow-nothing .tab {
        flex-shrink: 1 !important;
    }

    /* ---------------------------------------------------------------------------------------------
       A tab cell
       --------------------------------------------------------------------------------------------- */

    .tab {
        all: unset;
        box-sizing: border-box;

        display: inline-flex;
        align-items: center;
        justify-content: var(--tab-align-flex, center);

        gap: var(--gap);

        min-height: var(--h);
        min-width: 0;

        padding: 0 var(--px);

        cursor: pointer;
        user-select: none;

        color: var(--fg-muted);
        font-size: var(--fs);

        white-space: nowrap;
        text-align: var(--tab-align);

        position: relative;

        transition:
            color var(--t) var(--ease),
            background-color var(--t) var(--ease),
            box-shadow var(--t) var(--ease);
    }

    .tab .txt {
        min-width: 0;

        overflow: hidden;
        text-overflow: ellipsis;
    }

    .bar.wrap-labels .tab { white-space: normal; }

    .bar.wrap-labels .tab .txt {
        overflow: visible;
        text-overflow: clip;
        overflow-wrap: anywhere;
        word-break: break-word;
    }

    .tab:focus-visible {
        outline: 2px solid var(--ring);
        outline-offset: -2px;
    }

    .tab[aria-disabled="true"] {
        cursor: not-allowed;
        color: var(--fg-subtle);
    }

    /* ---------------------------------------------------------------------------------------------
       A layout cell: a frame of the page, drawn in the strip
       --------------------------------------------------------------------------------------------- */

    .cell-slot {
        display: block;

        /* a variant's divider is drawn by ::before, which is placed against this box */
        position: relative;

        min-width: 0;
        min-height: 0;

        /* It is the strip that grows, not the cell that scrolls: a cell is only clipped so that content wider
           than its share cannot push its neighbour out of place or be drawn over it. */
        overflow: hidden;
    }

    /* The frame Nexa puts in a slot fills it, so the cell's Width really is the frame's width, and the frame's
       own auto layout, padding, scrolling and clipping apply to the room it is given. */
    .cell-slot > ::slotted(*) {
        width: 100%;
        height: 100%;
    }

    /* ---------------------------------------------------------------------------------------------
       Variants
       A variant styles the TAB cells only. It must never give the strip a padding or a gap of its own: that
       would move the layout cells as well, and "every cell the same height" would stop being true.
       --------------------------------------------------------------------------------------------- */

    /* ---- Underline: a thin line under the chosen tab. The neutral default.
       The strip is a shade off the panel, so the chosen tab (which IS the panel's colour) stands out of it. */

    :host([data-variant="underline"]) .strip,
    :host([data-variant="segmented"]) .strip,
    :host([data-variant="sidebar"]) .strip {
        background: var(--bg-subtle);
    }

    /* Folder needs more contrast than the rest: its chosen tab IS the panel's colour, and a fold can only be
       read against a strip that is clearly darker than it. On the subtle background the two were both almost
       white and the shape disappeared. */
    :host([data-variant="folder"]) .strip {
        background: var(--bg-emph);
    }

    :host([data-variant="underline"]) .tab[aria-selected="true"] {
        color: var(--fg);
        font-weight: 600;
        background: var(--panel);
    }

    :host([data-variant="underline"]) .tab[aria-selected="true"]::after {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: var(--accent-size);
        background: var(--cp-solid);
    }

    :host([data-variant="underline"]) .tab:hover:not([aria-disabled="true"]):not([aria-selected="true"]) {
        color: var(--fg);
    }

    /* on a vertical strip the line belongs on the edge that faces the panel */
    :host([data-variant="underline"]) .vertical .tab[aria-selected="true"]::after {
        left: 0;
        right: auto;
        top: 0;
        bottom: 0;
        width: var(--accent-size);
        height: auto;
    }

    :host([data-variant="underline"]) .vertical.reverse .tab[aria-selected="true"]::after {
        left: auto;
        right: 0;
    }

    :host([data-variant="underline"]) .reverse:not(.vertical) .tab[aria-selected="true"]::after {
        bottom: auto;
        top: 0;
    }

    /*
     * Segmented and Folder both draw a SHAPE smaller than the cell -- a pill, a folder tab. That shape is drawn
     * by a ::before placed inside the tab, never by a margin or a padding.
     *
     * A margin would be the obvious way and it is the wrong one: it takes its room out of the tab, so the tab
     * ends up shorter than the layout cell beside it, and "every cell the same height" -- the one promise this
     * component makes about its strip -- quietly stops being true. The box always fills its share; only the
     * paint is inset.
     */

    :host([data-variant="segmented"]) .tab::before,
    :host([data-variant="folder"]) .tab::before {
        content: "";

        position: absolute;
        inset: 4px 2px;

        border-radius: var(--r);

        /* it is paint: the label and the icon stay above it, and clicks go to the button as before */
        z-index: 0;
        pointer-events: none;
    }

    /* the label sits above the shape */
    :host([data-variant="segmented"]) .tab > *,
    :host([data-variant="folder"]) .tab > * {
        position: relative;
        z-index: 1;
    }

    /* ---- Segmented: the chosen tab is a pill. Best for a few choices. */

    :host([data-variant="segmented"]) .tab:hover:not([aria-disabled="true"]):not([aria-selected="true"])::before {
        background: var(--bg-muted);
    }

    :host([data-variant="segmented"]) .tab:hover:not([aria-disabled="true"]):not([aria-selected="true"]) {
        color: var(--fg);
    }

    :host([data-variant="segmented"]) .tab[aria-selected="true"]::before {
        background: var(--cp-solid);
    }

    :host([data-variant="segmented"]) .tab[aria-selected="true"] {
        color: var(--cp-contrast);
        font-weight: 600;
    }

    /* ---- Folder: the chosen tab merges into the panel. For documents, and for many tabs.
       Its shape is open on the side that faces the panel, so it reads as one piece with it. */

    :host([data-variant="folder"]) .tab::before {
        inset: 4px 1px 0;
        border-radius: var(--r) var(--r) 0 0;
    }

    :host([data-variant="folder"]) .reverse:not(.vertical) .tab::before {
        inset: 0 1px 4px;
        border-radius: 0 0 var(--r) var(--r);
    }

    :host([data-variant="folder"]) .vertical .tab::before {
        inset: 1px 0 1px 4px;
        border-radius: var(--r) 0 0 var(--r);
    }

    :host([data-variant="folder"]) .vertical.reverse .tab::before {
        inset: 1px 4px 1px 0;
        border-radius: 0 var(--r) var(--r) 0;
    }

    :host([data-variant="folder"]) .tab:hover:not([aria-disabled="true"]):not([aria-selected="true"])::before {
        background: var(--bg-muted);
    }

    :host([data-variant="folder"]) .tab:hover:not([aria-disabled="true"]):not([aria-selected="true"]) {
        color: var(--fg);
    }

    :host([data-variant="folder"]) .tab[aria-selected="true"]::before {
        background: var(--panel);
    }

    :host([data-variant="folder"]) .tab[aria-selected="true"] {
        color: var(--fg);
        font-weight: 600;
    }

    /* ---- Plain: no decoration at all; the chosen tab is only darker and bolder. A minimal header. */

    :host([data-variant="plain"]) .strip {
        background: var(--panel);
        box-shadow: inset 0 calc(-1 * var(--bw, 1px)) 0 0 var(--bd);
    }

    :host([data-variant="plain"]) .vertical .strip {
        box-shadow: inset calc(-1 * var(--bw, 1px)) 0 0 0 var(--bd);
    }

    :host([data-variant="plain"]) .reverse:not(.vertical) .strip {
        box-shadow: inset 0 var(--bw, 1px) 0 0 var(--bd);
    }

    :host([data-variant="plain"]) .vertical.reverse .strip {
        box-shadow: inset var(--bw, 1px) 0 0 0 var(--bd);
    }

    :host([data-variant="plain"]) .tab[aria-selected="true"] {
        color: var(--fg);
        font-weight: 600;
    }

    :host([data-variant="plain"]) .tab:hover:not([aria-disabled="true"]):not([aria-selected="true"]) {
        color: var(--fg);
    }

    /* ---- Sidebar: a filled block for the chosen row. Meant for a vertical strip. */

    :host([data-variant="sidebar"]) .tab:hover:not([aria-disabled="true"]):not([aria-selected="true"]) {
        background: var(--bg-muted);
        color: var(--fg);
    }

    :host([data-variant="sidebar"]) .tab[aria-selected="true"] {
        background: var(--cp-solid);
        color: var(--cp-contrast);
        font-weight: 600;
    }

    /* ---------------------------------------------------------------------------------------------
       The hamburger, and its drawer
       --------------------------------------------------------------------------------------------- */

    .burger {
        all: unset;
        box-sizing: border-box;

        flex: 0 0 auto;

        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;

        gap: 4px;

        width: calc(var(--h) + 4px);
        min-height: var(--h);

        cursor: pointer;
    }

    .burger i {
        display: block;

        width: 18px;
        height: 2px;

        background: currentColor;
    }

    .burger:focus-visible {
        outline: 2px solid var(--ring);
        outline-offset: -2px;
    }

    /*
     * The drawer covers the NAV BAR, strip and panel together -- not the page.
     *
     * It was fixed first, so that it would be as tall as the window, and that was wrong in a way only a
     * second Nav Bar shows: fixed pins a box to the screen, so two Nav Bars on one page would open their
     * drawers in the very same place, over each other and over everything else. Bound to the component it
     * belongs to, each one covers its own Nav Bar and nothing else.
     *
     * The height of the drawer is therefore the height of the Nav Bar, which is why .bar is the box these
     * are placed against: strip AND panel, not the strip alone. A Nav Bar laid out as a bare 48 px strip gives
     * its drawer 48 px as well -- make the Nav Bar taller, and the drawer grows with it.
     */
    /* ---- the floating \u2630 -----------------------------------------------------------------------
       It floats in a corner of the Nav Bar rather than sitting in the strip, because the strip can be
       switched off entirely -- and because a button that took a cell's room made the strip's own cells
       narrower than they would really be, so the strip could not be laid out truthfully. */
    .burger {
        position: absolute;
        top: 6px;
        /* above the drawer (3) and its scrim (2): the button that opened it must also be able to shut it */
        z-index: 5;

        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 4px;

        width: var(--h, 32px);
        height: var(--h, 32px);
        padding: 0 7px;

        border: 1px solid transparent;
        border-radius: var(--r, 4px);
        background: none;
        color: var(--fg);
        cursor: pointer;
    }
    .burger-left { left: 6px; }
    .burger-right { right: 6px; }
    /* Open, the button belongs to the DRAWER, not to the bar: it turns into an X and sits in the drawer's own
       top corner. That is also why it no longer needs nudging out of the way -- inside the drawer it cannot be
       over the strip's tabs at all. */
    .burger.is-close {
        top: 6px;
        right: 6px;
        left: auto;
        gap: 0;
    }
    .drawer-right .burger.is-close { right: auto; left: 6px; }
    .burger.is-close > i {
        position: absolute;
        width: 15px;
        left: 50%;
        margin-left: -7.5px;
    }
    .burger.is-close > i:first-child { transform: rotate(45deg); }
    .burger.is-close > i:last-child { transform: rotate(-45deg); }
    /* Room for it, so it floats BESIDE the cells rather than over them. The strip is told which side to keep
       clear; with no drawer there is no button and no gap at all. */
    .bar.has-burger-left .strip { padding-left: calc(var(--h, 32px) + 10px); }
    .bar.has-burger-right .strip { padding-right: calc(var(--h, 32px) + 10px); }
    /* With no strip the button still needs its own room, or it would sit on the panel. */
    .bar.no-strip.has-burger-left .panel { padding-left: calc(var(--h, 32px) + 10px); }
    .bar.no-strip.has-burger-right .panel { padding-right: calc(var(--h, 32px) + 10px); }
    .burger:hover { background: var(--bg-muted); }
    .burger:focus-visible { outline: 2px solid var(--ring); outline-offset: 1px; }
    .burger > i {
        display: block;
        height: 2px;
        border-radius: 1px;
        background: currentColor;
    }
    /* The grid's cells are squares, not bars: they are inside .grid, so they must undo the rule above. */
    .burger .grid > i { height: auto; }
    .burger > i.short { width: 60%; }
    .burger > i.dot {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        margin: 0 auto;
    }
    .burger .grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 2px;
        width: 100%;
    }
    .burger .grid > i {
        display: block;
        aspect-ratio: 1;
        border-radius: 1px;
        background: currentColor;
    }

    .scrim {
        position: absolute;
        inset: 0;

        z-index: 2;

        background: rgba(0, 0, 0, 0.32);

        border: 0;
        padding: 0;
        margin: 0;
    }

    .drawer {
        position: absolute;
        top: 0;
        bottom: 0;
        z-index: 3;

        display: flex;
        flex-direction: column;

        /* px or a % of the Nav Bar, from the Drawer width field; never wider than the Nav Bar itself */
        width: var(--drawer-w, 280px);
        max-width: 100%;

        background: var(--panel, var(--bg));
        box-shadow: 0 0 24px rgba(0, 0, 0, 0.22);
    }
    .drawer { position: absolute; }
    .drawer-left { left: 0; border-right: 1px solid var(--bd); }
    .drawer-right { right: 0; border-left: 1px solid var(--bd); }

    /* it opens from the side the strip is on, so it comes from where the button is */
    .bar.reverse .drawer {
        left: auto;
        right: 0;

        box-shadow: -4px 0 24px rgba(0, 0, 0, 0.18);
    }

    .drawer-scroll {
        flex: 1 1 auto;

        /* room for the X in the corner, so the drawer's first row is never drawn under it */
        padding-top: calc(var(--h, 32px) + 6px);

        display: flex;
        flex-direction: column;

        min-height: 0;
        overflow: auto;
    }

    /* The list of tabs: always at the top, because a list of tabs IS what a hamburger is for. It is plain
       text, which is why it can be put in a narrow drawer at all -- unlike a frame of the strip. */
    .drawer-tabs {
        flex: 0 0 auto;

        padding: 8px 0;
    }

    .drawer-tab {
        all: unset;
        box-sizing: border-box;

        display: flex;
        align-items: center;

        gap: var(--gap);

        width: 100%;
        min-height: var(--h);

        padding: 0 18px;

        cursor: pointer;

        color: var(--fg);
        font-size: var(--fs);
    }

    .drawer-tab:hover:not([aria-disabled="true"]) { background: var(--bg-subtle); }

    .drawer-tab[aria-selected="true"] {
        font-weight: 600;
        box-shadow: inset 3px 0 0 0 var(--cp-solid);
    }

    .drawer-tab[aria-disabled="true"] {
        cursor: not-allowed;
        color: var(--fg-subtle);
    }

    .drawer-tab:focus-visible {
        outline: 2px solid var(--ring);
        outline-offset: -2px;
    }

    /* The part the user fills: an ordinary frame, vertical, that he lays out himself. */
    /* A layout cell of the drawer is as tall as what is dropped into it. The drawer is a COLUMN of cells now,
       not one frame that fills it: a cell that grew would push every cell after it out of sight. */
    .drawer-slot {
        flex: 0 0 auto;

        position: relative;

        min-height: 40px;
    }

    .drawer-slot.has-size {
        min-height: 0;
        overflow: hidden;
    }

    .drawer-slot > ::slotted(*) {
        width: 100%;
    }

    .drawer-slot.has-size > ::slotted(*) {
        height: 100%;
    }

    /* ---------------------------------------------------------------------------------------------
       Hidden by "Hide below"
       In the EDITOR the cell is still drawn, faded, so it can be selected and its number changed. On the page
       it is not rendered at all -- a cell nobody can see must not take a share of the strip either.
       --------------------------------------------------------------------------------------------- */

    .cells > .is-hidden {
        opacity: 0.28;

        outline: 1px dashed var(--fg-subtle);
        outline-offset: -3px;
    }

    /* ---------------------------------------------------------------------------------------------
       The panel
       --------------------------------------------------------------------------------------------- */

    .panel {
        flex: 1 1 auto;

        min-width: 0;
        min-height: 0;

        position: relative;

        background: var(--panel);
    }

    .empty {
        position: absolute;
        inset: 0;

        display: flex;
        align-items: center;
        justify-content: center;

        color: var(--fg-subtle);
        font-size: var(--fs-label);
    }
`;

// =================================================================================================
// The component
// =================================================================================================

/**
 * The rows of one surface's list of cells, for the inspector.
 *
 * The strip and the drawer hold the SAME kind of cell -- a Tab or a Layout frame, with a name, a size and a
 * Hide below -- so they are described once here and used twice. Only the generated name differs: a cell of
 * the drawer is born "menu-tab-1", a cell of the strip "tab-1". They must differ, because a cell's name is
 * its slot's name, and one name means one frame: were they the same, what was dropped into the drawer
 * would appear in the strip as well.
 *
 * @param {"strip" | "drawer"} which
 */
function cellItem(which) {
    const prefix = which === "drawer" ? "menu-" : "";
    return {
        // A cell is named as it is added and keeps that name wherever it is moved to, because the name IS
        // its frame's identity (see cellsOf). Naming by position would make a reorder throw frames away.
        create: (rows) => {
            const taken = {};
            (rows || []).forEach((r) => { if (r && r.value) taken[String(r.value)] = true; });
            let n = (rows || []).length + 1;
            while (taken[prefix + "tab-" + n]) n += 1;
            return { kind: "tab", value: prefix + "tab-" + n, label: "Tab " + n, icon: "", widthMode: "hug", width: 120, disabled: false };
        },
    fields: {
                kind: {
                    type: "enum",
                    label: "Cell",
                    default: "tab",
                    style: "segmented",
                    bindable: false,
                    options: [
                        { value: "tab", label: "Tab" },
                        { value: "layout", label: "Layout" }
                    ],
                    help:
                        "Tab: a cell that shows its own panel. Layout: a frame in the strip, to drop " +
                        "components into."
                },

                value: {
                    type: "string",
                    label: "Value",
                    default: "",
                    // it names this cell's frame (a slot): a fixed name, never a binding
                    bindable: false
                },

                label: {
                    type: "string",
                    label: "Label",
                    default: ""
                },

                // the library's icons, chosen from the list (menu.js does the same): a name typed by hand that is
                // not one of them saves cleanly and then draws nothing
                icon: Object.assign(iconProp("Icon", "", "Content"), { visibleWhen: (it) => (it || {}).kind !== "layout" }),

                // Sizing along the strip: Hug / Fill / Fixed (matching Frame & child sizing in Nexa Inspector).
                // When Fixed is chosen, `width` accepts px or % via the unit switcher — no manual typing of "fill" / "hug".
                widthMode: {
                    type: "enum",
                    label: "Size mode",
                    style: "segmented",
                    bindable: false,
                    default: "hug",
                    options: [
                        { value: "hug", label: "Hug" },
                        { value: "fill", label: "Fill" },
                        { value: "fixed", label: "Fixed" }
                    ],
                    help:
                        "Hug: as big as its content. Fill: an equal share of whatever the hugging cells " +
                        "leave — an EMPTY Layout cell set to Fill acts as a spacer. Fixed: an explicit " +
                        "length in px or % along the strip."
                },

                width: {
                    type: "number",
                    label: "Size",
                    default: 120,
                    min: 1,
                    unit: "px",
                    units: ["px", "%"],
                    bindable: false,
                    visibleWhen: (it) => cellWidthModeOf(it) === "fixed",
                    help:
                        "Length along the strip in px or % (width on a Top or Bottom strip, height on a " +
                        "Left or Right strip). A % grows and shrinks with the Nav Bar."
                },

                // Responsive, the honest way: a cell that does not belong on a small screen is NOT there.
                // It is never moved into a menu, because a cell of the strip is wide and short while a menu
                // is narrow and tall, and a frame cannot lay itself out in a shape its designer never saw.
                hideBelow: {
                    type: "number",
                    label: "Hide below (px)",
                    default: 0,
                    min: 0,
                    max: 4000,
                    step: 10,
                    help:
                        "0: always shown. Any other number: the cell is left out once the Nav Bar itself " +
                        "is narrower than that (its height, on a Left or Right strip). It measures the " +
                        "Nav Bar, not the screen, so one inside a narrow column behaves correctly too. " +
                        "In the editor a hidden cell is still drawn, faded, so you can select it."
                },

                disabled: {
                    type: "boolean",
                    label: "Disabled",
                    default: false,
                    visibleWhen: (it) => (it || {}).kind !== "layout"
                }
            }
    };
}

export const navbar = defineUI({
    category: CATEGORY_LAYOUT,
    capabilities: { resizable: true, rotatable: false, flippable: false, lockable: true },
    css: "",

    ...VALUE_IO,

    id: PREFIX + "navbar",
    label: "Nav Bar",
    icon: "fa fa-window-maximize",

    size: { w: 560, h: 320 },

    help:
        "Nav Bar: one strip of cells, each one a Tab or a Layout frame — a navbar or a header with a logo, " +
        "a search box and a user menu beside the tabs. A tab has a panel; a layout cell is a frame in the " +
        "strip. Both take their width from their own row. Value = the chosen tab's value (two-way).",

    version: 3,

    /**
     * v1 -> v2: the drawer stops being the strip's overflow and becomes a navigation of its own.
     * v2 -> v3: each cell's size splits into `widthMode` ("hug" | "fill" | "fixed") + numeric `width` (px or %).
     */
    migrate(p, from) {
        if (from < 2) {
            if (String(p.overflow) === "hamburger") {
                p.overflow = "scroll";
                p.drawer = true;
            }
            // v1 had no such switch and always drew the strip.
            if (p.strip === undefined) p.strip = true;
        }
        if (from < 3) {
            const fixCells = (list) => {
                if (!Array.isArray(list)) return list;
                return list.map((c) => {
                    if (!c || typeof c !== "object") return c;
                    const mode = cellWidthModeOf(c);
                    const next = Object.assign({}, c, { widthMode: mode });
                    if (mode !== "fixed" && (next.width === undefined || next.width === "hug" || next.width === "fill")) {
                        next.width = 120;
                    }
                    return next;
                });
            };
            if (Array.isArray(p.cells)) p.cells = fixCells(p.cells);
            if (Array.isArray(p.menuCells)) p.menuCells = fixCells(p.menuCells);
            if (typeof p.drawerWidth === "string" && /^\s*\d+(?:\.\d+)?\s*$/.test(p.drawerWidth)) {
                p.drawerWidth = Number(p.drawerWidth);
            }
        }
        return p;
    },

    properties: {
        // =========================================================================================
        // Content
        // =========================================================================================

        cells: {
            type: "list",

            default: [
                { kind: "tab", value: "overview", label: "Overview", icon: "", widthMode: "hug", width: 120, disabled: false },
                { kind: "tab", value: "trends", label: "Trends", icon: "", widthMode: "hug", width: 120, disabled: false },
                { kind: "layout", value: "actions", label: "Actions", widthMode: "fill", width: 120 }
            ],

            group: "Content",
            label: "Cells",

            help:
                "The strip, in order. A Tab shows its panel; a Layout cell is a frame in the strip itself, " +
                "so you can drop a logo, a search box or a status light beside the tabs. An EMPTY Layout " +
                "cell with Width: Fill is a spacer: it pushes everything after it to the far end.",

            item: cellItem("strip")
        },

        // The drawer's OWN list. It is not a copy of the strip's and it is not where the strip's tabs go
        // when they do not fit: the two surfaces stand on their own, and what is in the drawer is the
        // developer's to decide. A Tab here with the same Value as a tab in the strip IS that tab: both
        // light up when it is chosen, and either one chooses it. There is one chosen tab, not two.
        menuCells: {
            type: "list",

            default: [],

            group: "Content",
            label: "Drawer cells",

            help:
                "What the drawer holds, in order, in its own list. A Tab chooses the same panel a tab of " +
                "the strip would: the Nav Bar has ONE chosen tab, and the strip and the drawer are two ways " +
                "of picking it. A Layout cell is a frame to drop components into. The drawer runs down the " +
                "side, so its cells are stacked, not strung out.",

            item: cellItem("drawer")
        },

        defaultValue: {
            type: "string",
            default: "overview",
            group: "Content",
            label: "Default tab (its value)"
        },

        // =========================================================================================
        // Style
        // =========================================================================================

        side: {
            type: "enum",
            default: "top",

            group: "Style",
            label: "Strip on",
            style: "segmented",
            visibleWhen: (p) => (p || {}).strip !== false,

            options: [
                { value: "top", label: "Top" },
                { value: "bottom", label: "Bottom" },
                { value: "left", label: "Left" },
                { value: "right", label: "Right" }
            ]
        },

        // ---- the two surfaces, each switched on by itself ------------------------------------------
        // A Nav Bar can be a strip, a drawer, or both at once. They are not two settings of one thing: each
        // has its own list of cells and neither is the other's overflow.
        strip: {
            type: "boolean",
            default: true,
            group: "Behaviour",
            label: "Show the strip",
            help: "The strip along the side, with the cells of the Cells list."
        },

        drawer: {
            type: "boolean",
            default: false,
            group: "Behaviour",
            label: "Show the drawer (\u2630)",
            help:
                "A drawer down the left or the right, with the cells of the Drawer cells list, opened by a " +
                "\u2630 button that floats in a corner. It is NOT where the strip's tabs go when they do not " +
                "fit: it is a navigation of its own, and what is in it is yours to decide."
        },

        drawerSide: {
            type: "enum",
            default: "left",
            group: "Behaviour",
            label: "Drawer on",
            style: "segmented",
            visibleWhen: (p) => !!(p || {}).drawer,
            options: [
                { value: "left", label: "Left" },
                { value: "right", label: "Right" }
            ],
            help: "Which side the drawer comes in from. The \u2630 button goes to that same corner."
        },

        drawerWidth: {
            type: "number",
            default: 280,
            min: 40,
            unit: "px",
            units: ["px", "%"],
            group: "Behaviour",
            label: "Drawer width",
            visibleWhen: (p) => !!(p || {}).drawer,
            help:
                "Drawer width in px (e.g. 280) or % of the Nav Bar's width (e.g. 40%). A percentage keeps the " +
                "drawer in proportion however wide the Nav Bar is."
        },

        burgerIcon: {
            type: "enum",
            default: "bars",
            group: "Behaviour",
            label: "\u2630 icon",
            visibleWhen: (p) => !!(p || {}).drawer,
            options: [
                { value: "bars", label: "Three bars" },
                { value: "short", label: "Three bars, last short" },
                { value: "dots", label: "Three dots" },
                { value: "grid", label: "Grid" }
            ]
        },

        // What happens when the TABS of the STRIP do not fit. The layout cells are never part of this: they
        // stay where they are, and `hideBelow` is how a cell leaves a small screen. "Hamburger" was an option
        // here while the drawer was the strip's overflow; it is not, so it is gone.
        overflow: {
            type: "enum",
            default: "scroll",

            group: "Behaviour",
            label: "When the tabs do not fit",
            style: "segmented",
            visibleWhen: (p) => (p || {}).strip !== false,

            options: [
                { value: "scroll", label: "Scroll" },
                { value: "nothing", label: "Nothing" }
            ],

            help:
                "Scroll: the strip scrolls sideways. Nothing: the tabs are squeezed as they are. To put " +
                "navigation behind a \u2630 button instead, switch the drawer on and give it its own cells."
        },

        // The same four shadows a frame offers (Nexa's frame style), under the same names, so a Nav Bar sitting
        // above a page lifts off it exactly as a card does. A strip is a surface the content scrolls under, which
        // is what a shadow is FOR here: it says which of the two is on top.
        stripShadow: {
            type: "enum",
            default: "none",

            group: "Style",
            label: "Strip shadow",
            visibleWhen: (p) => (p || {}).strip !== false,

            options: [
                { value: "none", label: "None" },
                { value: "card", label: "Card (a little)" },
                { value: "raised", label: "Raised" },
                { value: "floating", label: "Floating (a menu, a dialog)" }
            ],

            help:
                "The shadow under the strip, as a frame's Shadow field offers it. It is cast on the side the " +
                "content is: a Top strip casts downwards, a Left strip to the right, and so on, so the strip " +
                "reads as lying over the page rather than beside it."
        },

        stripWidth: {
            type: "number",
            default: 180,

            min: 40,
            max: 480,
            step: 4,

            group: "Style",
            label: "Strip width (px)",
            visibleWhen: (p) => (p || {}).strip !== false && ((p || {}).side === "left" || (p || {}).side === "right"),

            help:
                "How wide a Left or Right strip is. A Top or Bottom strip has no such field: its height is " +
                "the height of its tallest cell, and it grows with it."
        },

        variant: variantProp(
            [
                { value: "underline", label: "Underline" },
                { value: "segmented", label: "Segmented" },
                { value: "folder", label: "Folder" },
                { value: "plain", label: "Plain" },
                { value: "sidebar", label: "Sidebar" }
            ],
            "underline"
        ),

        accentThickness: {
            type: "number",
            default: 2,

            min: 0,
            max: 10,
            step: 1,

            group: "Style",
            label: "Accent thickness (px)",
            visibleWhen: (p) => (p || {}).strip !== false && ((p || {}).variant || "underline") === "underline",

            help: "How thick the Underline variant's line under the chosen tab is."
        },

        labelAlignment: {
            type: "enum",
            default: "center",

            group: "Style",
            label: "Label alignment",
            style: "segmented",

            options: [
                { value: "left", label: "Left" },
                { value: "center", label: "Center" },
                { value: "right", label: "Right" }
            ]
        },

        labelWrap: {
            type: "boolean",
            default: false,

            group: "Style",
            label: "Wrap labels",

            help: "Allow a long tab label to wrap onto more than one line."
        },

        size: sizeProp(),
        colorPalette: paletteProp(),
        disabled: disabledProp()
    },

    // =============================================================================================
    // Slots: one per cell, of either kind
    // =============================================================================================

    slots: (p) => {
        // One slot per cell, from BOTH lists.
        //
        // A tab's slot is its panel, and the Nav Bar sizes it: it always fills the room left beside the strip.
        // A layout cell's slot sits in the surface it belongs to, and its own row's Size decides how much of it
        // it takes -- which is why neither is `sizable`: nothing here is dragged by its edges, because the
        // number that would change lives in the inspector, on the cell's row.
        //
        // The two lists are merged BY NAME, and that is the whole of "one chosen tab, two ways to choose it":
        // a Tab called "overview" in the strip and a Tab called "overview" in the drawer are the SAME tab, so
        // they share the one panel. Were a second slot made for the second row, the same tab would have two
        // panels and only one of them would ever be drawn.
        const seen = {};
        const list = [];

        const add = (c, where) => {
            if (seen[c.value]) return;
            seen[c.value] = true;

            list.push({
                name: c.value,
                // A layout cell's row says how it lays its contents out (Row / Column), not what it is for: the
                // name is the user's, and "(in the strip)" told them nothing they could not see.
                label: c.kind === "layout" ? c.label + " (" + layoutWord(c, where) + ")" : c.label,
                // A cell across a strip is a row of things; one down a drawer is a column. A panel starts as a
                // plain frame, as a Tabs panel does.
                layout: c.kind === "layout"
                    ? (where === "drawer"
                        ? { mode: "vertical", padding: { t: 8, r: 12, b: 8, l: 12 }, gap: 8 }
                        : { mode: "horizontal", padding: { t: 4, r: 8, b: 4, l: 8 }, gap: 8 })
                    : undefined
            });
        };

        cellsOf(p, "strip").forEach((c) => add(c, "strip"));
        cellsOf(p, "drawer").forEach((c) => add(c, "drawer"));

        return list;
    },

    events: VALUE_EVENTS,

    actions: {
        select: {
            label: "Show a tab",
            params: { value: { type: "string", label: "The tab's value" } }
        },
        next: { label: "Next tab" },
        previous: { label: "Previous tab" }
    },

    editor: {
        // The hamburger and the scrim take clicks on the canvas too: the drawer's frame can only be laid out
        // while the drawer is open, so opening and shutting it has to work while designing.
        interactive: [".tab", ".cells", ".burger", ".scrim", ".drawer-tab"]
    },

    parts: {
        strip: part("The strip", "strip"),
        cells: part("The cells of the strip", "cells"),
        tab: part("A tab", "tab"),
        burger: part("The hamburger button", "burger"),
        drawer: part("The hamburger's drawer", "drawer"),
        drawerTab: part("A tab in the drawer", "drawer-tab"),
        panel: part("The panel", "panel")
    },

    // =============================================================================================
    // View
    // =============================================================================================

    view: class extends UIElement {
        static styles = [BASE_CSS, NAVBAR_CSS];

        vs = new ValueState(this, {
            coerce: (v) => (v === null || v === undefined ? v : String(v))
        });

        /** The tab shown on the canvas while designing. Never saved: the page starts from the value. */
        editorValue = undefined;

        /** Whether the drawer is open. Never saved: a page always opens with it shut. */
        drawerOpen = false;

        /** How wide (tall, on a vertical strip) the Nav Bar is: what `hideBelow` is measured against. */
        get room() {
            const s = this.size || {};
            return Math.round((sideOf(this.p).vertical ? s.h : s.w) || 0);
        }

        /** Every cell of the STRIP, in order, whatever its size. */
        get allCells() {
            return cellsOf(this.p, "strip");
        }

        /** Every cell of the DRAWER, in order. Its own list: not the strip's, and not a copy of it. */
        get allMenuCells() {
            return cellsOf(this.p, "drawer");
        }

        /** The drawer's cells to draw: `hideBelow` applies here exactly as it does on the strip. */
        get menuCells() {
            const all = this.allMenuCells;
            if (this.isEditor) return all;
            return shownCells(all, this.room);
        }

        /** Whether the strip is drawn at all. */
        get stripOn() {
            return this.p.strip !== false;
        }

        /** Whether the drawer (and so the ☰ that opens it) exists. */
        get drawerOn() {
            return !!this.p.drawer;
        }

        /**
         * The cells to draw. On a page a cell hidden by `hideBelow` is left out entirely; in the EDITOR it is
         * kept and marked, because a cell that vanished could never be selected to change the number that
         * hid it.
         */
        get cells() {
            const all = this.allCells;
            if (this.isEditor) return all;
            return shownCells(all, this.room);
        }

        /** Only the tabs: what can be chosen, and what the arrow keys walk. */
        get list() {
            return tabsOf(this.p).filter((t) => this.isEditor || !t.hideBelow || this.room >= t.hideBelow);
        }

        /**
         * Whether the ☰ button is drawn.
         *
         * It is simply "the drawer is switched on". It no longer depends on whether the strip's tabs fit: the
         * drawer is a navigation of its own, not the strip's overflow, so the button is there whenever there
         * is a drawer to open -- on the page and on the canvas alike.
         */
        get hamburger() {
            return this.drawerOn;
        }

        /**
         * The tab whose panel is shown: the canvas's choice, then the value, then the first tab that is not
         * disabled. A Nav Bar with no tab at all (a header, nothing more) has none, and shows its panel empty.
         */
        current() {
            const list = this.list;

            const want =
                this.isEditor && this.editorValue !== undefined
                    ? this.editorValue
                    : this.vs.value;

            const hit = list.find((t) => t.value === want && !t.disabled);

            return hit || list.find((t) => !t.disabled) || null;
        }

        choose(value, focus) {
            const t = this.list.find((x) => x.value === value);

            if (!t || t.disabled || this.p.disabled) return;

            if (this.isEditor) {
                this.editorValue = value;
                this.slotShown(value);
                this.requestUpdate();
            } else {
                this.vs.set(value);
            }

            if (focus) {
                this.updateComplete.then(() => {
                    const b = this.renderRoot.querySelector(`.tab[data-value="${CSS.escape(value)}"]`);
                    if (b) b.focus();
                });
            }
        }

        /** One tab forward (`d` = 1) or back (-1), past the disabled ones, wrapping round. */
        step(d, focus) {
            const list = this.list.filter((t) => !t.disabled);
            if (!list.length) return;

            const cur = this.current();
            const i = Math.max(0, list.findIndex((t) => cur && t.value === cur.value));

            this.choose(list[(i + d + list.length) % list.length].value, focus);
        }

        // ---- Logic actions

        select(params) {
            const v = params && typeof params === "object" ? params.value : params;
            this.choose(String(v));
        }

        next() { this.step(1); }

        previous() { this.step(-1); }

        // -----------------------------------------------------------------------------------------
        // The hamburger
        // -----------------------------------------------------------------------------------------

        updated(changed) {
            super.updated(changed);
        }

        openDrawer(on) {
            if (this.drawerOpen === on) return;

            this.drawerOpen = on;
            this.requestUpdate();
        }

        /** The editor picked something inside a slot (in the Hierarchy): show that slot. */
        revealSlot(name) {
            // Picking something that lives in the drawer must OPEN the drawer, or the user would be editing a
            // frame he cannot see. A cell that is only in the strip closes it again, for the same reason.
            const inDrawer = this.allMenuCells.some((c) => c.value === name);
            const inStrip = this.allCells.some((c) => c.value === name);

            if (inDrawer && !inStrip) {
                this.openDrawer(true);
                this.editorValue = name;
                this.requestUpdate();
                return;
            }

            this.openDrawer(false);
            this.editorValue = name;
            this.requestUpdate();
        }

        key(e) {
            const vertical = sideOf(this.p).vertical;

            const fwd = vertical ? "ArrowDown" : "ArrowRight";
            const back = vertical ? "ArrowUp" : "ArrowLeft";

            const list = this.list.filter((t) => !t.disabled);

            if (e.key === fwd) this.step(1, true);
            else if (e.key === back) this.step(-1, true);
            else if (e.key === "Home" && list.length) this.choose(list[0].value, true);
            else if (e.key === "End" && list.length) this.choose(list[list.length - 1].value, true);
            else return;

            e.preventDefault();
        }

        render() {
            const p = this.p;
            const cur = this.current();

            const side = sideOf(p);
            const vertical = side.vertical;
            const reverse = side.reverse;

            const accent = Math.max(0, Math.min(10, p.accentThickness === undefined || p.accentThickness === null ? 2 : Number(p.accentThickness) || 0));

            const align =
                ["left", "center", "right"].includes(p.labelAlignment) ? p.labelAlignment : "center";
            const alignFlex = align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";

            const stripW = Math.max(40, Math.min(480, Number(p.stripWidth) || 180));

            const burger = this.hamburger;
            const drawerSide = String(p.drawerSide) === "right" ? "right" : "left";
            const overflowNothing = String(p.overflow) === "nothing";
            const room = this.room;

            const style =
                "--accent-size:" + accent + "px;" +
                "--tab-align:" + align + ";" +
                "--tab-align-flex:" + alignFlex + ";" +
                "--strip-w:" + stripW + "px;" +
                "--strip-shadow-cast:" + stripShadowCss(p.stripShadow, p.side) + ";" +
                "--drawer-w:" + drawerWidthCss(p.drawerWidth) + ";";

            const id = (v) => "n-" + String(v).replace(/[^A-Za-z0-9_-]/g, "_");

            return html`
                <div
                    class="bar ${vertical ? "vertical" : ""} ${reverse ? "reverse" : ""} ${p.labelWrap ? "wrap-labels" : ""} ${overflowNothing ? "overflow-nothing" : ""} ${this.stripOn ? "" : "no-strip"} ${burger ? "has-burger-" + drawerSide : ""} ${burger && this.drawerOpen ? "drawer-open" : ""}"
                    style="${style}"
                >
                    ${this.stripOn ? html`<div class="strip" part="strip">
                        <div
                            class="cells"
                            part="cells"
                            role="tablist"
                            aria-orientation="${vertical ? "vertical" : "horizontal"}"
                            @keydown="${(e) => this.key(e)}"
                        >
                            ${this.cells.map((c) => {
                                // Hidden by "Hide below": on a page it is already out of this list, so this is
                                // the editor, where it is drawn faded and can still be selected.
                                const hidden = !!c.hideBelow && room > 0 && room < c.hideBelow;

                                // A layout cell: its frame fills the room its own Width asks for.
                                if (c.kind === "layout") {
                                    return this.renderSlot(c.value, {
                                        class: "cell-slot" + (hidden ? " is-hidden" : ""),
                                        style: "flex:" + flexOf(c.width) + ";"
                                    });
                                }

                                const sel = !!cur && cur.value === c.value;
                                const off = c.disabled || !!p.disabled;

                                return html`
                                    <button
                                        class="tab ${hidden ? "is-hidden" : ""}"
                                        part="tab"
                                        type="button"
                                        role="tab"
                                        id="${id(c.value)}"
                                        data-value="${c.value}"
                                        style="flex:${flexOf(c.width)};"
                                        aria-selected="${sel ? "true" : "false"}"
                                        aria-controls="p-${id(c.value)}"
                                        aria-disabled="${off ? "true" : "false"}"
                                        tabindex="${sel ? 0 : -1}"
                                        @click="${() => this.choose(c.value)}"
                                    >
                                        ${c.icon ? icon(c.icon) : nothing}
                                        <span class="txt">${c.label}</span>
                                    </button>
                                `;
                            })}
                        </div>
                    </div>` : nothing}

                    ${burger && !this.drawerOpen
                        ? html`
                            <button
                                class="burger burger-${drawerSide}"
                                part="burger"
                                type="button"
                                aria-label="Menu"
                                aria-expanded="false"
                                @click="${() => this.openDrawer(true)}"
                            >${burgerIcon(p.burgerIcon)}</button>
                        `
                        : nothing}

                    ${burger && this.drawerOpen
                        ? html`
                            <button
                                class="scrim"
                                type="button"
                                aria-label="Close the menu"
                                @click="${() => this.openDrawer(false)}"
                            ></button>

                            <div class="drawer drawer-${drawerSide}" part="drawer">
                                <button
                                    class="burger is-close"
                                    part="burger"
                                    type="button"
                                    aria-label="Close the menu"
                                    aria-expanded="true"
                                    @click="${() => this.openDrawer(false)}"
                                ><i></i><i></i></button>

                                <div class="drawer-scroll">
                                    ${this.menuCells.map((c) => {
                                        // Hidden by "Hide below": on a page it is already out of this list, so
                                        // this is the editor, where it is drawn faded and can still be picked.
                                        const hidden = !!c.hideBelow && room > 0 && room < c.hideBelow;

                                        if (c.kind === "layout") {
                                            const sized = c.width !== "hug";
                                            return this.renderSlot(c.value, {
                                                class: "drawer-slot" + (sized ? " has-size" : "") + (hidden ? " is-hidden" : ""),
                                                style: sized ? "flex:" + flexOf(c.width) + ";" : ""
                                            });
                                        }

                                        const sel = !!cur && cur.value === c.value;
                                        const off = c.disabled || !!p.disabled;

                                        return html`
                                            <button
                                                class="drawer-tab ${hidden ? "is-hidden" : ""}"
                                                part="drawer-tab"
                                                type="button"
                                                role="tab"
                                                data-value="${c.value}"
                                                style="${c.width !== "hug" ? "flex:" + flexOf(c.width) + ";" : ""}"
                                                aria-selected="${sel ? "true" : "false"}"
                                                aria-disabled="${off ? "true" : "false"}"
                                                @click="${() => { this.choose(c.value); this.openDrawer(false); }}"
                                            >
                                                ${c.icon ? icon(c.icon) : nothing}
                                                <span class="txt">${c.label}</span>
                                            </button>
                                        `;
                                    })}
                                </div>
                            </div>
                        `
                        : nothing}

                    <div
                        class="panel"
                        part="panel"
                        role="tabpanel"
                        id="${cur ? "p-" + id(cur.value) : "p-none"}"
                        aria-labelledby="${cur ? id(cur.value) : nothing}"
                    >
                        ${cur
                            ? this.renderSlot(cur.value, { style: "position:absolute;inset:0;" })
                            : html`<div class="empty">No tabs</div>`}
                    </div>
                </div>
            `;
        }
    }
});
