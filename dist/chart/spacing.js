// Nexa UI — the typical distance between the points of a series (pure, no browser): the width a bar or a column gets.
//
// A bar is as wide as the usual distance to its neighbour (times the chart's share, 0.7 or its Space between). What "usual" means
// matters on a live page:
//   - the AVERAGE (span / count) grows with every hole in the data: a tab hidden for a while (the browser holds its timers back)
//     leaves a hole, the average is too big, the bars overlap ("dempet") until the hole has scrolled out of the window;
//   - the SMALLEST distance shrinks with every few points that came close together: timers held back and then fired at once, a
//     retry, two readings in the same second; every bar became a hair.
// The MEDIAN of the distances is neither: a hole or a burst is a few distances out of many, and the median does not move.

/**
 * The median of the distances between neighbouring values of `xs` (sorted, ascending), from `i0` to `i1` (not included).
 * Distances of 0 (the same time twice) say nothing about the spacing and are left out.
 * @param {ArrayLike<number>} xs
 * @param {number} [i0]
 * @param {number} [i1]
 * @returns {number} NaN when there are fewer than two different values.
 */
export function typicalStep(xs, i0, i1) {
    const from = Math.max(0, i0 || 0), to = Math.min(xs.length, i1 === undefined ? xs.length : i1);
    const gaps = [];
    for (let i = from + 1; i < to; i++) {
        const d = xs[i] - xs[i - 1];
        if (d > 0 && Number.isFinite(d)) gaps.push(d);
    }
    if (!gaps.length) return NaN;
    gaps.sort((a, b) => a - b);
    const mid = gaps.length >> 1;
    return gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
}
