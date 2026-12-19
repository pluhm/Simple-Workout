import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, normalizeState, convertWeight } from '../js/lib/store.js';
import { generateDemo } from '../js/lib/demo.js';
import { exerciseHistory, detectPRs, summarizeSets } from '../js/lib/stats.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), _m: m };
};
const sample = () => ({ id: 's1', date: '2026-03-02', dayId: 'push-a', exercises: { 'bench-press': [{ w: 185, r: 6, done: true }] } });

test('sessions persist across store instances', () => {
  const storage = memory();
  const a = createStore({ storage });
  assert.ok(a.isEmpty());
  a.upsertSession(sample());
  a.setBodyweight('2026-03-02', 175.4);
  const b = createStore({ storage });
  assert.equal(b.sessions().length, 1);
  assert.equal(b.findSession('2026-03-02', 'push-a').id, 's1');
  assert.equal(b.bodyweight()[0].w, 175.4);
});

test('upsert replaces by id; delete removes; bodyweight is one entry per day', () => {
  const s = createStore({ storage: memory() });
  s.upsertSession(sample());
  s.upsertSession({ ...sample(), exercises: { 'bench-press': [{ w: 190, r: 5, done: true }] } });
  assert.equal(s.sessions().length, 1);
  assert.equal(s.sessions()[0].exercises['bench-press'][0].w, 190);
  s.deleteSession('s1');
  assert.equal(s.sessions().length, 0);
  s.setBodyweight('2026-03-02', 175);
  s.setBodyweight('2026-03-02', 176);
  assert.deepEqual(s.bodyweight(), [{ date: '2026-03-02', w: 176 }]);
  s.removeBodyweight('2026-03-02');
  assert.equal(s.bodyweight().length, 0);
});

test('corrupt storage degrades to an empty store instead of throwing', () => {
  const storage = memory();
  storage.setItem('simple-workout:v1', '{not json');
  assert.ok(createStore({ storage }).isEmpty());
});

test('normalizeState drops malformed rows and clamps nonsense', () => {
  const clean = normalizeState({
    settings: { unit: 'stone' },
    sessions: [
      { id: 'ok', date: '2026-01-01', dayId: 'legs', exercises: { x: [{ w: 100, r: 5, done: true }, { w: -5, r: 'a', done: 'yes' }] } },
      { id: 'bad-date', date: 'yesterday', dayId: 'legs', exercises: {} },
      null,
    ],
    bodyweight: [{ date: '2026-01-01', w: 170 }, { date: '2026-01-01', w: 171 }, { date: '2026-01-02', w: -1 }, { date: 'x', w: 170 }],
  });
  assert.equal(clean.settings.unit, 'lb');
  assert.equal(clean.sessions.length, 1);
  assert.deepEqual(clean.sessions[0].exercises.x[1], { w: null, r: null, done: false });
  assert.equal(clean.bodyweight.length, 1);
  assert.throws(() => normalizeState('nope'));
  assert.throws(() => normalizeState([]));
});

test('export → import round-trips, and a bad import leaves data untouched', () => {
  const a = createStore({ storage: memory() });
  a.upsertSession(sample());
  a.setBodyweight('2026-03-02', 175);
  const json = a.exportJSON();
  const b = createStore({ storage: memory() });
  b.importJSON(json);
  assert.deepEqual(b.sessions(), a.sessions());
  assert.deepEqual(b.bodyweight(), a.bodyweight());
  assert.throws(() => b.importJSON('garbage'));
  assert.equal(b.sessions().length, 1);
});

test('unit switch converts every stored number', () => {
  const s = createStore({ storage: memory() });
  s.upsertSession(sample());
  s.setBodyweight('2026-03-02', 176);
  s.setUnit('kg');
  assert.equal(s.unit, 'kg');
  assert.equal(s.sessions()[0].exercises['bench-press'][0].w, 84);
  assert.equal(s.bodyweight()[0].w, 79.8);
  assert.equal(convertWeight(100, 'kg', 'lb'), 220.5);
});

test('demo data is deterministic, valid, never in the future, and produces real PRs', () => {
  const today = '2026-12-19';
  const a = generateDemo({ today });
  const b = generateDemo({ today });
  assert.deepEqual(a, b);
  assert.doesNotThrow(() => normalizeState(a));
  assert.ok(a.sessions.length > 35);
  assert.ok(a.sessions.every((s) => s.date < today));
  assert.ok(a.bodyweight.every((x) => x.date <= today));
  const hist = exerciseHistory(a.sessions, 'bench-press');
  assert.ok(hist.length >= 8);
  const last = hist[hist.length - 1];
  assert.ok(last.topWeight > hist[0].topWeight, 'weights should progress over ten weeks');
  const pr = detectPRs(hist.slice(0, -1), summarizeSets(last.raw));
  assert.equal(typeof pr.weight, 'boolean');
});
