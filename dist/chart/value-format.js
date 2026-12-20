// The values of a KPI tile that are not plain numbers: a length of time, and a moment in time.
//
// Everything here is pure: a number (and the settings of the tile) in, a piece of text out. Nothing
// reaches for the document, the clock of the chart or the theme, so test/chart-pure.test.js can run it
// in Node without a browser. The KPI tile is the only thing that uses it; a Gauge, a Bar Gauge and a
// Pie still show their value as a number, exactly as they did before.

// ---- what the stored settings may say -------------------------------------------------------------

/**
 * Value kind: what the value of a tile actually means.
 *
 * "text" is the one kind that is not a number at all: the tile shows the words it is given (a batch
 * number, the operator on shift, the last alarm). Everything that only makes sense on a number — the
 * sparkline, the figure over a window, the delta, the target, the thresholds — is hidden for it.
 */
export const VALUE_KINDS = [
    ["number", "A number"],
    ["duration", "A length of time (a duration)"],
    ["date", "A date"],
    ["time", "A time of day"],
    ["datetime", "A date and a time"],
    ["text", "Text (words, not a number)"]
];

/** True for the one kind whose value is words: it is kept as a string, never in the Float64 ring. */
export function isTextKind(kind) { return kind === "text"; }

/** True for the kinds that are a moment in time rather than a length of one. */
export function isMomentKind(kind) { return kind === "date" || kind === "time" || kind === "datetime"; }

/** For a duration: the unit the value arrives in. A PLC usually counts seconds, a timer counts milliseconds. */
export const DURATION_UNITS = [
    ["ms", "Milliseconds"],
    ["s", "Seconds"],
    ["m", "Minutes"],
    ["h", "Hours"]
];

/** For a duration: how the length of time is written. */
export const DURATION_STYLES = [
    ["auto", "Automatic (1h 05m, 12.5 s)"],
    ["hms", "h:mm:ss (1:05:02)"],
    ["ms_only", "mm:ss (65:02)"],
    ["dh", "Days and hours (2d 3h)"],
    ["largest", "The largest unit only (1.1 h)"]
];

/** For a moment in time: the form the value arrives in. */
export const MOMENT_SOURCES = [
    ["ms", "Unix milliseconds"],
    ["s", "Unix seconds"],
    ["iso", "Text (ISO 8601)"]
];

/** For a moment in time: how it is written. */
export const MOMENT_STYLES = [
    ["short", "Short (14:35, 2 Oct)"],
    ["seconds", "With seconds (14:35:02)"],
    ["long", "Long (2 Oct 2026 14:35)"],
    ["relative", "Relative (5 minutes ago)"],
    ["custom", "A pattern of my own"]
];

// How many milliseconds one unit of a duration is worth.
const UNIT_MS = { ms: 1, s: 1000, m: 60000, h: 3600000 };

// ---- small helpers --------------------------------------------------------------------------------

function pad2(n) { return (n < 10 ? "0" : "") + n; }
function pad3(n) { return (n < 100 ? (n < 10 ? "00" : "0") : "") + n; }

// A number of decimals as the Numbers section stores it: "auto" (or empty) means let the figure decide.
function fixed(value, decimals) {
    const places = Number(decimals);
    if (!Number.isFinite(places)) return null;
    return value.toFixed(Math.max(0, Math.min(6, places)));
}

// ---- a length of time -----------------------------------------------------------------------------

/**
 * A length of time as text.
 *
 * @param {number} value    the value of the tile, in `unit`
 * @param {string} unit     one of DURATION_UNITS ("ms" | "s" | "m" | "h"); anything else is read as seconds
 * @param {string} style    one of DURATION_STYLES; anything else is read as "auto"
 * @param {string|number} [decimals]  the tile's Decimals ("auto" / a number of places)
 * @returns {string} the text, or "" when the value is not a finite number
 */
export function formatDuration(value, unit, style, decimals) {
    if (!Number.isFinite(value)) return "";

    // Negative durations happen (a countdown that has run out, "time left" on a late order). The sign is
    // kept and the rest is worked out on the size, so "−1h 05m" reads as one would expect.
    const sign = value < 0 ? "-" : "";
    const ms = Math.abs(value) * (UNIT_MS[unit] || UNIT_MS.s);

    if (style === "hms" || style === "ms_only") {
        const whole = Math.floor(ms / 1000);
        const seconds = whole % 60;
        const minutes = style === "ms_only" ? Math.floor(whole / 60) : Math.floor(whole / 60) % 60;
        const hours = Math.floor(whole / 3600);
        if (style === "ms_only") return sign + pad2(minutes) + ":" + pad2(seconds);
        return sign + hours + ":" + pad2(minutes) + ":" + pad2(seconds);
    }

    if (style === "dh") {
        const days = Math.floor(ms / 86400000);
        const hours = Math.floor((ms % 86400000) / 3600000);
        if (days > 0) return sign + days + "d " + hours + "h";
        const minutes = Math.floor((ms % 3600000) / 60000);
        return sign + hours + "h " + pad2(minutes) + "m";
    }

    if (style === "largest") {
        // One figure in the biggest unit that still gives a number above 1: "1.1 h" rather than "1h 06m".
        const steps = [[86400000, "d"], [3600000, "h"], [60000, "m"], [1000, "s"], [1, "ms"]];
        for (let i = 0; i < steps.length; i += 1) {
            const size = steps[i][0];
            if (ms >= size || size === 1) {
                const n = ms / size;
                const text = fixed(n, decimals) !== null ? fixed(n, decimals) : String(Math.round(n * 10) / 10);
                return sign + text + " " + steps[i][1];
            }
        }
    }

    // "auto": the shape that reads best for the size of the figure, the same shape the State Timeline
    // has always used, so a total time on a timeline and a duration on a tile look alike.
    if (ms < 1000) return sign + Math.round(ms) + " ms";
    if (ms < 60000) return sign + (Math.round(ms / 100) / 10) + " s";
    if (ms < 3600000) return sign + Math.floor(ms / 60000) + "m " + pad2(Math.floor((ms % 60000) / 1000)) + "s";
    if (ms < 86400000) return sign + Math.floor(ms / 3600000) + "h " + pad2(Math.floor((ms % 3600000) / 60000)) + "m";
    return sign + Math.floor(ms / 86400000) + "d " + Math.floor((ms % 86400000) / 3600000) + "h";
}

// ---- a moment in time -----------------------------------------------------------------------------

/**
 * The value of a tile read as a moment in time.
 *
 * @param {number|string} value   the value of the tile
 * @param {string} source         one of MOMENT_SOURCES ("ms" | "s" | "iso"); anything else is read as "ms"
 * @returns {number} the time in Unix milliseconds, or NaN when it is not a moment at all
 */
export function momentMs(value, source) {
    if (source === "iso") {
        if (typeof value !== "string" || value === "") return NaN;
        return new Date(value).getTime();
    }
    const n = Number(value);
    if (!Number.isFinite(n)) return NaN;
    return source === "s" ? n * 1000 : n;
}

// The pieces of a pattern, longest first so "yyyy" is taken before "yy" and "MM" before "M".
const PATTERN_PIECES = [
    ["yyyy", (d) => String(d.year)],
    ["yy", (d) => pad2(d.year % 100)],
    ["MMMM", (d) => d.monthLong],
    ["MMM", (d) => d.monthShort],
    ["MM", (d) => pad2(d.month)],
    ["dddd", (d) => d.dayLong],
    ["ddd", (d) => d.dayShort],
    ["dd", (d) => pad2(d.day)],
    ["HH", (d) => pad2(d.hour)],
    ["hh", (d) => pad2(d.hour % 12 === 0 ? 12 : d.hour % 12)],
    ["mm", (d) => pad2(d.minute)],
    ["ss", (d) => pad2(d.second)],
    ["SSS", (d) => pad3(d.ms)],
    ["a", (d) => (d.hour < 12 ? "am" : "pm")],
    ["A", (d) => (d.hour < 12 ? "AM" : "PM")],
    ["M", (d) => String(d.month)],
    ["d", (d) => String(d.day)],
    ["H", (d) => String(d.hour)],
    ["h", (d) => String(d.hour % 12 === 0 ? 12 : d.hour % 12)],
    ["m", (d) => String(d.minute)],
    ["s", (d) => String(d.second)]
];

// The parts of a moment, in the time zone asked for. An empty or unrecognised zone means the browser's own.
function partsOf(ms, zone) {
    const date = new Date(ms);
    if (zone) {
        try {
            // A named zone ("Asia/Jakarta", "UTC"): Intl is asked for the pieces, because working out an offset
            // by hand gets daylight saving wrong.
            const fmt = new Intl.DateTimeFormat("en-GB", {
                timeZone: zone, hour12: false,
                year: "numeric", month: "2-digit", day: "2-digit",
                hour: "2-digit", minute: "2-digit", second: "2-digit"
            });
            const got = {};
            fmt.formatToParts(date).forEach((p) => { got[p.type] = p.value; });
            const month = Number(got.month);
            const shifted = new Date(Date.UTC(Number(got.year), month - 1, Number(got.day)));
            return {
                year: Number(got.year), month: month, day: Number(got.day),
                // Intl writes midnight as "24" in some engines; it means hour 0 of that day.
                hour: Number(got.hour) % 24, minute: Number(got.minute), second: Number(got.second), ms: date.getMilliseconds(),
                monthShort: MONTHS_SHORT[month - 1], monthLong: MONTHS_LONG[month - 1],
                dayShort: DAYS_SHORT[shifted.getUTCDay()], dayLong: DAYS_LONG[shifted.getUTCDay()]
            };
        } catch (_) {
            // An incomplete or unknown IANA name (e.g. mid-typing in the inspector) falls back to local time.
        }
    }
    return {
        year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(),
        hour: date.getHours(), minute: date.getMinutes(), second: date.getSeconds(), ms: date.getMilliseconds(),
        monthShort: MONTHS_SHORT[date.getMonth()], monthLong: MONTHS_LONG[date.getMonth()],
        dayShort: DAYS_SHORT[date.getDay()], dayLong: DAYS_LONG[date.getDay()]
    };
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A pattern such as "dd/MM HH:mm" filled in from a moment. */
export function formatPattern(ms, pattern, zone) {
    const d = partsOf(ms, zone);
    let out = "";
    let i = 0;
    while (i < pattern.length) {
        // Anything inside square brackets is written through as it stands: "[week] ww" style escaping.
        if (pattern[i] === "[") {
            const end = pattern.indexOf("]", i);
            if (end !== -1) { out += pattern.slice(i + 1, end); i = end + 1; continue; }
        }
        let matched = false;
        for (let p = 0; p < PATTERN_PIECES.length; p += 1) {
            const token = PATTERN_PIECES[p][0];
            if (pattern.startsWith(token, i)) { out += PATTERN_PIECES[p][1](d); i += token.length; matched = true; break; }
        }
        if (!matched) { out += pattern[i]; i += 1; }
    }
    return out;
}

/** How long ago (or how far ahead) a moment is, in words. */
export function formatRelative(ms, now) {
    const diff = (Number.isFinite(now) ? now : Date.now()) - ms;
    const ahead = diff < 0;
    const a = Math.abs(diff);
    const say = (n, unit) => {
        const word = n + " " + unit + (n === 1 ? "" : "s");
        return ahead ? "in " + word : word + " ago";
    };
    if (a < 45000) return ahead ? "in a moment" : "just now";
    if (a < 3600000) return say(Math.round(a / 60000), "minute");
    if (a < 86400000) return say(Math.round(a / 3600000), "hour");
    if (a < 2592000000) return say(Math.round(a / 86400000), "day");
    if (a < 31536000000) return say(Math.round(a / 2592000000), "month");
    return say(Math.round(a / 31536000000), "year");
}

/**
 * A moment in time as text.
 *
 * @param {number|string} value  the value of the tile
 * @param {object} o             how to read and write it
 * @param {string} o.kind        "date" | "time" | "datetime" (what parts are shown)
 * @param {string} o.source      one of MOMENT_SOURCES
 * @param {string} o.style       one of MOMENT_STYLES
 * @param {string} [o.pattern]   the pattern, for style "custom"
 * @param {string} [o.zone]      a time zone name; empty means the browser's own
 * @param {number} [o.now]       what "now" is, for style "relative" (the chart's clock in a test)
 * @returns {string} the text, or "" when the value is not a moment
 */
export function formatMoment(value, o) {
    const settings = o || {};
    const ms = momentMs(value, settings.source);
    if (!Number.isFinite(ms)) return "";

    const style = settings.style || "short";
    if (style === "relative") return formatRelative(ms, settings.now);
    if (style === "custom") return formatPattern(ms, settings.pattern || "dd/MM HH:mm", settings.zone);

    // The three ready-made styles are patterns too, picked by what the tile is showing and how much detail
    // was asked for. Writing them as patterns keeps one code path for every moment on a tile.
    const kind = settings.kind === "date" || settings.kind === "time" ? settings.kind : "datetime";
    const dateText = style === "long" ? "d MMM yyyy" : "dd/MM";
    const timeText = style === "seconds" ? "HH:mm:ss" : "HH:mm";
    let pattern;
    if (kind === "date") pattern = style === "long" ? "d MMMM yyyy" : dateText;
    else if (kind === "time") pattern = timeText;
    else pattern = dateText + " " + timeText;
    return formatPattern(ms, pattern, settings.zone);
}
