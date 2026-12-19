import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAYS, EXERCISES, MUSCLES, SCHEDULE, DAY_BY_ID, scheduledDayFor, suggestedDayFor,
  muscleLevels, plannedWeeklySets, weeklyFrequency,
} from '../js/data/routine.js';

test('every exercise referenced by a day exists, with valid muscles and rep ranges', () => {
  for (const day of DAYS) {
    for (const item of day.exercises) {
      const ex = EXERCISES[item.id];
      assert.ok(ex, `${day.id} → unknown exercise ${item.id}`);
      assert.ok(item.sets >= 1 && item.sets <= 6);
      assert.ok(item.reps[0] > 0 && item.reps[0] < item.reps[1]);
    }
  }
  for (const [id, ex] of Object.entries(EXERCISES)) {
    assert.ok(ex.primary.length >= 1, `${id} needs a primary muscle`);
    for (const m of [...ex.primary, ...ex.secondary]) assert.ok(MUSCLES[m], `${id} → unknown muscle ${m}`);
    assert.ok(ex.step > 0);
  }
});

test('no exercise is orphaned and none appears twice in a week', () => {
  const used = DAYS.flatMap((d) => d.exercises.map((e) => e.id));
  assert.equal(new Set(used).size, used.length);
  assert.deepEqual(Object.keys(EXERCISES).sort(), [...used].sort());
});

test('program shape: 5 training days, exactly one leg day, upper-body emphasis', () => {
  assert.equal(SCHEDULE.filter(Boolean).length, 5);
  assert.equal(SCHEDULE.length, 7);
  const legMuscles = ['quads', 'hamstrings', 'glutes', 'calves'];
  const legDays = DAYS.filter((d) => d.exercises.some((e) => EXERCISES[e.id].primary.some((m) => legMuscles.includes(m))));
  assert.equal(legDays.length, 1);
  // Push day trains chest, shoulders and triceps together.
  for (const dayId of ['push-a', 'push-b']) {
    const lv = muscleLevels(DAY_BY_ID[dayId].exercises.map((e) => e.id));
    assert.equal(lv.chest, 2); assert.equal(lv.shoulders, 2); assert.equal(lv.triceps, 2);
  }
  const planned = plannedWeeklySets();
  const upper = ['chest', 'shoulders', 'triceps', 'biceps', 'lats', 'upper-back', 'rear-delts', 'traps'];
  const upperSets = upper.reduce((a, m) => a + (planned[m] ?? 0), 0);
  const lowerSets = legMuscles.reduce((a, m) => a + (planned[m] ?? 0), 0);
  assert.ok(upperSets > lowerSets * 3, 'upper body should dominate weekly volume');
});

test('major upper muscles are hit at least twice a week', () => {
  const f = weeklyFrequency();
  for (const m of ['chest', 'shoulders', 'triceps', 'lats', 'upper-back', 'biceps']) assert.ok(f[m] >= 2, m);
});

test('scheduling helpers', () => {
  assert.equal(scheduledDayFor('2026-12-14'), 'push-a'); // Monday
  assert.equal(scheduledDayFor('2026-12-17'), null); // Thursday = rest
  assert.equal(suggestedDayFor('2026-12-17'), 'push-b'); // rest → next training day
  assert.equal(suggestedDayFor('2026-12-20'), 'push-a'); // Sunday wraps to Monday
});

test('muscleLevels: primary beats assisting', () => {
  assert.deepEqual(muscleLevels(['bench-press']), { chest: 2, shoulders: 1, triceps: 1 });
  assert.equal(muscleLevels(['bench-press', 'rope-pushdown']).triceps, 2);
});
