// Persistence layer: a tiny, dependency-free store on top of localStorage.
//
// Storage is injected so the exact same code runs in the browser and in Node tests.
// Data is validated on load and on import, so a corrupt or hand-edited file can
// never crash the app — bad rows are dropped, not trusted.

export const SCHEMA_VERSION = 1;
export const DEFAULT_KEY = 'simple-workout:v1';

const LB_PER_KG = 2.20462262;

export const convertWeight = (value, from, to, step = 0.5) => {
  if (value == null || from === to) return value;
  const raw = from === 'lb' ? value / LB_PER_KG : value * LB_PER_KG;
  return Number((Math.round(raw / step) * step).toFixed(2));
};

const emptyState = () => ({ version: SCHEMA_VERSION, settings: { unit: 'lb' }, sessions: [], bodyweight: [] });

const num = (v, { min = 0, max = Infinity } = {}) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;

const isISO = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Validate untrusted input and return a clean state (or throw if it is unusable). */
export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Not a Simple Workout backup');
  const state = emptyState();
  state.settings.unit = raw.settings?.unit === 'kg' ? 'kg' : 'lb';

  for (const s of Array.isArray(raw.sessions) ? raw.sessions : []) {
    if (!s || typeof s.id !== 'string' || !isISO(s.date) || typeof s.dayId !== 'string') continue;
    const exercises = {};
    for (const [exId, sets] of Object.entries(s.exercises ?? {})) {
      if (!Array.isArray(sets)) continue;
      exercises[exId] = sets.map((x) => ({
        w: num(x?.w, { max: 5000 }),
        r: num(x?.r, { max: 500 }),
        done: x?.done === true,
      }));
    }
    state.sessions.push({ id: s.id, date: s.date, dayId: s.dayId, exercises });
  }

  const seen = new Set();
  for (const b of Array.isArray(raw.bodyweight) ? raw.bodyweight : []) {
    const w = num(b?.w, { min: 1, max: 2000 });
    if (!isISO(b?.date) || w == null || seen.has(b.date)) continue;
    seen.add(b.date);
    state.bodyweight.push({ date: b.date, w });
  }
  state.bodyweight.sort((a, b) => (a.date < b.date ? -1 : 1));
  state.sessions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return state;
}

export function createStore({ storage = globalThis.localStorage, key = DEFAULT_KEY } = {}) {
  let state = load();

  function load() {
    try {
      const raw = storage?.getItem(key);
      return raw ? normalizeState(JSON.parse(raw)) : emptyState();
    } catch {
      return emptyState(); // unreadable data → start clean rather than crash
    }
  }

  function save() {
    try {
      storage?.setItem(key, JSON.stringify(state));
      return true;
    } catch {
      return false; // quota exceeded / private mode
    }
  }

  const sortSessions = () => state.sessions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    get unit() { return state.settings.unit; },
    isEmpty: () => !state.sessions.length && !state.bodyweight.length,
    sessions: () => state.sessions,
    bodyweight: () => state.bodyweight,
    findSession: (date, dayId) => state.sessions.find((s) => s.date === date && s.dayId === dayId) ?? null,

    upsertSession(session) {
      const clean = JSON.parse(JSON.stringify(session));
      const i = state.sessions.findIndex((s) => s.id === clean.id);
      if (i >= 0) state.sessions[i] = clean;
      else state.sessions.push(clean);
      sortSessions();
      return save();
    },

    deleteSession(id) {
      const before = state.sessions.length;
      state.sessions = state.sessions.filter((s) => s.id !== id);
      return before === state.sessions.length ? true : save();
    },

    setBodyweight(date, w) {
      const i = state.bodyweight.findIndex((b) => b.date === date);
      if (i >= 0) state.bodyweight[i] = { date, w };
      else state.bodyweight.push({ date, w });
      state.bodyweight.sort((a, b) => (a.date < b.date ? -1 : 1));
      return save();
    },

    removeBodyweight(date) {
      state.bodyweight = state.bodyweight.filter((b) => b.date !== date);
      return save();
    },

    /** Switch lb ↔ kg and convert every stored number (lifts to 0.5, bodyweight to 0.1). */
    setUnit(unit) {
      if (unit === state.settings.unit || (unit !== 'lb' && unit !== 'kg')) return;
      const from = state.settings.unit;
      for (const s of state.sessions) {
        for (const sets of Object.values(s.exercises)) {
          for (const x of sets) x.w = convertWeight(x.w, from, unit, 0.5);
        }
      }
      for (const b of state.bodyweight) b.w = convertWeight(b.w, from, unit, 0.1);
      state.settings.unit = unit;
      save();
    },

    exportJSON: () => JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2),

    /** Replace everything with a validated backup. Throws on garbage and leaves data untouched. */
    importJSON(text) {
      state = normalizeState(JSON.parse(text));
      return save();
    },

    replaceAll(next) {
      state = normalizeState(next);
      return save();
    },

    reset() {
      state = emptyState();
      save();
    },
  };
}
