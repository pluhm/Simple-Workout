// The training program: muscle groups, exercises, and the weekly split.
//
// Split: 5 days / week, Push–Pull–Legs–Push–Pull.
//   • Chest, back and shoulders are each trained twice a week (heavy + volume day).
//   • Arms get direct work on both push and pull days.
//   • One dedicated leg day: upper-body emphasis without skipping legs.
//
// Pure data + pure helpers, so it is trivially unit-testable (see tests/routine.test.js).

import { weekdayIndex } from '../lib/dates.js';

export const MUSCLES = {
  chest: { label: 'Chest' },
  shoulders: { label: 'Shoulders' },
  'rear-delts': { label: 'Rear delts' },
  triceps: { label: 'Triceps' },
  biceps: { label: 'Biceps' },
  forearms: { label: 'Forearms' },
  traps: { label: 'Traps' },
  lats: { label: 'Lats' },
  'upper-back': { label: 'Upper back' },
  'lower-back': { label: 'Lower back' },
  abs: { label: 'Abs' },
  quads: { label: 'Quads' },
  hamstrings: { label: 'Hamstrings' },
  glutes: { label: 'Glutes' },
  calves: { label: 'Calves' },
};

// step = smallest sensible jump in lb (halved for kg).
export const EXERCISES = {
  // — Push —
  'bench-press': { name: 'Barbell Bench Press', equipment: 'Barbell', primary: ['chest'], secondary: ['shoulders', 'triceps'], step: 5 },
  'seated-db-press': { name: 'Seated Dumbbell Shoulder Press', equipment: 'Dumbbell', primary: ['shoulders'], secondary: ['triceps'], step: 5 },
  'incline-db-press': { name: 'Incline Dumbbell Press', equipment: 'Dumbbell', primary: ['chest'], secondary: ['shoulders', 'triceps'], step: 5 },
  'cable-lateral-raise': { name: 'Cable Lateral Raise', equipment: 'Cable', primary: ['shoulders'], secondary: [], step: 2.5 },
  'rope-pushdown': { name: 'Triceps Rope Pushdown', equipment: 'Cable', primary: ['triceps'], secondary: [], step: 5 },
  'oh-cable-extension': { name: 'Overhead Cable Triceps Extension', equipment: 'Cable', primary: ['triceps'], secondary: [], step: 5 },
  'ohp': { name: 'Standing Overhead Press', equipment: 'Barbell', primary: ['shoulders'], secondary: ['triceps', 'chest', 'abs'], step: 5 },
  'db-bench-press': { name: 'Dumbbell Bench Press', equipment: 'Dumbbell', primary: ['chest'], secondary: ['shoulders', 'triceps'], step: 5 },
  'cable-fly': { name: 'Cable Chest Fly', equipment: 'Cable', primary: ['chest'], secondary: ['shoulders'], step: 5 },
  'db-lateral-raise': { name: 'Dumbbell Lateral Raise', equipment: 'Dumbbell', primary: ['shoulders'], secondary: [], step: 2.5 },
  'skullcrusher': { name: 'EZ-Bar Skull Crusher', equipment: 'Barbell', primary: ['triceps'], secondary: [], step: 5 },
  // — Pull —
  'barbell-row': { name: 'Barbell Row', equipment: 'Barbell', primary: ['lats', 'upper-back'], secondary: ['biceps', 'lower-back', 'rear-delts', 'forearms'], step: 5 },
  'lat-pulldown': { name: 'Lat Pulldown', equipment: 'Cable', primary: ['lats'], secondary: ['biceps', 'upper-back'], step: 5 },
  'seated-cable-row': { name: 'Seated Cable Row', equipment: 'Cable', primary: ['upper-back'], secondary: ['lats', 'biceps', 'rear-delts'], step: 5 },
  'face-pull': { name: 'Face Pull', equipment: 'Cable', primary: ['rear-delts'], secondary: ['upper-back', 'traps'], step: 5 },
  'barbell-curl': { name: 'Barbell Curl', equipment: 'Barbell', primary: ['biceps'], secondary: ['forearms'], step: 5 },
  'hammer-curl': { name: 'Dumbbell Hammer Curl', equipment: 'Dumbbell', primary: ['biceps', 'forearms'], secondary: [], step: 2.5 },
  'chest-supported-row': { name: 'Chest-Supported Row', equipment: 'Machine', primary: ['upper-back', 'lats'], secondary: ['biceps', 'rear-delts'], step: 5 },
  'one-arm-db-row': { name: 'Single-Arm Dumbbell Row', equipment: 'Dumbbell', primary: ['lats'], secondary: ['upper-back', 'biceps', 'forearms'], step: 5 },
  'straight-arm-pulldown': { name: 'Straight-Arm Pulldown', equipment: 'Cable', primary: ['lats'], secondary: [], step: 5 },
  'reverse-pec-deck': { name: 'Reverse Pec Deck', equipment: 'Machine', primary: ['rear-delts'], secondary: ['upper-back'], step: 5 },
  'barbell-shrug': { name: 'Barbell Shrug', equipment: 'Barbell', primary: ['traps'], secondary: ['forearms'], step: 10 },
  'incline-db-curl': { name: 'Incline Dumbbell Curl', equipment: 'Dumbbell', primary: ['biceps'], secondary: [], step: 2.5 },
  // — Legs —
  'back-squat': { name: 'Barbell Back Squat', equipment: 'Barbell', primary: ['quads', 'glutes'], secondary: ['hamstrings', 'lower-back', 'abs'], step: 5 },
  'rdl': { name: 'Romanian Deadlift', equipment: 'Barbell', primary: ['hamstrings', 'glutes'], secondary: ['lower-back', 'forearms', 'traps'], step: 5 },
  'leg-press': { name: 'Leg Press', equipment: 'Machine', primary: ['quads'], secondary: ['glutes'], step: 10 },
  'leg-curl': { name: 'Leg Curl', equipment: 'Machine', primary: ['hamstrings'], secondary: [], step: 5 },
  'calf-raise': { name: 'Standing Calf Raise', equipment: 'Machine', primary: ['calves'], secondary: [], step: 10 },
  'cable-crunch': { name: 'Cable Crunch', equipment: 'Cable', primary: ['abs'], secondary: [], step: 5 },
};

// reps: [min, max] rep range used by the double-progression rule.
export const DAYS = [
  {
    id: 'push-a', name: 'Push A', style: 'Heavy', focus: 'Chest · Shoulders · Triceps',
    note: 'Heavy day. Leave 1–2 reps in the tank on the big presses; rest 2–3 min between compounds.',
    exercises: [
      { id: 'bench-press', sets: 4, reps: [5, 7] },
      { id: 'seated-db-press', sets: 3, reps: [6, 9] },
      { id: 'incline-db-press', sets: 3, reps: [8, 10] },
      { id: 'cable-lateral-raise', sets: 3, reps: [12, 15] },
      { id: 'rope-pushdown', sets: 3, reps: [10, 12] },
      { id: 'oh-cable-extension', sets: 3, reps: [10, 12] },
    ],
  },
  {
    id: 'pull-a', name: 'Pull A', style: 'Heavy', focus: 'Back · Rear delts · Biceps',
    note: 'Heavy day. Keep the torso still on rows and pull with the elbows, not the hands.',
    exercises: [
      { id: 'barbell-row', sets: 4, reps: [6, 8] },
      { id: 'lat-pulldown', sets: 3, reps: [8, 10] },
      { id: 'seated-cable-row', sets: 3, reps: [8, 12] },
      { id: 'face-pull', sets: 3, reps: [12, 15] },
      { id: 'barbell-curl', sets: 3, reps: [8, 10] },
      { id: 'hammer-curl', sets: 3, reps: [10, 12] },
    ],
  },
  {
    id: 'legs', name: 'Legs', style: 'Full', focus: 'Quads · Hamstrings · Glutes · Calves',
    note: 'Your one leg day, so make it count: squat deep, control the lowering, hit every set.',
    exercises: [
      { id: 'back-squat', sets: 4, reps: [5, 8] },
      { id: 'rdl', sets: 3, reps: [8, 10] },
      { id: 'leg-press', sets: 3, reps: [10, 12] },
      { id: 'leg-curl', sets: 3, reps: [10, 12] },
      { id: 'calf-raise', sets: 4, reps: [10, 15] },
      { id: 'cable-crunch', sets: 3, reps: [12, 15] },
    ],
  },
  {
    id: 'push-b', name: 'Push B', style: 'Volume', focus: 'Shoulders · Chest · Triceps',
    note: 'Volume day. Lighter loads, higher reps, a full stretch on every rep and 60–90 s rests.',
    exercises: [
      { id: 'ohp', sets: 4, reps: [6, 8] },
      { id: 'db-bench-press', sets: 3, reps: [8, 12] },
      { id: 'cable-fly', sets: 3, reps: [12, 15] },
      { id: 'db-lateral-raise', sets: 4, reps: [12, 20] },
      { id: 'skullcrusher', sets: 3, reps: [8, 12] },
    ],
  },
  {
    id: 'pull-b', name: 'Pull B', style: 'Volume', focus: 'Back · Traps · Rear delts · Biceps',
    note: 'Volume day. Chase the squeeze and a full stretch; stop sets 1–2 reps short of failure.',
    exercises: [
      { id: 'chest-supported-row', sets: 4, reps: [8, 12] },
      { id: 'one-arm-db-row', sets: 3, reps: [10, 12] },
      { id: 'straight-arm-pulldown', sets: 3, reps: [12, 15] },
      { id: 'reverse-pec-deck', sets: 4, reps: [12, 20] },
      { id: 'barbell-shrug', sets: 3, reps: [10, 12] },
      { id: 'incline-db-curl', sets: 3, reps: [10, 12] },
    ],
  },
];

export const DAY_BY_ID = Object.fromEntries(DAYS.map((d) => [d.id, d]));

/** Default weekly rhythm, Monday → Sunday. null = rest day. */
export const SCHEDULE = ['push-a', 'pull-a', 'legs', null, 'push-b', 'pull-b', null];

export const scheduledDayFor = (iso) => SCHEDULE[weekdayIndex(iso)];

/** The scheduled day for a date, or the next training day if it is a rest day. */
export function suggestedDayFor(iso) {
  const start = weekdayIndex(iso);
  for (let i = 0; i < 7; i++) {
    const id = SCHEDULE[(start + i) % 7];
    if (id) return id;
  }
  return DAYS[0].id;
}

/** Heat map for the body diagram: { muscleId: 2 (primary) | 1 (assisting) }. */
export function muscleLevels(exerciseIds) {
  const levels = {};
  for (const id of exerciseIds) {
    const ex = EXERCISES[id];
    if (!ex) continue;
    for (const m of ex.secondary) levels[m] = Math.max(levels[m] ?? 0, 1);
    for (const m of ex.primary) levels[m] = 2;
  }
  return levels;
}

export const dayMuscleLevels = (day) => muscleLevels(day.exercises.map((e) => e.id));

/** Weight a set toward a muscle: full credit for primary movers, half for assisting. */
export const SECONDARY_CREDIT = 0.5;

/** Planned working sets per muscle per week, from the program itself. */
export function plannedWeeklySets(days = DAYS) {
  const out = {};
  for (const day of days) {
    for (const item of day.exercises) {
      const ex = EXERCISES[item.id];
      for (const m of ex.primary) out[m] = (out[m] ?? 0) + item.sets;
      for (const m of ex.secondary) out[m] = (out[m] ?? 0) + item.sets * SECONDARY_CREDIT;
    }
  }
  return out;
}

/** How many separate days per week each muscle is trained (primary or assisting). */
export function weeklyFrequency(days = DAYS) {
  const out = {};
  for (const day of days) {
    for (const m of Object.keys(dayMuscleLevels(day))) out[m] = (out[m] ?? 0) + 1;
  }
  return out;
}
