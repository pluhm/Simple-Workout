import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  e1rm, summarizeSets, exerciseHistory, lastPerformance, detectPRs, progressSeries,
  suggestNext, weeklySets, movingAverage, weeklyRate, bulkTarget, isLogged,
} from '../js/lib/stats.js';
import { EXERCISES } from '../js/data/routine.js';

const set = (w, r, done = true) => ({ w, r, done });
const session = (id, date, exercises) => ({ id, date, dayId: 'push-a', exercises });

test('e1rm: Epley formula, single rep is its own max, junk input is 0', () => {
  assert.equal(e1rm(200, 1), 200);
  assert.equal(e1rm(200, 5), 233.3);
  assert.equal(e1rm(0, 5), 0);
  assert.equal(e1rm(100, 0), 0);
  assert.equal(e1rm(null, 5), 0);
});

test('isLogged requires done flag and positive numbers', () => {
  assert.equal(isLogged(set(100, 5)), true);
  assert.equal(isLogged(set(100, 5, false)), false);
  assert.equal(isLogged(set(0, 5)), false);
  assert.equal(isLogged(set(null, 5)), false);
  assert.equal(isLogged(undefined), false);
});

test('summarizeSets ignores unlogged sets and reports indices', () => {
  const s = summarizeSets([set(135, 10), set(185, 5), set(185, 7), set(225, 3, false)]);
  assert.equal(s.count, 3);
  assert.equal(s.volume, 135 * 10 + 185 * 5 + 185 * 7);
  assert.equal(s.topWeight, 185);
  assert.equal(s.topReps, 7); // tie on weight → more reps wins
  assert.equal(s.topIndex, 2);
  assert.equal(s.e1rmIndex, 2);
  assert.equal(summarizeSets([set(100, 5, false)]), null);
  assert.equal(summarizeSets([]), null);
});

test('exerciseHistory is chronological and honours `before`', () => {
  const sessions = [
    session('b', '2026-02-08', { x: [set(110, 5)] }),
    session('a', '2026-02-01', { x: [set(100, 5)] }),
    session('c', '2026-02-15', { x: [set(120, 5)] }),
    session('d', '2026-02-16', { y: [set(50, 5)] }),
  ];
  assert.deepEqual(exerciseHistory(sessions, 'x').map((h) => h.date), ['2026-02-01', '2026-02-08', '2026-02-15']);
  assert.deepEqual(exerciseHistory(sessions, 'x', { before: '2026-02-08' }).map((h) => h.date), ['2026-02-01']);
  assert.equal(lastPerformance(sessions, 'x', '2026-02-15').date, '2026-02-08');
  assert.equal(lastPerformance(sessions, 'x', '2026-02-01'), null);
});

test('detectPRs: baseline on first log, strict improvement afterwards', () => {
  const prior = exerciseHistory([session('a', '2026-01-01', { x: [set(100, 8)] })], 'x');
  assert.equal(detectPRs([], summarizeSets([set(100, 8)])).baseline, true);
  assert.equal(detectPRs([], summarizeSets([set(100, 8)])).weight, false);

  const weightPR = detectPRs(prior, summarizeSets([set(105, 3)]));
  assert.equal(weightPR.weight, true);
  assert.equal(weightPR.e1rm, false); // 105×3 (115.5) < 100×8 (126.7): heavier but not a better e1RM

  const repPR = detectPRs(prior, summarizeSets([set(100, 10)]));
  assert.equal(repPR.weight, false);
  assert.equal(repPR.e1rm, true);

  const tie = detectPRs(prior, summarizeSets([set(100, 8)]));
  assert.equal(tie.weight || tie.e1rm, false);
  assert.equal(detectPRs(prior, null).weight, false);
});

test('progressSeries marks a PR only when it beats every earlier point', () => {
  const sessions = [
    session('a', '2026-01-01', { x: [set(100, 5)] }),
    session('b', '2026-01-08', { x: [set(105, 5)] }),
    session('c', '2026-01-15', { x: [set(100, 5)] }),
    session('d', '2026-01-22', { x: [set(110, 5)] }),
  ];
  const series = progressSeries(exerciseHistory(sessions, 'x'), 'topWeight');
  assert.deepEqual(series.map((p) => p.isPR), [false, true, false, true]);
});

test('suggestNext: add a rep until the top of the range, then add weight', () => {
  const range = { repMin: 6, repMax: 8 };
  assert.deepEqual(
    (({ weight, reps, addWeight }) => ({ weight, reps, addWeight }))(suggestNext([set(100, 6), set(100, 7)], range, 5)),
    { weight: 100, reps: 7, addWeight: false },
  );
  const up = suggestNext([set(100, 8), set(100, 8), set(100, 8)], range, 5);
  assert.equal(up.weight, 105);
  assert.equal(up.reps, 6);
  assert.equal(up.addWeight, true);
  assert.equal(suggestNext([], range, 5), null);
  // lighter warm-up sets don't hold back the progression
  assert.equal(suggestNext([set(60, 12), set(100, 8), set(100, 8)], range, 5).weight, 105);
});

test('weeklySets weights primary 1.0 and assisting 0.5, only inside the week', () => {
  const sessions = [
    session('a', '2026-03-02', { 'bench-press': [set(100, 5), set(100, 5), set(100, 5, false)] }),
    session('b', '2026-03-09', { 'bench-press': [set(100, 5)] }), // next week
  ];
  const out = weeklySets(sessions, EXERCISES, '2026-03-02');
  assert.equal(out.chest, 2);
  assert.equal(out.triceps, 1);
  assert.equal(out.shoulders, 1);
  assert.equal(out.biceps, undefined);
});

test('movingAverage uses a trailing calendar window', () => {
  const e = [
    { date: '2026-03-01', w: 170 }, { date: '2026-03-02', w: 172 }, { date: '2026-03-10', w: 176 },
  ];
  const m = movingAverage(e, 7);
  assert.equal(m[1].avg, 171);
  assert.equal(m[2].avg, 176); // the earlier entries are > 7 days old
});

test('weeklyRate recovers a known slope and refuses tiny samples', () => {
  const entries = Array.from({ length: 29 }, (_, i) => ({
    date: `2026-03-${String(i + 1).padStart(2, '0')}`, w: 170 + i * (0.8 / 7),
  }));
  assert.equal(weeklyRate(entries), 0.8);
  assert.equal(weeklyRate(entries.slice(0, 2)), null);
  assert.equal(weeklyRate(entries.slice(0, 5)), null); // spans < 7 days
});

test('bulkTarget is 0.25–0.5% of bodyweight per week', () => {
  assert.deepEqual(bulkTarget(180), { min: 0.45, max: 0.9 });
});
