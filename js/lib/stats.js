// Pure training maths: no DOM, no storage. Everything here is unit-tested.

import { addDays, daysBetween } from './dates.js';

export const round = (n, places = 1) => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

/** A set only counts once it is checked off AND has real numbers in it. */
export const isLogged = (s) => !!s && s.done === true && s.w > 0 && s.r > 0;

/** Estimated one-rep max (Epley). A single rep is its own 1RM. */
export function e1rm(weight, reps) {
  if (!(weight > 0) || !(reps > 0)) return 0;
  if (reps === 1) return weight;
  return round(weight * (1 + reps / 30));
}

/**
 * Collapse one exercise's sets into the numbers we track.
 * Returns null when nothing is logged. `topIndex` / `e1rmIndex` point back into
 * the original array so the UI can badge the exact set.
 */
export function summarizeSets(sets) {
  let count = 0;
  let volume = 0;
  let top = null;
  let best = null;
  sets.forEach((s, i) => {
    if (!isLogged(s)) return;
    count++;
    volume += s.w * s.r;
    if (!top || s.w > top.w || (s.w === top.w && s.r > top.r)) top = { i, w: s.w, r: s.r };
    const est = e1rm(s.w, s.r);
    if (!best || est > best.est) best = { i, w: s.w, r: s.r, est };
  });
  if (!count) return null;
  return {
    count,
    volume: round(volume),
    topWeight: top.w,
    topReps: top.r,
    topIndex: top.i,
    e1rm: best.est,
    e1rmIndex: best.i,
  };
}

/**
 * Every session that contains the exercise, oldest first, each with its summary.
 * `before` (ISO date) restricts to strictly earlier sessions.
 */
export function exerciseHistory(sessions, exerciseId, { before } = {}) {
  const out = [];
  for (const s of sessions) {
    if (before && s.date >= before) continue;
    const raw = s.exercises?.[exerciseId];
    if (!raw) continue;
    const summary = summarizeSets(raw);
    if (summary) out.push({ date: s.date, sessionId: s.id, raw, ...summary });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Previous session's logged sets for an exercise, or null. */
export function lastPerformance(sessions, exerciseId, date) {
  const hist = exerciseHistory(sessions, exerciseId, { before: date });
  if (!hist.length) return null;
  const last = hist[hist.length - 1];
  return { date: last.date, sets: last.raw.filter(isLogged) };
}

/**
 * Compare today's summary against everything that came before.
 * The first time you ever log a lift there is nothing to beat, so it is a
 * `baseline`, not a PR. Ties are not PRs (strictly greater only).
 */
export function detectPRs(prior, summary) {
  const none = { baseline: false, weight: false, e1rm: false, weightIndex: -1, e1rmIndex: -1 };
  if (!summary) return none;
  if (!prior.length) return { ...none, baseline: true };
  const prevWeight = Math.max(...prior.map((p) => p.topWeight));
  const prevE1rm = Math.max(...prior.map((p) => p.e1rm));
  return {
    baseline: false,
    weight: summary.topWeight > prevWeight,
    e1rm: summary.e1rm > prevE1rm,
    weightIndex: summary.topIndex,
    e1rmIndex: summary.e1rmIndex,
  };
}

const METRIC = { e1rm: (h) => h.e1rm, topWeight: (h) => h.topWeight, volume: (h) => h.volume };

/** Chart series for one lift. A point is a PR if it beats every earlier point. */
export function progressSeries(history, metric = 'e1rm') {
  const pick = METRIC[metric] ?? METRIC.e1rm;
  let best = -Infinity;
  return history.map((h, i) => {
    const value = pick(h);
    const isPR = i > 0 && value > best;
    best = Math.max(best, value);
    return { date: h.date, value, isPR, entry: h };
  });
}

/**
 * Double progression: stay at a weight until every set at that weight hits the
 * top of the rep range, then add weight and drop back to the bottom of the range.
 */
export function suggestNext(lastSets, { repMin, repMax }, step) {
  if (!lastSets?.length) return null;
  const topWeight = Math.max(...lastSets.map((s) => s.w));
  const atTop = lastSets.filter((s) => s.w === topWeight);
  const minReps = Math.min(...atTop.map((s) => s.r));
  if (minReps >= repMax) {
    return { weight: round(topWeight + step, 2), reps: repMin, addWeight: true, reason: `Every set hit ${repMax} reps — add weight` };
  }
  return { weight: topWeight, reps: Math.min(minReps + 1, repMax), addWeight: false, reason: 'Beat last time by a rep' };
}

/**
 * Working sets per muscle in the 7 days starting at `weekStartISO`.
 * Primary movers get full credit, assisting muscles `secondaryCredit` (default ½).
 */
export function weeklySets(sessions, exercises, weekStartISO, secondaryCredit = 0.5) {
  const end = addDays(weekStartISO, 6);
  const out = {};
  for (const s of sessions) {
    if (s.date < weekStartISO || s.date > end) continue;
    for (const [exId, sets] of Object.entries(s.exercises ?? {})) {
      const ex = exercises[exId];
      if (!ex) continue;
      const n = sets.filter(isLogged).length;
      if (!n) continue;
      for (const m of ex.primary) out[m] = (out[m] ?? 0) + n;
      for (const m of ex.secondary) out[m] = (out[m] ?? 0) + n * secondaryCredit;
    }
  }
  return out;
}

// ── Bodyweight ──────────────────────────────────────────────────────────────

/** Trailing calendar-day moving average (smooths daily water-weight noise). */
export function movingAverage(entries, windowDays = 7) {
  return entries.map((e, i) => {
    let sum = 0;
    let n = 0;
    for (let j = i; j >= 0; j--) {
      if (daysBetween(entries[j].date, e.date) >= windowDays) break;
      sum += entries[j].w;
      n++;
    }
    return { ...e, avg: round(sum / n, 2) };
  });
}

/** Least-squares trend over the last `days` days, expressed per week. null if too little data. */
export function weeklyRate(entries, days = 28) {
  if (entries.length < 3) return null;
  const lastDate = entries[entries.length - 1].date;
  const win = entries.filter((e) => daysBetween(e.date, lastDate) < days);
  if (win.length < 3) return null;
  const x0 = win[0].date;
  const xs = win.map((e) => daysBetween(x0, e.date));
  if (xs[xs.length - 1] < 7) return null;
  const n = win.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = win.reduce((a, e) => a + e.w, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (win[i].w - my);
    den += (xs[i] - mx) ** 2;
  }
  return den ? round((num / den) * 7, 2) : null;
}

/** Lean-bulk guideline: gain roughly 0.25–0.5 % of bodyweight per week. */
export function bulkTarget(bodyweight) {
  return { min: round(bodyweight * 0.0025, 2), max: round(bodyweight * 0.005, 2) };
}
