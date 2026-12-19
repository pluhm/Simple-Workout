// Deterministic demo data: ten weeks of believable training + bodyweight history.
// Weights progress by actually running the app's own double-progression rule,
// so the demo exercises the same code paths real data does.

import { DAY_BY_ID, EXERCISES, SCHEDULE } from '../data/routine.js';
import { addDays, weekStart } from './dates.js';
import { suggestNext } from './stats.js';
import { convertWeight } from './store.js';

// Starting loads in lb (per hand for dumbbells).
const START = {
  'bench-press': 155, 'seated-db-press': 45, 'incline-db-press': 55, 'cable-lateral-raise': 12.5,
  'rope-pushdown': 50, 'oh-cable-extension': 40, 'ohp': 95, 'db-bench-press': 60, 'cable-fly': 25,
  'db-lateral-raise': 17.5, 'skullcrusher': 65, 'barbell-row': 135, 'lat-pulldown': 110,
  'seated-cable-row': 100, 'face-pull': 40, 'barbell-curl': 65, 'hammer-curl': 30,
  'chest-supported-row': 90, 'one-arm-db-row': 60, 'straight-arm-pulldown': 40, 'reverse-pec-deck': 70,
  'barbell-shrug': 185, 'incline-db-curl': 20, 'back-squat': 185, 'rdl': 155, 'leg-press': 270,
  'leg-curl': 80, 'calf-raise': 150, 'cable-crunch': 90,
};

// mulberry32: small, fast, seedable PRNG so the demo is identical on every load.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemo({ today, unit = 'lb', weeks = 10 } = {}) {
  const rand = rng(20260101);
  const sessions = [];
  const last = {}; // exerciseId → previous logged sets (feeds suggestNext)
  const firstMonday = addDays(weekStart(today), -7 * (weeks - 1));
  let n = 0;

  for (let w = 0; w < weeks; w++) {
    SCHEDULE.forEach((dayId, dow) => {
      if (!dayId) return;
      const date = addDays(firstMonday, w * 7 + dow);
      if (date >= today) return; // leave today open so the demo user can log something
      if (rand() < 0.07) return; // the odd missed session

      const exercises = {};
      for (const item of DAY_BY_ID[dayId].exercises) {
        const ex = EXERCISES[item.id];
        const [repMin, repMax] = item.reps;
        const target = suggestNext(last[item.id], { repMin, repMax }, ex.step)
          ?? { weight: START[item.id], reps: repMin + 1 };
        const sets = Array.from({ length: item.sets }, (_, i) => {
          const fatigue = i >= 2 && rand() < 0.35 ? 1 : 0;
          const miss = rand() < 0.2 ? 1 : 0;
          return { w: target.weight, r: Math.max(3, target.reps - fatigue - miss), done: true };
        });
        last[item.id] = sets;
        exercises[item.id] = sets;
      }
      sessions.push({ id: `demo-${++n}`, date, dayId, exercises });
    });
  }

  // ~0.75 lb/week gain with day-to-day water noise; a few skipped weigh-ins.
  const bodyweight = [];
  const start = addDays(firstMonday, 0);
  for (let d = 0; ; d++) {
    const date = addDays(start, d);
    if (date > today) break;
    if (rand() < 0.15) continue;
    bodyweight.push({ date, w: Math.round((168.4 + d * (0.75 / 7) + (rand() - 0.5) * 2.4) * 10) / 10 });
  }

  const state = { version: 1, settings: { unit: 'lb' }, sessions, bodyweight };
  if (unit === 'kg') {
    state.settings.unit = 'kg';
    for (const s of sessions) for (const sets of Object.values(s.exercises)) for (const x of sets) x.w = convertWeight(x.w, 'lb', 'kg', 0.5);
    for (const b of bodyweight) b.w = convertWeight(b.w, 'lb', 'kg', 0.1);
  }
  return state;
}

