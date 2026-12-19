// Dependency-free SVG line chart. Time-scaled x axis, "nice" y ticks, tappable
// points (the click handler in app.js fills the readout line under the chart).

import { formatShort, toISO } from '../lib/dates.js';
import { esc } from './util.js';

const W = 340;
const H = 210;
const PAD = { l: 40, r: 14, t: 14, b: 28 };

/** Round a range out to friendly tick values. */
export function niceTicks(min, max, target = 4) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const rough = span / target;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough) ?? 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return { ticks, lo, hi };
}

/**
 * series: [{ name, color, dots: bool, width, dashed, points: [{ t (ms), v, tip, pr }] }]
 */
export function lineChart({ series, unit = '', empty = 'Not enough data yet' }) {
  const pts = series.flatMap((s) => s.points);
  if (!pts.length) return `<div class="chart-empty">${esc(empty)}</div>`;

  let tMin = Math.min(...pts.map((p) => p.t));
  let tMax = Math.max(...pts.map((p) => p.t));
  if (tMin === tMax) { tMin -= 86_400_000; tMax += 86_400_000; }
  const vMin = Math.min(...pts.map((p) => p.v));
  const vMax = Math.max(...pts.map((p) => p.v));
  const padV = (vMax - vMin) * 0.12 || 1;
  const { ticks, lo, hi } = niceTicks(vMin - padV, vMax + padV);

  const x = (t) => PAD.l + ((t - tMin) / (tMax - tMin)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);

  const grid = ticks.map((v) => `
    <line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(v)}" y2="${y(v)}"/>
    <text class="axis" x="${PAD.l - 6}" y="${y(v) + 4}" text-anchor="end">${Number(v.toFixed(1))}</text>`).join('');

  const xTicks = [0, 1 / 3, 2 / 3, 1].map((f) => tMin + f * (tMax - tMin));
  const xLabels = xTicks.map((t, i) => `<text class="axis" x="${x(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}">${formatShort(toISO(new Date(t)))}</text>`).join('');

  const body = series.map((s, si) => {
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
    const path = s.points.length > 1
      ? `<path class="line" d="${d}" stroke="${s.color}" stroke-width="${s.width ?? 2.4}" ${s.dashed ? 'stroke-dasharray="5 5"' : ''}/>`
      : '';
    const dots = s.dots === false ? '' : s.points.map((p) => `
      <circle class="dot${p.pr ? ' pr' : ''}" cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${p.pr ? 6 : s.small ? 2.4 : 3.6}" fill="${p.pr ? 'var(--pr)' : s.color}"/>`).join('');
    const hits = s.points.filter((p) => p.tip).map((p) => `
      <circle class="hit" cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="15" data-tip="${esc(p.tip)}" data-s="${si}"/>`).join('');
    return path + dots + hits;
  }).join('');

  return `<div class="chart">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart${unit ? ` in ${unit}` : ''}">${grid}${xLabels}${body}</svg>
    <div class="chart-readout" data-readout>Tap a point for details</div>
  </div>`;
}
