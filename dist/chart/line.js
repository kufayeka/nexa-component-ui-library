import { html, asBinding, formatValue, formatParts, evaluateExpression } from "../../../nexa-sdk/nexa-component-sdk.js";
import { PREFIX, paletteProp, part, defineUI } from "../core.js";
import { fieldOf, chartCommon, opt, NOTATIONS, DECIMALS, DASHES, notationOf, numOr, niceNum } from "./core.js";
import { getNiceTimeStep, parseTimeWindow, SPANS, WINDOWS, spanMs, timeOf, parts, pad2, clock, relative, DAYS, MONTHS } from "./time.js";
import { TimeSeriesRingBuffer, lowerBoundRing, upperBoundRing, M4Decimator } from "./buffer.js";
import { xlsxBlob } from "./export.js";
import { TimeChartElement } from "./time-chart.js";
import { timeProps, zoomProps, rangeBarProps, annotationProps, exportProps, timeEvents, timeActions } from "./props.js";
import { legendProps, legendTemplate, legendPlace, fillLegend, placeInsideLegend } from "./legend.js";
import { parseValueMap } from "./readout.js";
import { typicalStep } from "./spacing.js";

import { valueOrNaN, gapSpec, splitRuns, bridgesOf, missingProps, missingFields } from "./gaps.js";
import { OWN_ONLY_KEYS, axisFields, ownAxisOnly, yAxisField, axesProp, resolveAxes, axisKeyOf, groupByAxis, sideOf, scaleRange, unionRange } from "./axes.js";

const common = chartCommon;

// =============================================================================
// Nexa Line Chart Component Definition (v3: series are Logic targets)
// =============================================================================
//
// In Logic, a chart is:
//   - ONE "Update chart" node: the chart's own props (time range, time axis, axes, tooltip,
//     legend, thresholds, zoom & pan, export…) and its actions (Follow live, Show a range, Export);
//   - per series, its OWN Update node (its props + Append / Replace / Clear / Show / Hide) and its
//     OWN message: a series field bound to Message reads what ITS node got (two series can both
//     read msg.payload, each from its own node);
//   - events of the chart (range change, live / paused, hover, click, range select, legend) and of
//     each series (point click, threshold crossed, stale, resume).
// A series' data: its Live value (a tag / a variable: every new value is a point, x = now) and/or its
// Update node's Append / Replace. Every point kept (Float64), drawn at pixel accuracy (M4 + LOD).

const NO_AXES = [];   // one empty list (a chart with no Axes): the same one every time, so the caches that compare lists by identity hold

const SERIES_BASE = {
    name: { type: "string", label: "Name", default: "Series" },
    id: {
        type: "string", label: "Id", default: "", bindable: false,
        help: "Fixed (renaming the series keeps it): its Update node and events find the series by it."
    },
    visible: { type: "boolean", label: "Visible", default: true },
    legend: { type: "boolean", label: "In the legend", default: true },

    live: {
        type: "tag", access: "read", section: "Data", label: "Live value",
        help: "A tag or a variable: every new value is one more point (its time = now). A {x, y} or a list of them is added as it is. Points from Logic: this series' Update node (Append / Replace)."
    },
    xField: { type: "string", section: "Data", label: "Time field (x)", default: "x", bindable: false, help: "In the points a message brings: [{x, y}, …]." },
    yField: { type: "string", section: "Data", label: "Value field (y)", default: "y", bindable: false },
    maxPoints: {
        type: "number", section: "Data", label: "Points kept", default: 10000, min: 50, max: 2000000, step: 500,
        help: "A ring: past it, the oldest go. 16 bytes a point (1 000 000 = 16 MB)."
    },
    ...missingFields(),
    staleAfter: {
        type: "number", section: "Data", label: "Stale after (ms without data)", default: 0, min: 0, step: 1000,
        help: "0 = never. No new point for this long: the series fires On Stale (and On Resume when data comes back)."
    },
    timeShift: {
        type: "enum", section: "Data", label: "Time shift", default: "",
        options: opt([["", "None"], ["1h", "+1 hour"], ["1d", "+1 day (yesterday over today)"], ["7d", "+1 week"], ["30d", "+30 days"]]),
        help: "Draws the series later by this much: yesterday's curve over today's, to compare."
    },

    variant: {
        type: "enum", section: "Line", label: "Interpolation", default: "",
        options: opt([["", "The chart's default"], ["line", "Linear (straight lines)"], ["smooth", "Smooth (curved, never overshoots)"], ["step", "Step (digital: holds the value)"],
            ["auto", "Automatic: step for on / off and whole numbers, else linear"], ["bars", "Bars"], ["points", "Points only"]]),
        help: "How points are joined. Step holds a value until the next one: on / off signals, counters, modes. Automatic picks step while every value is a whole number."
    },
    step: {
        type: "enum", section: "Line", label: "Step at", default: "after", options: opt([["after", "After the point (Standard)"], ["before", "Before the point"], ["center", "Half way"]]),
        visibleWhen: (s, p) => ["step", "auto"].indexOf(s.variant || s.interpolation || (p && p.defaultInterpolation)) !== -1
    },
    color: { type: "color", section: "Line", label: "Colour", default: "", tokens: "colors", help: "A hex colour, or a theme token (◆). Empty: the next colour of the theme's chart palette." },
    width: { type: "number", section: "Line", label: "Width", default: 2, min: 0.5, max: 10, step: 0.5, unit: "px" },
    dash: { type: "enum", section: "Line", label: "Dash", default: "solid", options: opt([["solid", "Solid"], ["dashed", "Dashed"], ["dotted", "Dotted"]]) },
    opacity: { type: "number", section: "Line", label: "Opacity", default: 1, min: 0, max: 1, step: 0.05 },

    fill: { type: "enum", section: "Fill", label: "Fill", default: "none", options: opt([["none", "None"], ["gradient", "Gradient"], ["solid", "Solid"]]) },
    fillOpacity: { type: "number", section: "Fill", label: "Fill opacity", default: 0.25, min: 0, max: 1, step: 0.05, visibleWhen: (s) => s.fill && s.fill !== "none" },

    points: { type: "boolean", section: "Points", label: "Show the points", default: false },
    pointShape: { type: "enum", section: "Points", label: "Shape", default: "circle", options: opt([["circle", "Circle"], ["square", "Square"], ["diamond", "Diamond"]]) },
    pointRadius: { type: "number", section: "Points", label: "Size", default: 3, min: 1, max: 12, unit: "px" },

    // ---- its own Y axis (every series has one; Hidden: not drawn, its scale is still its own) ----
    axis: {
        type: "enum", section: "Axis", label: "Position", default: "left",
        options: opt([["left", "Left"], ["right", "Right"], ["off", "Hidden (no axis drawn)"]]),
        help: "Every series has its own Y axis and scale. Several on one side stand side by side: the first series in the list is closest to the chart."
    },
    axisTitle: { type: "string", section: "Axis", label: "Title", default: "", help: "Above the axis. Empty: its unit." },
    axisTitleColor: { type: "color", section: "Axis", label: "Title colour", default: "", help: "Empty: the series' colour (a single axis: the text colour)." },
    unit: { type: "string", section: "Axis", label: "Unit (°C, kW, %)", default: "", help: "In the tooltip and the legend, and above the axis when it has no title." },

    softMin: { type: "number", section: "Axis/Range", label: "Soft min (grows with the data)", default: "" },
    softMax: { type: "number", section: "Axis/Range", label: "Soft max (grows with the data)", default: "" },
    min: { type: "number", section: "Axis/Range", label: "Hard min (fixed, clips)", default: "" },
    max: { type: "number", section: "Axis/Range", label: "Hard max (fixed, clips)", default: "" },
    zeroCenter: {
        type: "boolean", section: "Axis/Range", label: "Zero in the middle (− and +)", default: false,
        help: "The axis is symmetric around 0 (a deviation, a flow in and out), with a line at 0. Hard min / max still win."
    },

    notation: { type: "enum", section: "Axis/Numbers", label: "Notation", default: "standard", options: opt(NOTATIONS) },
    decimals: { type: "enum", section: "Axis/Numbers", label: "Decimals", default: "auto", options: opt(DECIMALS) },
    separators: {
        type: "enum", section: "Axis/Numbers", label: "Separators", default: "locale",
        options: opt([["locale", "The page's language"], ["dot", "1,234.5"], ["comma", "1.234,5"]])
    },
    thousands: { type: "boolean", section: "Axis/Numbers", label: "Thousands separator", default: true },
    valueMap: {
        type: "string", section: "Axis/Numbers", label: "Value texts", default: "", bindable: false,
        help: "A text for a value: 0=Off, 1=Run, 2=Fault. Shown in the tooltip, the legend and on the axis (its ticks are then those values)."
    },

    axisLine: { type: "boolean", section: "Axis/Spine", label: "Show the spine and ticks", default: true },
    axisLineColor: {
        type: "color", section: "Axis/Spine", label: "Colour", default: "",
        help: "Empty: the series' colour (a single axis: the grid colour).", visibleWhen: (s) => s.axisLine !== false
    },
    axisLineWidth: { type: "number", section: "Axis/Spine", label: "Width", default: 1, min: 0.5, max: 6, step: 0.5, unit: "px", visibleWhen: (s) => s.axisLine !== false },
    axisLineDash: {
        type: "enum", section: "Axis/Spine", label: "Style", default: "solid",
        options: opt([["solid", "Solid"], ["dashed", "Dashed"], ["dotted", "Dotted"]]), visibleWhen: (s) => s.axisLine !== false
    },

    tooltip: { type: "boolean", section: "Tooltip", label: "In the tooltip", default: true },
    tooltipMode: { type: "enum", section: "Tooltip", label: "Text", default: "simple", options: opt([["simple", "Simple"], ["expression", "Expression"]]) },
    tooltipLabel: { type: "string", section: "Tooltip", label: "Label", default: "", help: "Empty: the name.", visibleWhen: (s) => s.tooltipMode !== "expression" },
    prefix: { type: "string", section: "Tooltip", label: "Before the value", default: "", visibleWhen: (s) => s.tooltipMode !== "expression" },
    suffix: { type: "string", section: "Tooltip", label: "After the value", default: "", help: "The unit follows it.", visibleWhen: (s) => s.tooltipMode !== "expression" },
    expression: {
        type: "string", section: "Tooltip", label: "Expression", bindable: false, default: "{name}: fmt({value}) \" \" {unit}", visibleWhen: (s) => s.tooltipMode === "expression",
        help: "{value} {name} {unit} {time} {delta} (from the point before) {min} {max} {avg} (shown); [series]{s2} = another series at that time. fmt(x, \"compact\" | \"si\", decimals, unit), round(x, 2). Example: {name} \": \" fmt({value}) \" (Δ \" fixed({delta}, 1) \")\""
    }
};

// the series' fields: its choice of Y axis first in the Axis section, and its own axis fields only while it has its own axis (./axes.js)
const SERIES_FIELDS = {};
Object.keys(SERIES_BASE).forEach((k) => {
    if (k === "axis") SERIES_FIELDS.yAxis = yAxisField();
    SERIES_FIELDS[k] = OWN_ONLY_KEYS.indexOf(k) !== -1 ? ownAxisOnly(SERIES_BASE[k]) : SERIES_BASE[k];
});
// an axis of the Axes list: the series' axis fields, as they were before the rule above
const AXIS_FIELDS = axisFields(SERIES_BASE);
const axisDefaults = () => { const o = {}; Object.keys(AXIS_FIELDS).forEach((k) => { o[k] = AXIS_FIELDS[k].default; }); return o; };

function seriesDefaults() {
    const o = {};
    Object.keys(SERIES_FIELDS).forEach((k) => { o[k] = SERIES_FIELDS[k].default; });
    delete o.live;
    return o;
}

const THRESHOLD_FIELDS = {
    value: { type: "number", label: "Value", default: 0 },
    kind: {
        type: "enum", label: "Kind", default: "line",
        options: opt([["line", "Line only (a setpoint)"], ["upper", "Upper limit (at or above it: past it)"], ["lower", "Lower limit (at or below it: past it)"], ["band", "Band (a zone from Value to To)"]]),
        help: "A limit colours the values past it in an Excel export (its colour). A band shades a zone: the normal range, a target, a warning zone."
    },
    to: { type: "number", label: "To", default: "", visibleWhen: (t) => t.kind === "band", help: "The band's other edge (above or below Value)." },
    shade: {
        type: "boolean", label: "Shade past the limit", default: false, visibleWhen: (t) => t.kind === "upper" || t.kind === "lower",
        help: "Tints the area beyond the limit (above an upper one, below a lower one)."
    },
    label: { type: "string", label: "Label", default: "" },
    series: {
        type: "enum", label: "On the scale of", default: "",
        options: (p) => [{ value: "", label: "The first series" }].concat((Array.isArray(p && p.series) ? p.series : [])
            .filter((x) => x && x.id).map((x) => ({ value: x.id, label: (x.name || x.id) + " (" + x.id + ")" }))),
        help: "The series whose Y axis the line follows; that series fires On Threshold Crossed."
    },
    color: {
        type: "color", label: "Colour", default: "", tokens: "colors",
        help: "A hex colour, or a theme token (◆). Empty: the theme's status colour (a limit: error; a band: warning; a setpoint: info)."
    },
    dash: { type: "enum", label: "Dash", default: "dashed", options: opt([["solid", "Solid"], ["dashed", "Dashed"], ["dotted", "Dotted"]]) }
};


export const lineChart = defineUI({
    ...common,
    id: PREFIX + "line-chart",
    label: "Line Chart",
    icon: "fa fa-line-chart",
    size: { w: 600, h: 320 },
    help: "Time-series chart. The chart has one Update node (its own props); every series has its own Update node, message and events. Every point kept, drawn at pixel accuracy.",
    version: 4,

    migrate(p, from) {
        const has = (v) => v !== undefined && v !== null && v !== "";
        // v1: one series in flat props -> series[0] (props that already have series: not a v1 chart)
        if (from < 2 && !Array.isArray(p.series)) {
            const fb = p.__fallback || {};
            const s = Object.assign(seriesDefaults(), { id: "s1", name: p.label || "Series 1", fill: p.areaFill === false ? "none" : "gradient" });
            if (p.unit) s.unit = p.unit;
            if (p.lineColor) s.color = p.lineColor;
            if (p.lineWidth !== undefined) s.width = p.lineWidth;
            if (p.showPoints) s.points = true;
            if (p.pointRadius !== undefined) s.pointRadius = p.pointRadius;
            if (p.xField) s.xField = p.xField;
            if (p.yField) s.yField = p.yField;
            if (p.maxPoints !== undefined) s.maxPoints = p.maxPoints;
            if (has(p.inputData)) s.data = asBinding(p.inputData, fb.inputData);
            if (has(p.inputPoint)) s.point = asBinding(p.inputPoint, fb.inputPoint);
            p.series = [s];
            ["data", "inputData", "inputPoint", "label", "unit", "lineColor", "lineWidth", "areaFill", "showPoints", "pointRadius", "xField", "yField", "maxPoints"].forEach((k) => { delete p[k]; });
            if (p.__fallback) {
                delete p.__fallback.inputData;
                delete p.__fallback.inputPoint;
                if (!Object.keys(p.__fallback).length) delete p.__fallback;
            }
        }
        // v2: a series' Data / Point -> its Live value (Point first); fixed axis ranges -> hard min / max;
        // tooltip decimals -> its number format
        if (from < 3) {
            (Array.isArray(p.series) ? p.series : []).forEach((s, i) => {
                if (!s || typeof s !== "object") return;
                const live = has(s.point) && !(s.point && s.point.$bind && !s.point.$bind.length) ? s.point : has(s.data) && s.data && !(s.data.$bind && !s.data.$bind.length) ? s.data : undefined;
                if (live !== undefined) s.live = live;
                delete s.point;
                delete s.data;
                if (!s.id) s.id = "s" + (i + 1);
            });
            if (p.tooltipMode === "shared" || p.tooltipMode === "nearest" || p.tooltipMode === "off") { p.tooltipShows = p.tooltipMode; delete p.tooltipMode; }
        }
        // v3: the chart's left / right axis settings -> each series on that side; scale / group gone
        // (every series has its own axis); a threshold's side -> the first series on that side
        if (from < 4) {
            const list = Array.isArray(p.series) ? p.series : [];
            const sideOf = (x) => (x && x.axis === "right" ? "right" : x && (x.axis === "off" || x.axis === "none") ? "off" : "left");
            const firstOn = {};
            list.forEach((x) => {
                if (!x || typeof x !== "object") return;
                const side = sideOf(x);
                if (side === "off") x.axis = "off";
                if (!firstOn[side]) firstOn[side] = x;
                const sd = side === "off" ? null : side;
                if (sd) {
                    if (has(p[sd + "SoftMin"]) && !has(x.softMin)) x.softMin = p[sd + "SoftMin"];
                    if (has(p[sd + "SoftMax"]) && !has(x.softMax)) x.softMax = p[sd + "SoftMax"];
                    if (has(p[sd + "Min"]) && !has(x.min)) x.min = p[sd + "Min"];
                    if (has(p[sd + "Max"]) && !has(x.max)) x.max = p[sd + "Max"];
                    if ((!x.notation || x.notation === "axis") && has(p[sd + "Notation"])) x.notation = p[sd + "Notation"];
                    if ((!x.decimals || x.decimals === "axis") && has(p[sd + "Decimals"])) x.decimals = p[sd + "Decimals"];
                }
                if (x.notation) x.notation = notationOf(x.notation);
                if (x.decimals === "axis") x.decimals = "auto";
                if (has(p.separators) && !has(x.separators)) x.separators = p.separators;
                if (typeof p.thousands === "boolean" && typeof x.thousands !== "boolean") x.thousands = p.thousands;
                if (!has(x.variant) && has(x.interpolation)) x.variant = x.interpolation;
                delete x.interpolation;
                delete x.axisScale;
                delete x.axisGroup;
            });
            ["left", "right"].forEach((side) => {
                const first = firstOn[side];
                if (first && has(p[side + "Title"]) && !has(first.axisTitle)) first.axisTitle = p[side + "Title"];
                ["Title", "Notation", "Decimals", "SoftMin", "SoftMax", "Min", "Max"].forEach((k) => { delete p[side + k]; });
            });
            delete p.separators;
            delete p.thousands;
            (Array.isArray(p.thresholds) ? p.thresholds : []).forEach((t) => {
                if (!t || typeof t !== "object" || t.series !== undefined) return;
                const on = firstOn[t.axis === "right" ? "right" : "left"];
                t.series = on && on !== list[0] && on.id ? on.id : "";
                delete t.axis;
            });
            if (Array.isArray(p.annotations)) p.annotations = p.annotations.filter((a) => a && typeof a === "object");
        }
        return p;
    },

    groups: ["Series", "Axes", "Data", "Time axis", "Tooltip", "Legend", "Thresholds", "Annotations", "Zoom & pan", "Export", "Style", "Behaviour"],

    properties: {
        ...timeProps(),
        ...missingProps("Data"),
        ...zoomProps(),
        ...rangeBarProps(),
        ...exportProps({ thresholds: true }),
        ...annotationProps(),
        axes: axesProp(AXIS_FIELDS, axisDefaults()),
        series: {
            type: "list", group: "Series", label: "Series", noun: "series",
            help: "Each series has its own Update node, message and events in Logic (Events tab). The order is the layer order: the first is drawn under the others.",
            default: [Object.assign(seriesDefaults(), { id: "s1", name: "Series 1" })],
            item: {
                fields: SERIES_FIELDS, noun: "series",
                // a Logic target of its own: its Update node, its message, its actions and events
                target: true,
                // a new series: the next number, a fixed Id (s1, s2 … never reused)
                create: (items) => {
                    let n = items.length + 1;
                    const ids = new Set(items.map((x) => x && x.id));
                    while (ids.has("s" + n)) n++;
                    return Object.assign(seriesDefaults(), { id: "s" + n, name: "Series " + n });
                },
                actions: {
                    appendPoints: {
                        label: "Append points", help: "Adds points to this series (any order: a late point goes in its place).",
                        example: "{ \"x\": 1727852400000, \"y\": 21.5 }  or  [{x, y}, …]  or  21.5 (time = now)"
                    },
                    replacePoints: {
                        label: "Replace points", help: "Replaces everything the series holds: a query result, a batch's history.",
                        example: "[{ \"x\": 1727852400000, \"y\": 21.5 }, …]"
                    },
                    clear: { label: "Clear", help: "Empties this series." },
                    show: { label: "Show", help: "Shows this series (as its legend entry would)." },
                    hide: { label: "Hide", help: "Hides this series; its data is kept." }
                },
                events: {
                    pointClick: { label: "On Point Click", payload: { x: "number", y: "number" }, help: "A click on one of its points: the time and the value." },
                    thresholdCross: {
                        label: "On Threshold Crossed", payload: { direction: "string", value: "number", threshold: "number", label: "string" },
                        help: "A new value crossed a threshold of its axis: direction \"up\" / \"down\". An alarm without a script."
                    },
                    stale: { label: "On Stale", payload: { since: "number" }, help: "No new point for longer than its Stale after: a sensor that went quiet." },
                    resume: { label: "On Resume", payload: { gap: "number" }, help: "Data again after On Stale: how long it was quiet (ms)." }
                }
            }
        },



        tooltipShows: {
            type: "enum", group: "Tooltip", label: "Shows", default: "shared",
            options: opt([["shared", "Together: every series with a point at that time"], ["nearest", "Alone: only the series under the cursor"], ["off", "Nothing"]]),
            help: "Together: one tooltip lists every series that has a point at the cursor's time, whatever its axis. Alone: only the line nearest to the cursor."
        },
        matchWithin: {
            type: "number", group: "Tooltip", label: "Together when their times are within (ms)", default: 0, min: 0, step: 100,
            help: "How far from the cursor's time a series' point may be to join the tooltip. 0 = automatic (each series' own spacing: a slow series still shows next to a fast one).",
            visibleWhen: (p) => p.tooltipShows !== "nearest" && p.tooltipShows !== "off"
        },

        ...legendProps({ value: "last" }),

        thresholds: {
            type: "list", group: "Thresholds", label: "Thresholds", noun: "threshold", default: [],
            help: "Horizontal lines and bands: a limit, a setpoint, a normal range. A series crossing one (a band: either edge) fires its On Threshold Crossed.", item: { fields: THRESHOLD_FIELDS, noun: "threshold" }
        },



        colorPalette: paletteProp("primary"),
        showGrid: { type: "boolean", default: true, group: "Style", label: "Grid" },
        axisGap: {
            type: "number", group: "Style", label: "Axis gap", default: 8, min: 0, max: 60, step: 1, unit: "px",
            help: "Spacing between adjacent Y-axis columns when multiple axes are shown."
        },
        defaultInterpolation: {
            type: "enum", group: "Style", label: "Default interpolation", default: "line",
            options: opt([["line", "Linear"], ["smooth", "Smooth (curved)"], ["step", "Step (digital)"], ["auto", "Automatic: step for whole numbers, else linear"]]),
            help: "How a series joins its points when it does not choose its own Interpolation."
        },
        lastValue: {
            type: "boolean", group: "Style", label: "Last value at the end of each line", default: false,
            help: "A label in the series' colour at the plot's right edge: the newest value is always readable (ISA-101), also when the legend is off. Only while the newest point is in view."
        }
    },

    parts: {
        chart: part("Chart canvas container", "chart"),
        legend: part("Legend", "legend")
    },

    events: {
        ...timeEvents(),
        hover: { label: "On Hover", payload: { time: "number", values: "object" }, help: "The time under the cursor and each series' value there: share a crosshair with other charts through a variable." },
        click: { label: "On Click", payload: { time: "number", values: "object" }, help: "A click in the chart (not a drag): its time and the values there." },
        seriesToggle: { label: "On Series Toggle", payload: { series: "string", visible: "boolean" }, help: "The viewer showed / hid a series in the legend." }
    },

    // Its Logic: ONE data node ("Line data", the setData action below) that appends a point or replaces everything shown, with each
    // value's place in a point typed by the person (time <- "ts", Shift 1 <- "line1"); its settings (the inspector); its commands
    // (the Line actions node: the actions listed here); and its events. Data, look and commands never share a node.
    logic: {
        data: {
            action: "setData", label: "Line data", shape: "points",
            example: { ts: "2026-12-07T08:01:00", line1: 42, line2: 17 },
            help: "Append: one point, an object { ts, line1, … }. Replace: a list of points [{ ts, line1, … }, …], everything shown is swapped for them."
        },
        actions: ["showLast", "setRange", "followLive", "clearAll", "clear", "show", "hide", "exportData", "addAnnotation", "clearAnnotations"]
    },

    actions: {
        ...timeActions(),
        setData: {
            label: "Set data", help: "What the Line data node sends: { data, mode: \"append\" | \"replace\", time, fields: { seriesId: field } }. data = one point (an object) or a list of points.",
            example: "{ \"data\": { \"ts\": 1733558460000, \"line1\": 42 }, \"mode\": \"append\", \"time\": \"ts\", \"fields\": { \"s1\": \"line1\" } }"
        },
        clearAll: { label: "Clear every line" },
        clear: { label: "Clear one line", params: { series: "string" }, help: "Empties that line (its name or Id)." },
        show: { label: "Show a line", params: { series: "string" }, help: "Shows that line (its name or Id), as its legend entry would." },
        hide: { label: "Hide a line", params: { series: "string" }, help: "Hides that line (its name or Id); its data is kept." }
    },

    view: class extends TimeChartElement {

        decimator = new M4Decimator(2048);
        _navDecimator = new M4Decimator(1024);
        _series = new Map();      // key -> { buf, lastLive, dx, dy, n, demo, lastAt, stale }
        _hidden = new Set();

        get ringBuffer() { const l = this.seriesList(); return l.length ? this._state(l[0]).buf : new TimeSeriesRingBuffer(50); }

        // a series gone quiet: On Stale (checked every second; live pages only: the mode is known
        // when it ticks, not yet when mounted)
        mounted() {
            this.every(1000, () => { if (!this.isEditor) this._checkStale(); });
        }

        // every change of a prop, one by one: a live value is taken here (not in updated(): Lit batches)
        propsChanged() { this.prepareData(); }

        // ---- series ----------------------------------------------------------------------------
        // the series with their defaults (cached while the props are the same)
        // the chart's axes by Id (cached while the list is the same)
        _axes() {
            const raw = Array.isArray(this.p && this.p.axes) ? this.p.axes : NO_AXES;
            const c = this._axc;
            if (c && c.raw === raw) return c.map;
            const map = resolveAxes(raw, axisDefaults(), (o) => { o.notation = notationOf(o.notation); o._map = parseValueMap(o.valueMap); });
            this._axc = { raw, map };
            return map;
        }

        seriesList() {
            const raw = Array.isArray(this.p && this.p.series) ? this.p.series : [];
            const defInterp = (this.p && this.p.defaultInterpolation) || "line";
            const axes = this._axes();
            const c = this._sl;
            if (c && c.raw === raw && c.defInterp === defInterp && c.axes === axes) return c.list;
            const d = seriesDefaults();
            const list = raw.map((s, i) => {
                const o = Object.assign({}, d, s && typeof s === "object" ? s : {});
                o.variant = o.variant || o.interpolation || defInterp;
                o.notation = notationOf(o.notation);
                o._i = i;
                o._key = String(o.id || "#" + i);
                o._shift = spanMs(o.timeShift);
                // its axis: one of the chart's (series that pick the same one share its scale and its drawn axis), or its own (its key)
                const ax = axisKeyOf(o, axes) ? axes.get(String(o.yAxis)) : null;
                o._ax = ax ? ax._ax : o._key;
                o._side = sideOf(ax || o);
                o._map = parseValueMap(o.valueMap);
                return o;
            });
            this._sl = { raw, defInterp, axes, list };
            return list;
        }

        _state(s) {
            let st = this._series.get(s._key);
            if (!st) {
                st = { buf: new TimeSeriesRingBuffer(Math.max(50, numOr(s.maxPoints, 10000))), lastLive: undefined, dx: null, dy: null, n: 0, demo: false, lastAt: 0, stale: false, allInt: true };
                this._series.set(s._key, st);
            }
            return st;
        }

        _target(s) { return { list: "series", id: s.id || s._key }; }

        /** A series by its Id, its name or its index (none: the first). */
        findSeries(ref) {
            const list = this.seriesList();
            if (ref && typeof ref === "object" && ref.id !== undefined) ref = ref.id;
            if (ref === undefined || ref === null || ref === "") return list[0] || null;
            const byIndex = typeof ref === "number" || /^\d+$/.test(String(ref)) ? list[Number(ref)] : null;
            return list.find((s) => s.id && s.id === String(ref)) || list.find((s) => s.name === String(ref)) || byIndex || null;
        }

        prepareData() {
            const list = this.seriesList();
            const live = new Set();
            let dirty = false;
            for (const s of list) {
                live.add(s._key);
                const st = this._state(s);
                const cap = Math.max(50, numOr(s.maxPoints, 10000));
                if (st.buf.capacity !== cap) { st.buf.setCapacity(cap); dirty = true; }
                // the live value: every new value is a point (the same value object again is not)
                const v = s.live;
                if (v === null || (v === undefined && st.lastLive !== undefined)) {
                    // null / undefined after a value: the value is MISSING now (a 0 would be a value); once, until a value comes again
                    if (st.lastLive !== undefined && st.lastLive !== null) {
                        st.lastLive = null;
                        if (this._add(s, st, [null]).gone) dirty = true;
                    }
                } else if (v !== undefined && v !== "" && v !== "???" && v !== st.lastLive && !(typeof v === "object" && v.$bind)) {
                    st.lastLive = v;
                    if (this._add(s, st, Array.isArray(v) ? v : [v]).added) dirty = true;
                }
                // (only once the host said it is the editor: before that, the mode is not known)
                if (this._ctx && this._ctx.mode === "editor" && st.buf.count === 0) { this._demo(st, s._i); dirty = true; }
            }
            for (const k of Array.from(this._series.keys())) if (!live.has(k)) { this._series.delete(k); dirty = true; }
            if (dirty) { this.scheduleDraw(); this.requestUpdate(); }
        }

        // points into a series: {x, y} / a number (time = now); the newest one is checked against the
        // thresholds (On Threshold Crossed) and wakes a stale series (On Resume).
        // A value that is null / undefined / "" is MISSING, never a 0: it is no point, it is remembered as a break (./gaps.js).
        // -> { added: points, gone: breaks }
        _add(s, st, pts) {
            if (st.demo) { st.buf.clear(); st.demo = false; st.allInt = true; }
            const xf = s.xField || "x", yf = s.yField || "y";
            let added = 0, gone = 0, prevY = st.buf.count ? st.buf.getY(st.buf.count - 1) : NaN, lastY = NaN;
            for (const p of pts) {
                let x, y;
                if (p === null || p === undefined) { x = Date.now(); y = NaN; }
                else if (typeof p === "object") { x = Number(p[xf]); y = valueOrNaN(p[yf]); }
                else { x = Date.now(); y = valueOrNaN(p); }
                if (!Number.isFinite(x)) continue;
                if (!Number.isFinite(y)) { if (st.buf.markBreak(x)) gone++; continue; }
                if (st.buf.push(x, y)) { added++; lastY = y; if (st.allInt && !Number.isInteger(y)) st.allInt = false; }
            }
            if (added && !this.isEditor) {
                const now = Date.now();
                if (st.stale) { this.emit("resume", { gap: now - st.lastAt }, this._target(s)); st.stale = false; }
                st.lastAt = now;
                if (Number.isFinite(prevY)) this._crossings(s, prevY, lastY);
            }
            return { added, gone };
        }

        // the series a threshold follows: its id, or the first series
        _thresholdOf(t) {
            const list = this.seriesList();
            return t && t.series ? list.find((x) => x.id === t.series) || null : list[0] || null;
        }

        _crossings(s, from, to) {
            for (const t of Array.isArray(this.p.thresholds) ? this.p.thresholds : []) {
                const on = this._thresholdOf(t);
                if (!on || on._key !== s._key) continue;
                for (const v of t.kind === "band" ? [numOr(t.value, NaN), numOr(t.to, NaN)] : [numOr(t.value, NaN)]) {
                    if (!Number.isFinite(v)) continue;
                    if (from < v && to >= v) this.emit("thresholdCross", { direction: "up", value: to, threshold: v, label: t.label || "" }, this._target(s));
                    else if (from >= v && to < v) this.emit("thresholdCross", { direction: "down", value: to, threshold: v, label: t.label || "" }, this._target(s));
                }
            }
        }

        _checkStale() {
            const now = Date.now();
            for (const s of this.seriesList()) {
                const after = numOr(s.staleAfter, 0), st = this._state(s);
                if (after > 0 && st.lastAt && !st.stale && now - st.lastAt > after) {
                    st.stale = true;
                    this.emit("stale", { since: st.lastAt }, this._target(s));
                }
            }
        }

        // whole numbers only (Automatic interpolation: step): after a Replace, once
        _scanInt(st) {
            const b = st.buf;
            st.allInt = true;
            for (let i = 0; i < b.count; i++) if (!Number.isInteger(b.getY(i))) { st.allInt = false; return; }
        }

        // the interpolation drawn: Automatic = step while every value is a whole number
        _variantOf(s) {
            return s.variant === "auto" ? (this._state(s).allInt ? "step" : "line") : s.variant;
        }

        _demo(st, i) {
            const now = Date.now(), n = 240;
            for (let k = 0; k < n; k++) st.buf.push(now - (n - k) * 500, Math.round((50 + i * 15 + 18 * Math.sin(k / 18 + i * 1.3) + 6 * Math.sin(k / 5 + i)) * 10) / 10);
            st.demo = true;
            st.allInt = false;
        }

        // ---- the actions of ONE series (its own Update node): (params = msg.payload, target) ----
        _pointsOf(params) {
            if (params && typeof params === "object" && !Array.isArray(params) && Array.isArray(params.points)) return params.points;
            return Array.isArray(params) ? params : params === undefined || params === null || params === "" ? [] : [params];
        }

        appendPoints(params, target) {
            const s = this.findSeries(target || (params && params.series));
            if (!s) return 0;
            const { added, gone } = this._add(s, this._state(s), this._pointsOf(params));
            if (added || gone) { this.scheduleDraw(); this.requestUpdate(); }
            return added;
        }

        replacePoints(params, target) {
            const s = this.findSeries(target || (params && params.series));
            if (!s) return 0;
            const st = this._state(s);
            st.demo = false;
            st.buf.loadArray(this._pointsOf(params), s.xField || "x", s.yField || "y");
            this._scanInt(st);
            st.lastAt = Date.now();
            this.scheduleDraw();
            this.requestUpdate();
            return st.buf.count;
        }

        clear(params, target) {
            const s = this.findSeries(target || (params && params.series));
            if (!s) return;
            const st = this._state(s);
            st.buf.clear();
            st.allInt = true;
            this.scheduleDraw();
            this.requestUpdate();
        }

        show(params, target) { this._setVisible(target || (params && params.series), true); }
        hide(params, target) { this._setVisible(target || (params && params.series), false); }

        _setVisible(ref, on) {
            const s = this.findSeries(ref);
            if (!s) return;
            if (on) this._hidden.delete(s._key); else this._hidden.add(s._key);
            this.scheduleDraw();
            this.requestUpdate();
        }

        clearAll() {
            for (const st of this._series.values()) { st.buf.clear(); st.allInt = true; }
            this.viewRange = null;
            this.hover = null;
            this.scheduleDraw();
            this.requestUpdate();
        }

        /**
         * The Line data node's message (logic.data). `o.data` is one point (an object) or a list of points; each value is read from the
         * field the person typed for its line (`o.fields[seriesId]`; a line never given one reads its own name, so a new node works at
         * once; "" = the line is not fed). The time is the point's `o.time` field (ms, seconds, an ISO text or a Date), else now.
         *   mode "append": the points are added after the ones shown (a list is added whole: a PLC's buffered batch).
         *   mode "replace": everything shown is swapped for them, the lines no point feeds are emptied too.
         * -> { points, filled: [line names], skipped: [{ key, why }] }; each kind of problem is warned once in the browser console.
         */
        setData(o) {
            o = o || {};
            const out = { points: 0, filled: [], skipped: [] };
            const raw = o.data;
            const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : null;
            if (!list) {
                out.skipped.push({ key: "", why: raw === undefined || raw === null ? "no data in the message" : "not a point: " + JSON.stringify(raw) });
                this._warnOnce("shape", "Line data: a point is an object { ts, line1, … }; the message had " + (raw === undefined || raw === null ? "nothing" : JSON.stringify(raw)) + " at the path the node reads.");
                return out;
            }
            const fields = o.fields && typeof o.fields === "object" ? o.fields : {};
            const timeField = typeof o.time === "string" ? o.time.trim() : "";
            const replace = o.mode === "replace";
            const now = Date.now();
            const series = this.seriesList();
            const buckets = new Map(series.map((s) => [s._key, []]));
            const missingField = new Set();
            let badTime = 0;
            for (const pt of list) {
                if (!pt || typeof pt !== "object") continue;
                let x = now;
                if (timeField) { x = timeOf(fieldOf(pt, timeField)); if (!Number.isFinite(x)) { badTime++; continue; } }
                out.points++;
                for (const s of series) {
                    const typed = fields[s.id] !== undefined;
                    const f = typed ? String(fields[s.id]).trim() : String(s.name || s.id || "");
                    if (!f) continue;
                    const v = fieldOf(pt, f);
                    // a field the person typed and the point lacks is a slip worth saying; a line that only reads its own name is just not in this message
                    if (v === undefined) { if (typed) missingField.add(s.name || s.id); continue; }
                    buckets.get(s._key).push({ x, y: v });
                }
            }
            if (badTime) out.skipped.push({ key: timeField, why: badTime + " point" + (badTime === 1 ? "" : "s") + " without a time in " + timeField });
            missingField.forEach((n) => out.skipped.push({ key: n, why: "its field is not in the point" }));
            for (const s of series) {
                const pts = buckets.get(s._key), st = this._state(s);
                if (replace) {
                    st.demo = false;
                    st.buf.loadArray(pts.map((p) => ({ x: p.x, y: p.y })), "x", "y");
                    this._scanInt(st);
                    st.lastAt = now;
                    if (pts.length) out.filled.push(s.name || s.id);
                } else if (pts.length) {
                    // the points are { x, y } already: the line's own X / Y field names (for its Update node) do not apply here
                    const { added } = this._add(Object.assign({}, s, { xField: "x", yField: "y" }), st, pts);
                    if (added) out.filled.push(s.name || s.id);
                }
            }
            if (out.skipped.length) this._warnOnce("skip:" + out.skipped.map((x) => x.why.replace(/^\d+ points? /, "")).join("|"), "Line data skipped: " + out.skipped.map((x) => (x.key ? x.key + " - " : "") + x.why).join("; "));
            this.scheduleDraw();
            this.requestUpdate();
            return out;
        }

        _warnOnce(kind, text) { const w = this._warned || (this._warned = new Set()); if (w.has(kind)) return; w.add(kind); console.warn("[nexa-ui-line-chart] " + text); }

        // kept for v1 / v2 flows: the chart's Update node appending to a series named in params
        clearPoints() { this.clearAll(); }

        // the threshold a value is past (upper / lower limits of its series; the most extreme one)
        _pastLimit(s, v) {
            let best = null;
            for (const t of Array.isArray(this.p.thresholds) ? this.p.thresholds : []) {
                if (!t || (t.kind !== "upper" && t.kind !== "lower")) continue;
                const on = this._thresholdOf(t), tv = numOr(t.value, NaN);
                if (!on || on._key !== s._key || !Number.isFinite(tv)) continue;
                if (t.kind === "upper" && v >= tv && (!best || best.kind !== "upper" || tv > numOr(best.value, -Infinity))) best = t;
                if (t.kind === "lower" && v <= tv && (!best || (best.kind === "lower" && tv < numOr(best.value, Infinity)))) best = t;
            }
            return best;
        }

        exportData(params) {
            const o = this._exportOpts(params);
            if (o.format === "png") return this.exportPNG(params);
            // an Annotation column when the chart has annotations at all (the same columns every time)
            if (o.annotations && !this._allAnnotations().length) o.annotations = false;
            const { list, from, to } = this._exportSpan(o.range);
            const utc = this.p.timeZone === "utc";
            const stamp = (ts) => { const q = parts(ts, utc); return q.y + "-" + pad2(q.mo + 1) + "-" + pad2(q.d) + " " + pad2(q.h) + ":" + pad2(q.mi) + ":" + pad2(q.s) + "." + String(q.ms).padStart(3, "0"); };
            // a row per time: [time, …a value per series (null: no point then), annotation]
            const times = new Map(), n = list.length;
            const rowAt = (x) => { let r = times.get(x); if (!r) { r = new Array(n + 1).fill(null); times.set(x, r); } return r; };
            list.forEach((s, c) => {
                const buf = this._state(s).buf;
                for (let i = 0; i < buf.count; i++) {
                    const x = buf.getX(i) + s._shift;
                    if (x >= from && x <= to) rowAt(x)[c] = buf.getY(i);
                }
            });
            if (o.annotations) {
                for (const a of this._allAnnotations()) {
                    if (a.time < from || a.time > to) continue;
                    const r = rowAt(a.time), text = a.label + (a.description ? " · " + a.description : "");
                    r[n] = r[n] ? r[n] + " | " + text : text;
                }
            }
            const xs = Array.from(times.keys()).sort((a, b) => a - b);
            const rows = xs.map((x) => [x].concat(times.get(x).slice(0, n), o.annotations ? [times.get(x)[n]] : []));
            const header = ["Time"].concat(list.map((s) => (s.name || s.id) + (s.unit ? " (" + s.unit + ")" : "")), o.annotations ? ["Annotation"] : []);
            let blob;
            if (o.format === "xlsx") {
                // a value past a limit: the limit's colour
                const fills = o.thresholds ? rows.map((r) => r.map((v, c) => { const t = c >= 1 && c <= n && v !== null ? this._pastLimit(list[c - 1], v) : null; return t ? this._thresholdColor(t) : null; })) : null;
                const lims = (Array.isArray(this.p.thresholds) ? this.p.thresholds : []).filter((t) => t && (t.kind === "upper" || t.kind === "lower"));
                const zone = utc ? "UTC" : ((() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return "local"; } })());
                const info = [["Chart", this._exportTitle() || "Line chart"], ["From", stamp(from)], ["To", stamp(to)], ["Range", o.range === "all" ? "Everything it holds" : "What was shown"],
                    ["Time zone", zone], ["Exported", stamp(Date.now())]]
                    .concat(list.map((s) => ["Series", (s.name || s.id) + (s.unit ? " (" + s.unit + ")" : "") + " — Id " + s.id]))
                    .concat(o.thresholds ? lims.map((t) => { const on = this._thresholdOf(t); return ["Threshold", (t.label ? t.label + ": " : "") + (t.kind === "upper" ? "≥ " : "≤ ") + t.value + (on ? " on " + (on.name || on.id) : "") + " (" + this._thresholdColor(t) + ")"]; }) : []);
                blob = xlsxBlob(header, rows, utc, { fills, info, textCols: o.annotations ? [n + 1] : [] });
            } else {
                // a comma as the decimal separator: ";" between the columns (as Excel there expects)
                const comma = formatValue(1.5, { separators: (list[0] && list[0].separators) || "locale", thousands: false }).indexOf(",") !== -1;
                const sep = comma ? ";" : ",";
                const q = (t) => '"' + String(t).replace(/"/g, '""') + '"';
                const cell = (v) => (v === null ? "" : comma ? String(v).replace(".", ",") : String(v));
                const lines = [header.map(q).join(sep)];
                rows.forEach((r) => lines.push([stamp(r[0])].concat(r.slice(1, n + 1).map(cell), o.annotations ? [r[n + 1] ? q(r[n + 1]) : ""] : []).join(sep)));
                blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
            }
            const name = this._getExportFileName(o.format, o.range);
            this._download(blob, name);
            this._lastExport = { name, rows: rows.length, columns: header.length, blob };
            this.scheduleDraw();
            return rows.length;
        }

        _visible() {
            return this.seriesList().filter((s) => s.visible !== false && !this._hidden.has(s._key) && this._state(s).buf.count > 0);
        }

        _bounds(list) {
            let minX = Infinity, maxX = -Infinity;
            for (const s of list) {
                const b = this._state(s).buf.getBounds();
                if (!b) continue;
                if (b.minX + s._shift < minX) minX = b.minX + s._shift;
                if (b.maxX + s._shift > maxX) maxX = b.maxX + s._shift;
            }
            return Number.isFinite(minX) ? { minX, maxX } : null;
        }

        _axisTitle(s) { return String(s.axisTitle || s.unit || ""); }

        // the plot's top and height: the ruler below it, the axis titles above it
        _vertical(height, titled) {
            const rh = this._rulerHeight(height), rulerGap = rh ? 6 : 0;
            const plotY = titled ? 24 : 14, padBottom = rh ? 6 : 8;
            return { plotY, plotH: Math.max(1, height - plotY - padBottom - rh - rulerGap), rh, rulerGap };
        }

        /**
         * layout = { left: [col], right: [col] }, a col per series axis ({ s, w, ticks, labels, title }),
         * innermost first. Without one: the last drawn (the pointer uses what is on the screen).
         */
        getPlotMetrics(width, height, layout) {
            const L = layout || (this._scale && this._scale.layout) || { left: [], right: [] };
            const gap = Math.max(0, numOr(this.p && this.p.axisGap, 8));
            const side = (cols) => (cols.length ? cols.reduce((a, c) => a + c.w, 0) + gap * (cols.length - 1) + 4 : 14);
            const padLeft = side(L.left), padRight = side(L.right);
            const v = this._vertical(height, L.left.concat(L.right).some((c) => c.title));
            const plotW = Math.max(1, width - padLeft - padRight);
            return {
                plotX: padLeft, plotY: v.plotY, plotW, plotH: v.plotH, padLeft, padRight, axisGap: gap,
                rulerX: padLeft, rulerY: v.plotY + v.plotH + v.rulerGap, rulerW: plotW, rulerH: v.rh
            };
        }

        _usesRight() {
            return this.seriesList().some((s) => s._side === "right" && s.visible !== false && !this._hidden.has(s._key));
        }

        colorOf(s) { return this._tok(s.color) || this.seriesColor(s._i); }

        // the colour of a drawn axis (when there are several): a series' own axis, its series' colour; a shared one: its own colour, else
        // its series' colour when it has one, else the text colour
        _axisColor(col) {
            if (!col.shared) return this.colorOf(col.s);
            return this._tok(col.s.color) || (col.members.length === 1 ? this.colorOf(col.members[0]) : this._colors().text);
        }

        // a threshold's colour: its own (hex or token), else the theme's status colour for its kind
        _thresholdColor(t) {
            return this._tok(t && t.color) || this.statusColor(t && t.kind === "band" ? "warning" : t && (t.kind === "upper" || t.kind === "lower") ? "error" : "info");
        }

        // a value as text: its Value text (0=Off) or the number with the series' format and unit
        fmtValue(s, y) {
            const t = s._map ? s._map.get(y) : undefined;
            return t !== undefined ? t : formatValue(y, this._seriesSpec(s), s.unit || "");
        }

        // ---- drawing ---------------------------------------------------------------------------
        _decimate(dec, s, vMinX, vMaxX, w, into) {
            const st = this._state(s), buf = st.buf, sh = s._shift;
            const startIdx = Math.max(0, lowerBoundRing(buf, vMinX - sh) - 1);
            const endIdx = Math.min(buf.count, upperBoundRing(buf, vMaxX - sh) + 1);
            const n = dec.decimate(buf, startIdx, endIdx, Math.max(1, Math.floor(w)), vMinX - sh, vMaxX - sh);
            const t = into || st;
            if (!t.dx || t.dx.length < n) { t.dx = new Float64Array(Math.max(n, 256)); t.dy = new Float64Array(Math.max(n, 256)); }
            for (let i = 0; i < n; i++) { t.dx[i] = dec.outX[i] + sh; t.dy[i] = dec.outY[i]; }
            t.n = n;
            return t;
        }

        // a series' data range in the time shown (its points just outside too: the line runs to them); null: none
        _dataRange(s, vMinX, vMaxX) {
            const buf = this._state(s).buf, sh = s._shift;
            if (!buf.count) return null;
            const i0 = Math.max(0, lowerBoundRing(buf, vMinX - sh) - 1), i1 = Math.min(buf.count, upperBoundRing(buf, vMaxX - sh) + 1);
            if (i1 <= i0) return null;
            const o = this._mm || (this._mm = { min: 0, max: 0, minAt: 0, maxAt: 0 });
            buf.rangeMinMax(i0, i1, o);
            return Number.isFinite(o.min) ? { lo: o.min, hi: o.max } : null;
        }

        // an axis' Y scale: the data range of its series (every one on a shared axis), then its soft limits, its padding, zero in the
        // middle and its hard limits (./axes.js). `spec`: the series (its own axis) or the axis of the list.
        _scaleOf(spec, members, vMinX, vMaxX) {
            const u = unionRange(members.map((m) => this._dataRange(m, vMinX, vMaxX)));
            return scaleRange(u ? u.lo : NaN, u ? u.hi : NaN, spec);
        }

        _seriesRange(s, vMinX, vMaxX) { return this._scaleOf(s, [s], vMinX, vMaxX); }

        _ticks(r, ph) {
            const n = Math.max(3, Math.min(6, Math.floor(ph / 45)));
            const span = r.hi - r.lo;
            let step = niceNum(span / n, false);
            // a step rounded UP can leave one tick in a range that is just wider than a nice number (22.8 .. 54.2 in steps of 20:
            // only 40): then the nearest nice step, which gives three or more
            const inside = (st) => Math.floor(r.hi / st + 1e-9) - Math.ceil(r.lo / st - 1e-9) + 1;
            if (step > 0 && inside(step) < 3) { const fine = niceNum(span / n, true); if (fine > 0 && fine < step && inside(fine) > inside(step)) step = fine; }
            const values = [];
            if (!(step > 0) || !Number.isFinite(step)) return values;
            for (let v = Math.ceil(r.lo / step) * step, k = 0; v <= r.hi + step * 1e-9 && k < 60; v += step, k++) values.push(Math.abs(v) < step * 1e-9 ? 0 : v);
            return values;
        }

        _drawInto(ctx, width, height, range) {
            this._clearCanvas(ctx, width, height);
            const list = this._visible();
            if (!list.length) { this._scale = null; if (!this._exporting) this._updateLegend(null); return; }
            const fb = this._bounds(list);
            if (!fb) return;
            this._full = fb;
            this._newest = fb.maxX;
            const { vMinX, vMaxX } = range || this.getEffectiveTimeRange(fb);
            if (!Number.isFinite(vMinX) || !Number.isFinite(vMaxX)) return;

            // a scale and a column per AXIS: its own for a series that has its own axis, the chart's for the series that picked it
            // (one scale covering all of them, one drawn axis); not drawn when hidden; innermost = first in the list
            const groups = groupByAxis(list, this._axes());
            const yr = {};
            for (const g of groups) yr[g.key] = this._scaleOf(g.spec, g.members, vMinX, vMaxX);
            const onSide = (side) => groups.filter((g) => sideOf(g.spec) === side);
            const titled = groups.some((g) => sideOf(g.spec) !== "off" && this._axisTitle(g.spec));
            const plotH0 = this._vertical(height, titled).plotH;
            const c = this._colors();
            ctx.font = "10px " + c.font;
            const col = (g) => {
                const s = g.spec, r = yr[g.key], spec = this._seriesSpec(s);
                // value texts: the ticks are those values (Off / Run), not round numbers
                const ticks = s._map ? Array.from(s._map.keys()).filter((v) => v >= r.lo && v <= r.hi).sort((a, b) => a - b) : this._ticks(r, plotH0);
                const labels = ticks.map((v) => (s._map && s._map.has(v) ? s._map.get(v) : formatValue(v, spec)));
                const title = this._axisTitle(s);
                let w = 0;
                for (const l of labels) w = Math.max(w, ctx.measureText(l).width);
                if (title) w = Math.max(w, ctx.measureText(title).width - 2);
                return { s, key: g.key, members: g.members, shared: g.shared, ticks, labels, title, w: Math.max(26, Math.ceil(w) + 10) };
            };
            const layout = { left: onSide("left").map(col), right: onSide("right").map(col) };
            const m = this.getPlotMetrics(width, height, layout);
            const { plotX, plotY, plotW, plotH } = m;

            for (const s of list) this._decimate(this.decimator, s, vMinX, vMaxX, plotW);
            const xSpan = Math.max(1, vMaxX - vMinX);
            const toX = (x) => plotX + ((x - vMinX) / xSpan) * plotW;
            const toY = (y, key) => { const r = yr[key]; return r ? plotY + plotH - ((y - r.lo) / (r.hi - r.lo)) * plotH : plotY + plotH; };
            this._scale = { vMinX, vMaxX, toX, toY, m, yr, layout };

            this.drawAxesAndGrid(ctx, m, vMinX, vMaxX, yr, layout);
            ctx.save();
            ctx.beginPath();
            ctx.rect(plotX, plotY, plotW, plotH);
            ctx.clip();
            if (this._selection) {
                const a = toX(Math.min(this._selection.from, this._selection.to)), b = toX(Math.max(this._selection.from, this._selection.to));
                ctx.fillStyle = "rgba(59, 130, 246, 0.14)";
                ctx.fillRect(a, plotY, b - a, plotH);
            }
            const ex = this._exporting;
            // the last values first (measured): the threshold labels keep clear of them
            const lv = this.p.lastValue ? this._lastValueItems(ctx, list, toX, toY, m, vMaxX) : null;
            this._labelRoom = lv && lv.items.length ? lv.room + 4 : 0;
            if (!(ex && ex.noThresholds)) this._drawBands(ctx, toY, plotX, plotY, plotW, plotH);
            for (const s of list) this._drawSeries(ctx, s, toX, toY, plotY, plotH);
            if (!(ex && ex.noThresholds)) this._drawThresholds(ctx, toY, plotX, plotW);
            if (!(ex && ex.noAnnotations)) this._drawAnnotations(ctx, toX, plotX, plotY, plotW, plotH, vMinX, vMaxX);
            this._drawHover(ctx, toX, toY, plotY, plotH);
            ctx.restore();
            if (lv) this._drawLastValues(ctx, lv.items, m);
            this._drawRuler(ctx, m, vMinX, vMaxX, list);
            if (!ex) {
                this._updateLegend(list, vMinX, vMaxX);
                if (legendPlace(this.p).inside) placeInsideLegend(this._plotEl(), m, width, height, this._labelRoom);
            }
        }

        // the runs of a series' drawn points: cut after a silence (gapAfter) and where a value was missing (breaks, in the buffer's time)
        _runs(st, gapAfter, breaks, shift) { return splitRuns(st.dx, st.n, gapAfter, breaks, shift); }
        // ... as the chart and the series say (./gaps.js)
        _runsOf(s, st, spec) {
            const sp = spec || gapSpec(this.p, s), state = st || this._state(s);
            return this._runs(state, sp.after, sp.nulls ? state.buf.breaksKept() : null, s._shift);
        }

        _tracePath(ctx, st, a, b, s, toX, toY) {
            const X = (i) => toX(st.dx[i]), Y = (i) => toY(st.dy[i], s._ax);
            const variant = this._variantOf(s);
            ctx.moveTo(X(a), Y(a));
            if (variant === "step") {
                const stepMode = s.step || "after";
                for (let i = a + 1; i < b; i++) {
                    if (stepMode === "before") ctx.lineTo(X(i - 1), Y(i));
                    else if (stepMode === "center") { const mx = (X(i - 1) + X(i)) / 2; ctx.lineTo(mx, Y(i - 1)); ctx.lineTo(mx, Y(i)); }
                    else ctx.lineTo(X(i), Y(i - 1));
                    ctx.lineTo(X(i), Y(i));
                }
                return;
            }
            if (variant === "smooth" && b - a > 2) {
                // monotone cubic (Fritsch–Carlson): smooth, never overshoots a peak
                const n = b - a, xs = new Float64Array(n), ys = new Float64Array(n), d = new Float64Array(n), t = new Float64Array(n);
                for (let k = 0; k < n; k++) { xs[k] = X(a + k); ys[k] = Y(a + k); }
                for (let k = 0; k < n - 1; k++) { const h = xs[k + 1] - xs[k]; d[k] = h ? (ys[k + 1] - ys[k]) / h : 0; }
                t[0] = d[0]; t[n - 1] = d[n - 2];
                for (let k = 1; k < n - 1; k++) t[k] = d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2;
                for (let k = 0; k < n - 1; k++) {
                    if (d[k] === 0) { t[k] = 0; t[k + 1] = 0; continue; }
                    const al = t[k] / d[k], be = t[k + 1] / d[k], q = al * al + be * be;
                    if (q > 9) { const tau = 3 / Math.sqrt(q); t[k] = tau * al * d[k]; t[k + 1] = tau * be * d[k]; }
                }
                for (let k = 0; k < n - 1; k++) {
                    const h = (xs[k + 1] - xs[k]) / 3;
                    ctx.bezierCurveTo(xs[k] + h, ys[k] + t[k] * h, xs[k + 1] - h, ys[k + 1] - t[k + 1] * h, xs[k + 1], ys[k + 1]);
                }
                return;
            }
            for (let i = a + 1; i < b; i++) ctx.lineTo(X(i), Y(i));
        }

        _drawSeries(ctx, s, toX, toY, plotY, plotH) {
            const st = this._state(s);
            if (!st.n) return;
            const variant = this._variantOf(s);
            const color = this.colorOf(s), axis = s._ax, lw = numOr(s.width, 2);
            const spec = gapSpec(this.p, s);
            const runs = this._runsOf(s, st, spec), base = plotY + plotH;
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, numOr(s.opacity, 1)));
            if (variant === "bars") {
                // as wide as the usual distance between the points (the median: a hole left by a hidden tab or a burst of points
                // does not move it; the average did, and the bars overlapped until the hole had scrolled away)
                const step = typicalStep(st.dx, 0, st.n);
                const usual = Number.isFinite(step) ? toX(st.dx[0] + step) - toX(st.dx[0]) : (toX(st.dx[st.n - 1]) - toX(st.dx[0])) / Math.max(1, st.n);
                const w = Math.max(1, Math.min(24, usual * 0.7));
                const r = this._scale.yr[axis];
                const zero = toY(Math.max(r.lo, Math.min(r.hi, 0)), axis);
                ctx.fillStyle = color;
                for (let i = 0; i < st.n; i++) { const x = toX(st.dx[i]), y = toY(st.dy[i], axis); ctx.fillRect(x - w / 2, Math.min(y, zero), w, Math.max(1, Math.abs(zero - y))); }
                ctx.restore();
                return;
            }
            if (s.fill && s.fill !== "none" && variant !== "points" && st.n > 1) {
                const fo = Math.max(0, Math.min(1, numOr(s.fillOpacity, 0.25)));
                let style;
                if (s.fill === "gradient") {
                    style = ctx.createLinearGradient(0, plotY, 0, base);
                    style.addColorStop(0, this.hexToRgba(color, fo));
                    style.addColorStop(1, this.hexToRgba(color, 0.01));
                } else style = this.hexToRgba(color, fo);
                ctx.fillStyle = style;
                for (let r = 0; r < runs.length; r += 2) {
                    const a = runs[r], b = runs[r + 1];
                    if (b - a < 2) continue;
                    ctx.beginPath();
                    this._tracePath(ctx, st, a, b, s, toX, toY);
                    ctx.lineTo(toX(st.dx[b - 1]), base);
                    ctx.lineTo(toX(st.dx[a]), base);
                    ctx.closePath();
                    ctx.fill();
                }
            }
            if (variant !== "points") {
                ctx.strokeStyle = color;
                ctx.lineWidth = lw;
                ctx.lineJoin = "round";
                ctx.lineCap = "round";
                ctx.setLineDash(DASHES[s.dash] || []);
                for (let r = 0; r < runs.length; r += 2) {
                    const a = runs[r], b = runs[r + 1];
                    if (b - a === 1) {
                        ctx.fillStyle = color;
                        ctx.beginPath();
                        ctx.arc(toX(st.dx[a]), toY(st.dy[a], axis), Math.max(3, lw * 1.5), 0, Math.PI * 2);
                        ctx.fill();
                        continue;
                    }
                    ctx.beginPath();
                    this._tracePath(ctx, st, a, b, s, toX, toY);
                    ctx.stroke();
                }
                // a bridge: the data is missing here; a thin dashed line from the last point before the hole to the first after it
                if (spec.mode === "bridge" && runs.length > 2) {
                    ctx.setLineDash([3, 4]);
                    ctx.lineWidth = Math.max(1, lw / 2);
                    ctx.globalAlpha *= 0.85;
                    for (const [i, j] of bridgesOf(runs)) {
                        ctx.beginPath();
                        ctx.moveTo(toX(st.dx[i]), toY(st.dy[i], axis));
                        ctx.lineTo(toX(st.dx[j]), toY(st.dy[j], axis));
                        ctx.stroke();
                    }
                }
                ctx.setLineDash([]);
            }
            if (s.points || variant === "points") {
                ctx.fillStyle = color;
                const pr = numOr(s.pointRadius, 3);
                for (let i = 0; i < st.n; i++) this._marker(ctx, s.pointShape, toX(st.dx[i]), toY(st.dy[i], axis), pr);
            }
            ctx.restore();
        }

        _marker(ctx, shape, x, y, r) {
            ctx.beginPath();
            if (shape === "square") ctx.rect(x - r, y - r, r * 2, r * 2);
            else if (shape === "diamond") { ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.3, y); ctx.lineTo(x, y + r * 1.3); ctx.lineTo(x - r * 1.3, y); ctx.closePath(); }
            else ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }

        _drawThresholds(ctx, toY, plotX, plotW) {
            const list = Array.isArray(this.p.thresholds) ? this.p.thresholds : [];
            if (!list.length) return;
            ctx.save();
            ctx.font = "10px " + this._colors().font;
            ctx.textAlign = "right";
            ctx.textBaseline = "bottom";
            for (const t of list) {
                const v = numOr(t && t.value, NaN), on = this._thresholdOf(t);
                // on the scale of its series (not drawn while that series is hidden); a band: _drawBands
                if (!t || t.kind === "band" || !Number.isFinite(v) || !on || !this._scale.yr[on._ax]) continue;
                const y = Math.round(toY(v, on._ax)) + 0.5, color = this._thresholdColor(t);
                ctx.strokeStyle = color;
                ctx.lineWidth = 1;
                ctx.setLineDash(DASHES[t.dash] || DASHES.dashed);
                ctx.beginPath();
                ctx.moveTo(plotX, y);
                ctx.lineTo(plotX + plotW, y);
                ctx.stroke();
                if (t.label) { ctx.fillStyle = color; ctx.fillText(String(t.label), plotX + plotW - 4 - (this._labelRoom || 0), y - 2); }
            }
            ctx.setLineDash([]);
            ctx.restore();
        }

        // under the series: bands (a zone from Value to To) and the tint past a limit (Shade past the limit)
        _drawBands(ctx, toY, plotX, plotY, plotW, plotH) {
            const list = Array.isArray(this.p.thresholds) ? this.p.thresholds : [];
            ctx.save();
            ctx.font = "10px " + this._colors().font;
            ctx.textAlign = "right";
            ctx.textBaseline = "top";
            for (const t of list) {
                if (!t || !(t.kind === "band" || (t.shade && (t.kind === "upper" || t.kind === "lower")))) continue;
                const on = this._thresholdOf(t), v = numOr(t.value, NaN);
                if (!on || !this._scale.yr[on._ax] || !Number.isFinite(v)) continue;
                const y0 = toY(v, on._ax);
                let y1;
                if (t.kind === "band") { const w = numOr(t.to, NaN); if (!Number.isFinite(w)) continue; y1 = toY(w, on._ax); }
                else y1 = t.kind === "upper" ? plotY : plotY + plotH;
                const top = Math.max(plotY, Math.min(y0, y1)), bottom = Math.min(plotY + plotH, Math.max(y0, y1));
                if (bottom <= top) continue;
                const color = this._thresholdColor(t);
                ctx.fillStyle = this.hexToRgba(color, t.kind === "band" ? 0.14 : 0.08);
                ctx.fillRect(plotX, top, plotW, bottom - top);
                if (t.kind === "band") {
                    // its edges, faint; its label in the band's top right corner
                    ctx.strokeStyle = this.hexToRgba(color, 0.5);
                    ctx.lineWidth = 1;
                    ctx.setLineDash(DASHES[t.dash] || DASHES.dashed);
                    ctx.beginPath();
                    for (const y of [Math.round(top) + 0.5, Math.round(bottom) - 0.5]) { ctx.moveTo(plotX, y); ctx.lineTo(plotX + plotW, y); }
                    ctx.stroke();
                    ctx.setLineDash([]);
                    if (t.label && bottom - top >= 12) { ctx.fillStyle = this._colors().text; ctx.fillText(String(t.label), plotX + plotW - 4 - (this._labelRoom || 0), top + 2); }
                }
            }
            ctx.restore();
        }

        // the newest value of each series at the plot's right edge, in its colour; labels that would
        // overlap move apart (never off the plot). -> { items, room } (room: the widest label)
        _lastValueItems(ctx, list, toX, toY, m, vMaxX) {
            const items = [];
            ctx.save();
            ctx.font = "600 10.5px " + this._colors().font;
            for (const s of list) {
                const buf = this._state(s).buf;
                if (!buf.count) continue;
                const x = buf.getX(buf.count - 1) + s._shift, y = buf.getY(buf.count - 1);
                // only while the newest point is in view (a chart panned to the past shows no "last")
                if (x > vMaxX || toX(x) < m.plotX) continue;
                const text = this.fmtValue(s, y);
                items.push({ s, y: toY(y, s._ax), text, w: ctx.measureText(text).width + 10 });
            }
            // (below the ⋮ export menu in the top right corner)
            const h = 16, top = m.plotY + (this.p.exportButton !== false ? 20 : 0), bottom = m.plotY + m.plotH;
            items.sort((a, b) => a.y - b.y);
            // top down: each below the one before; then, past the bottom, the column moves up
            let prev = -Infinity;
            for (const it of items) { it.at = Math.max(it.y - h / 2, prev + 1, top); prev = it.at + h; }
            let limit = bottom;
            for (let i = items.length - 1; i >= 0; i--) { if (items[i].at + h > limit) items[i].at = Math.max(top, limit - h); limit = items[i].at - 1; }
            ctx.restore();
            return { items, room: items.reduce((a, it) => Math.max(a, it.w + 2), 0) };
        }

        _drawLastValues(ctx, items, m) {
            const h = 16;
            ctx.save();
            ctx.font = "600 10.5px " + this._colors().font;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            for (const it of items) {
                const color = this.colorOf(it.s), x = m.plotX + m.plotW - it.w - 2;
                ctx.fillStyle = color;
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(x, it.at, it.w, h, 3); else ctx.rect(x, it.at, it.w, h);
                ctx.fill();
                ctx.fillStyle = this._onColor(color);
                ctx.fillText(it.text, x + 5, it.at + h / 2 + 0.5);
            }
            ctx.restore();
        }

        _drawHover(ctx, toX, toY, plotY, plotH) {
            const h = this.hover;
            if (!h || !h.hits.length) return;
            const hx = toX(h.time);
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
            ctx.lineWidth = 1;
            ctx.moveTo(hx, plotY);
            ctx.lineTo(hx, plotY + plotH);
            ctx.stroke();
            ctx.setLineDash([]);
            for (const hit of h.hits) {
                ctx.beginPath();
                ctx.fillStyle = this.colorOf(hit.s);
                ctx.strokeStyle = "#fff";
                ctx.lineWidth = 2;
                ctx.arc(toX(hit.x), toY(hit.y, hit.s._ax), 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
            ctx.restore();
        }

        drawAxesAndGrid(ctx, m, minX, maxX, yr, layout) {
            const { plotX: px, plotY: py, plotW: pw, plotH: ph, axisGap: gap } = m;
            const c = this._colors();
            const many = layout.left.length + layout.right.length > 1;
            const gridCol = layout.left[0] || layout.right[0] || null;
            ctx.save();
            ctx.font = "10px " + c.font;
            const drawCol = (col, edge, side) => {
                const s = col.s, r = yr[col.key], range = r.hi - r.lo || 1;
                const color = many ? this._axisColor(col) : c.text;
                const showLine = s.axisLine !== false;
                const lineColor = s.axisLineColor || (many ? color : c.grid);
                const lineWidth = numOr(s.axisLineWidth, 1) > 0 ? numOr(s.axisLineWidth, 1) : 1;
                const sx = Math.round(edge) + 0.5;
                if (showLine) {
                    ctx.save();
                    ctx.strokeStyle = lineColor;
                    ctx.lineWidth = lineWidth;
                    ctx.setLineDash(s.axisLineDash === "dashed" ? [4, 4] : s.axisLineDash === "dotted" ? [2, 2] : []);
                    ctx.beginPath();
                    ctx.moveTo(sx, py);
                    ctx.lineTo(sx, py + ph);
                    ctx.stroke();
                    ctx.restore();
                }
                ctx.textAlign = side === "left" ? "right" : "left";
                ctx.textBaseline = "middle";
                const labelX = side === "left" ? edge - 6 : edge + 6;
                // zero in the middle: a line at 0 across the plot
                if (s.zeroCenter && r.lo < 0 && r.hi > 0) {
                    const zy = Math.round(py + ph - ((0 - r.lo) / range) * ph) + 0.5;
                    ctx.save();
                    ctx.strokeStyle = color;
                    ctx.globalAlpha = 0.6;
                    ctx.beginPath();
                    ctx.moveTo(px, zy);
                    ctx.lineTo(px + pw, zy);
                    ctx.stroke();
                    ctx.restore();
                }
                col.ticks.forEach((v, i) => {
                    const ty = py + ph - ((v - r.lo) / range) * ph;
                    if (ty < py - 0.5 || ty > py + ph + 0.5) return;
                    if (col === gridCol && this.p.showGrid) {
                        ctx.beginPath();
                        ctx.strokeStyle = c.grid;
                        ctx.lineWidth = 1;
                        ctx.moveTo(px, Math.round(ty) + 0.5);
                        ctx.lineTo(px + pw, Math.round(ty) + 0.5);
                        ctx.stroke();
                    }
                    if (showLine) {
                        ctx.beginPath();
                        ctx.strokeStyle = lineColor;
                        ctx.lineWidth = Math.min(lineWidth, 2);
                        ctx.moveTo(sx, ty);
                        ctx.lineTo(sx + (side === "left" ? -4 : 4), ty);
                        ctx.stroke();
                    }
                    ctx.fillStyle = color;
                    ctx.fillText(col.labels[i], labelX, ty);
                });
                if (col.title) {
                    ctx.textBaseline = "bottom";
                    ctx.fillStyle = s.axisTitleColor || color;
                    ctx.fillText(col.title, labelX, py - 6);
                }
            };
            // left: from the chart outwards; right: the same, to the right
            let edge = px;
            for (const col of layout.left) { drawCol(col, edge, "left"); edge -= col.w + gap; }
            edge = px + pw;
            for (const col of layout.right) { drawCol(col, edge, "right"); edge += col.w + gap; }

            // vertical grid at the ruler's major ticks
            if (this.p.showGrid) {
                const span = Math.max(1, maxX - minX), step = this._timeStep(span, pw);
                ctx.beginPath();
                ctx.strokeStyle = c.grid;
                ctx.lineWidth = 1;
                for (let t = Math.ceil(minX / step) * step; t <= maxX; t += step) {
                    const sx = Math.round(px + ((t - minX) / span) * pw) + 0.5;
                    ctx.moveTo(sx, py);
                    ctx.lineTo(sx, py + ph);
                }
                ctx.stroke();
            }
            ctx.restore();
        }

        // ---- legend ----------------------------------------------------------------------------
        _statsOf(s) {
            const st = this._state(s);
            let mn = Infinity, mx = -Infinity, sum = 0;
            for (let i = 0; i < st.n; i++) { const y = st.dy[i]; if (y < mn) mn = y; if (y > mx) mx = y; sum += y; }
            return { min: mn, max: mx, avg: st.n ? sum / st.n : NaN };
        }

        // a series' legend value: its last point, or min / max / avg over the time shown
        _legendStat(s, k) {
            const buf = this._state(s).buf;
            const y = k === "last" ? (buf.count ? buf.getY(buf.count - 1) : NaN) : this._statsOf(s)[k];
            if (!Number.isFinite(y)) return "";
            // an average of Off / Run is a number, not a text
            if (k !== "avg") return this.fmtValue(s, y);
            const spec = this._seriesSpec(s);
            return formatValue(y, spec.decimals === "auto" ? Object.assign(spec, { decimals: "2" }) : spec, s.unit || "");
        }

        _updateLegend(list) {
            if (!list || !this.renderRoot) return;
            const byKey = new Map(list.map((s) => [s._key, s]));
            fillLegend(this.renderRoot, (key, k) => { const s = byKey.get(key); return s ? this._legendStat(s, k) : ""; });
        }

        _toggle(s, e) {
            const solo = e && (e.altKey || e.metaKey);
            if (solo) {
                const others = this.seriesList().filter((x) => x._key !== s._key);
                const alone = others.every((x) => this._hidden.has(x._key)) && !this._hidden.has(s._key);
                others.forEach((x) => { if (alone) this._hidden.delete(x._key); else this._hidden.add(x._key); });
                this._hidden.delete(s._key);
            } else if (this._hidden.has(s._key)) this._hidden.delete(s._key);
            else this._hidden.add(s._key);
            this.emit("seriesToggle", { series: s.id || s.name, visible: !this._hidden.has(s._key) });
            this.hover = null;
            this.requestUpdate();
            this.scheduleDraw();
        }

        // ---- tooltip ---------------------------------------------------------------------------
        _hits(px, py, time) {
            const sc = this._scale;
            if (!sc) return [];
            const span = sc.vMaxX - sc.vMinX, fixedWithin = numOr(this.p.matchWithin, 0), nearest = this.p.tooltipShows === "nearest";
            const hits = [];
            for (const s of this._visible()) {
                if (s.tooltip === false && !nearest) continue;
                const buf = this._state(s).buf, t = time - s._shift;
                const idx = buf.findClosestIndex(t);
                if (idx < 0) continue;
                const x = buf.getX(idx), y = buf.getY(idx);
                let within = fixedWithin;
                if (!(within > 0)) {
                    const n = Math.max(1, upperBoundRing(buf, sc.vMaxX - s._shift) - lowerBoundRing(buf, sc.vMinX - s._shift));
                    within = Math.max(span * 0.01, (span / n) * 0.75);
                }
                if (Math.abs(x - t) > within) continue;
                hits.push({ s, x: x + s._shift, y, idx, d: Math.hypot(sc.toX(x + s._shift) - px, sc.toY(y, s._ax) - py) });
            }
            if (nearest && hits.length) { hits.sort((a, b) => a.d - b.d); return [hits[0]]; }
            return hits;
        }

        // a series' tooltip text: simple (label: before value after unit) or its expression
        tooltipText(hit, hits) {
            const s = hit.s;
            const rawS = this.raw && Array.isArray(this.raw.series) ? this.raw.series[s._i] : null;
            const expression = rawS && typeof rawS.expression === "string" ? rawS.expression : s.expression;
            if (s.tooltipMode === "expression" && expression) {
                const buf = this._state(s).buf, stats = this._statsOf(s);
                const prev = hit.idx > 0 ? buf.getY(hit.idx - 1) : NaN;
                const vars = { value: hit.y, name: s.name || s.id, unit: s.unit || "", time: hit.x, delta: Number.isFinite(prev) ? hit.y - prev : null, min: stats.min, max: stats.max, avg: stats.avg };
                const v = evaluateExpression(expression, (src, ref) => {
                    if (src === "series") { const o = hits.find((h) => h.s.id === ref || h.s.name === ref); return o ? o.y : null; }
                    return Object.prototype.hasOwnProperty.call(vars, ref) ? vars[ref] : null;
                }, { format: this._seriesSpec(s) });
                return v === null || v === undefined ? (s.name || s.id) + ": —" : String(v);
            }
            const label = s.tooltipLabel || s.name || "Value";
            if (s._map && s._map.has(hit.y)) return label + ": " + (s.prefix || "") + s._map.get(hit.y) + (s.suffix || "");
            // the unit as shown (engineering notation scales it: 1 500 kW -> 1.5 MW)
            const f = formatParts(hit.y, this._seriesSpec(s), s.unit || "");
            return label + ": " + (s.prefix || "") + f.text + (s.suffix || "") + (f.unit ? " " + f.unit : "");
        }

        _values(hits) {
            const values = {};
            hits.forEach((h) => { values[h.s.id || h.s.name] = h.y; });
            return values;
        }

        // ---- TimeChartElement's hooks -----------------------------------------------------------
        _fullBounds() { return this._bounds(this._visible()); }
        _hasData() { return this._visible().length > 0; }

        _pngLegend(span) {
            const mode = this.p.legendMode === "table" ? "last" : this.p.legendValue || "last";
            return span.list.filter((s) => s.legend !== false).map((s) => {
                const v = mode === "none" ? "" : this._legendStat(s, mode);
                return { color: this.colorOf(s), text: (s.name || s.id) + (v ? "  " + v : "") };
            });
        }

        _navTraces(ctx, g, list) {
            const { y, w, h } = g;
            // the series, small
            const tmp = {};
            for (const s of list) {
                this._decimate(this._navDecimator, s, g.full.minX, g.full.maxX, w / 2, tmp);
                let lo = Infinity, hi = -Infinity;
                for (let i = 0; i < tmp.n; i++) { if (tmp.dy[i] < lo) lo = tmp.dy[i]; if (tmp.dy[i] > hi) hi = tmp.dy[i]; }
                if (!tmp.n || !Number.isFinite(lo)) continue;
                const r = hi - lo || 1;
                ctx.beginPath();
                ctx.strokeStyle = this.hexToRgba(this.colorOf(s), 0.8);
                ctx.lineWidth = 1;
                for (let i = 0; i < tmp.n; i++) { const sx = g.toX(tmp.dx[i]), sy = y + h - 3 - ((tmp.dy[i] - lo) / r) * (h - 6); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }
                ctx.stroke();
            }
        }

        _plotHover(L, time) {
            const { px, py } = L;
            const hits = this._hits(px, py, time);
            let at = time, best = Infinity;
            for (const h of hits) if (Math.abs(h.x - time) < best) { best = Math.abs(h.x - time); at = h.x; }
            this.hover = { time: at, px, py, hits };
            this.draw();
            this._showTooltip(px, py, L.rect.width);
            const now = Date.now();
            if (now - this._lastHoverEmit > 100) {
                this._lastHoverEmit = now;
                this.emit("hover", { time: this.hover.time, values: this._values(hits) });
            }
        }

        _plotClick(L, time) {
            const hits = this._hits(L.px, L.py, time);
            this.emit("click", { time, values: this._values(hits) });
            const near = hits.slice().sort((a, b) => a.d - b.d)[0];
            if (near && near.d <= 12) this.emit("pointClick", { x: near.x, y: near.y }, this._target(near.s));
        }

        _showHitsTooltip(px, py, rectW) {
            const tip = this.renderRoot.querySelector(".tooltip");
            if (!tip) return;
            const h = this.hover;
            const rows = h ? h.hits.filter((x) => x.s.tooltip !== false || this.p.tooltipShows === "nearest") : [];
            if (!rows.length || this.p.tooltipShows === "off") { tip.style.display = "none"; return; }
            tip.querySelector(".tooltip-time").textContent = this.fmtTime(h.time);
            const body = tip.querySelector(".tooltip-rows");
            while (body.children.length > rows.length) body.removeChild(body.lastChild);
            rows.forEach((hit, i) => {
                let row = body.children[i];
                if (!row) {
                    row = document.createElement("div");
                    row.className = "tooltip-row";
                    row.appendChild(document.createElement("span")).className = "tooltip-dot";
                    row.appendChild(document.createElement("span")).className = "tooltip-text";
                    body.appendChild(row);
                }
                row.children[0].style.background = this.colorOf(hit.s);
                row.children[1].textContent = this.tooltipText(hit, rows);
            });
            const flip = px > rectW - 200;
            tip.style.display = "block";
            tip.style.left = `${Math.round(flip ? px - 12 : px + 12)}px`;
            tip.style.top = `${Math.round(py)}px`;
            tip.style.transform = flip ? "translate(-100%, -50%)" : "translate(0, -50%)";
        }

        // what an export covers: the shown series, the time shown or all they hold
        _exportSpan(range) {
            const list = this._visible();
            const fb = this._bounds(list);
            if (range === "visible" && this._scale) return { list, from: this._scale.vMinX, to: this._scale.vMaxX };
            return { list, from: fb ? fb.minX : 0, to: fb ? fb.maxX : 0 };
        }

        render() {
            const all = this.seriesList();
            const hasData = all.some((s) => this._state(s).buf.count > 0);
            const { at, inside } = legendPlace(this.p);
            const legend = legendTemplate(this.p, all.filter((s) => s.legend !== false).map((s) => ({
                key: s._key, name: s.name || "Series " + (s._i + 1), color: this.colorOf(s), off: this._hidden.has(s._key) || s.visible === false,
                swatch: s.variant === "bars" ? "square" : s.variant === "points" ? "dot" : "line"
            })), (e, ev) => { const s = all.find((x) => x._key === e.key); if (s) this._toggle(s, ev); });
            const bar = this._renderRangeBar();
            return html`
                <div class="chart-container" part="chart">
                    ${bar}
                    ${at === "top" ? legend : ""}
                    <div class="c-main">
                        ${at === "left" ? legend : ""}
                        <div class="plot"
                            @wheel=${(e) => this.onWheel(e)}
                            @pointerdown=${(e) => this.onPointerDown(e)}
                            @pointermove=${(e) => this.onPointerMove(e)}
                            @pointerup=${(e) => this.onPointerUp(e)}
                            @pointercancel=${(e) => this.onPointerCancel(e)}
                            @pointerleave=${(e) => this.onPointerLeave(e)}
                            @dblclick=${() => this.followLive()}>
                            <canvas></canvas>
                            <div class="corner" style="right:${this._scale && this._scale.m ? this._scale.m.padRight + 6 : (this._usesRight() ? 60 : 20)}px">
                                ${this.viewRange && !bar ? html`
                                    <button class="btn-chip btn-reset-zoom" @click=${() => this.followLive()} title="Follow the newest data again (or double click the chart)">
                                        <span class="live-dot"></span> Reset Zoom
                                    </button>` : ""}
                                ${this._renderMenu()}
                            </div>
                            <div class="tooltip"><div class="tooltip-time"></div><div class="tooltip-rows"></div></div>
                            ${this._renderSampleBadge(all.some((s) => this._state(s).demo))}
                            ${inside ? legend : ""}
                            ${!hasData ? html`
                                <div class="empty">
                                    <i class="fa fa-line-chart" style="font-size: 24px; opacity: 0.4;"></i>
                                    <span>No data received</span>
                                </div>` : ""}
                        </div>
                        ${at === "right" ? legend : ""}
                    </div>
                    ${at === "bottom" ? legend : ""}
                </div>
            `;
        }
    }
});
