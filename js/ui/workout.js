// Workout screen: pick a day, log weight × reps per set, compare to last session.
//
// State lives in `app.ui.draft` ({ exerciseId: [{ w, r, done }] }). It is rebuilt
// whenever the (date, day) pair changes and auto-saved to the store on every edit,
// so closing the app mid-workout never loses a set.

import { DAYS, DAY_BY_ID, EXERCISES, SCHEDULE, dayMuscleLevels, muscleLevels, scheduledDayFor, suggestedDayFor } from '../data/routine.js';
import { addDays, formatLong, formatShort, weekStart, WEEKDAYS, weekdayIndex } from '../lib/dates.js';
import { detectPRs, exerciseHistory, isLogged, round, suggestNext, summarizeSets } from '../lib/stats.js';
import { bodyMini, bodyPair, muscleChips } from './body.js';
import { clamp, esc, fmt, fmtInt, icon, repsLabel, uid } from './util.js';

const stepFor = (ex, unit) => (unit === 'kg' ? ex.step / 2 : ex.step);

// ── Draft handling ──────────────────────────────────────────────────────────

function buildDraft(app, day) {
  const { store, ui } = app;
  const existing = store.findSession(ui.date, day.id);
  const draft = {};
  for (const item of day.exercises) {
    const saved = existing?.exercises?.[item.id];
    if (saved?.length) { draft[item.id] = saved.map((s) => ({ ...s })); continue; }
    const hist = exerciseHistory(store.sessions(), item.id, { before: ui.date });
    const last = hist.length ? hist[hist.length - 1].raw.filter(isLogged) : [];
    draft[item.id] = Array.from({ length: item.sets }, (_, i) => {
      const src = last[i] ?? last[last.length - 1];
      return { w: src ? src.w : null, r: src ? src.r : item.reps[0], done: false };
    });
  }
  return { draft, sessionId: existing?.id ?? uid() };
}

export function ensureDraft(app) {
  const { ui } = app;
  const key = `${ui.date}|${ui.dayId}`;
  if (ui.draftKey === key) return;
  const built = buildDraft(app, DAY_BY_ID[ui.dayId]);
  ui.draft = built.draft;
  ui.sessionId = built.sessionId;
  ui.draftKey = key;
}

function persist(app) {
  const { ui, store } = app;
  const anyLogged = Object.values(ui.draft).some((sets) => sets.some(isLogged));
  if (anyLogged) store.upsertSession({ id: ui.sessionId, date: ui.date, dayId: ui.dayId, exercises: ui.draft });
  else store.deleteSession(ui.sessionId);
}

// ── Derived data for one exercise card ──────────────────────────────────────

function cardModel(app, item) {
  const { store, ui } = app;
  const ex = EXERCISES[item.id];
  const sets = ui.draft[item.id];
  const prior = exerciseHistory(store.sessions(), item.id, { before: ui.date });
  const last = prior.length ? prior[prior.length - 1] : null;
  const lastSets = last ? last.raw.filter(isLogged) : [];
  const summary = summarizeSets(sets);
  const pr = detectPRs(prior, summary);
  const suggestion = suggestNext(lastSets, { repMin: item.reps[0], repMax: item.reps[1] }, stepFor(ex, store.unit));
  return { ex, sets, last, lastSets, summary, pr, suggestion, step: stepFor(ex, store.unit) };
}

function prLabel(pr, i) {
  const e = pr.e1rm && pr.e1rmIndex === i;
  const w = pr.weight && pr.weightIndex === i;
  if (e && w) return 'PR';
  if (w) return 'Weight PR';
  if (e) return 'e1RM PR';
  return '';
}

// ── Rendering ───────────────────────────────────────────────────────────────

function renderSet(m, item, i, unit) {
  const s = m.sets[i];
  const lastSet = m.lastSets[i];
  const label = prLabel(m.pr, i);
  const hint = lastSet ? `last ${fmt(lastSet.w)}×${lastSet.r}` : m.last ? 'last —' : 'first log';
  return `
  <div class="set${s.done ? ' done' : ''}" data-i="${i}">
    <div class="set-meta">
      <span class="set-n">${String(i + 1).padStart(2, '0')}</span>
      <span class="set-last">${esc(hint)}</span>
      ${label ? `<span class="pr-badge">${label}</span>` : ''}
    </div>
    <div class="set-row">
      <div class="stepper">
        <button type="button" class="step" data-act="wk:step" data-f="w" data-d="-1" aria-label="Decrease weight">−</button>
        <input inputmode="decimal" enterkeyhint="done" data-change="wk:field" data-f="w" value="${fmt(s.w)}" placeholder="0" aria-label="Weight in ${unit}, set ${i + 1}">
        <button type="button" class="step" data-act="wk:step" data-f="w" data-d="1" aria-label="Increase weight">+</button>
      </div>
      <span class="times" aria-hidden="true">×</span>
      <div class="stepper">
        <button type="button" class="step" data-act="wk:step" data-f="r" data-d="-1" aria-label="Decrease reps">−</button>
        <input inputmode="numeric" enterkeyhint="done" data-change="wk:field" data-f="r" value="${fmt(s.r)}" placeholder="0" aria-label="Reps, set ${i + 1}">
        <button type="button" class="step" data-act="wk:step" data-f="r" data-d="1" aria-label="Increase reps">+</button>
      </div>
      <button type="button" class="check" data-act="wk:toggle" aria-pressed="${s.done}" aria-label="${s.done ? 'Undo set' : 'Log set'} ${i + 1}">${icon.check}</button>
    </div>
  </div>`;
}

function renderCard(app, item) {
  const unit = app.store.unit;
  const m = cardModel(app, item);
  const complete = m.sets.length > 0 && m.sets.every(isLogged);
  const anyPR = m.pr.weight || m.pr.e1rm;
  const levels = muscleLevels([item.id]);

  const sameBtn = m.lastSets.length
    ? `<button type="button" class="btn ghost" data-act="wk:same">↺ Same as last time <small>${formatShort(m.last.date)}</small></button>`
    : `<span class="first-time">First time logging this lift${m.pr.baseline ? ' — baseline set' : ''}</span>`;
  const sugg = m.suggestion
    ? `<button type="button" class="btn suggest" data-act="wk:suggest" title="${esc(m.suggestion.reason)}">Try ${fmt(m.suggestion.weight)} × ${m.suggestion.reps}${m.suggestion.addWeight ? ' ▲' : '+'}</button>`
    : '';

  return `
  <article class="card ex${complete ? ' complete' : ''}" data-ex="${item.id}">
    <header class="ex-head">
      <span class="ex-idx">${String(DAY_BY_ID[app.ui.dayId].exercises.indexOf(item) + 1).padStart(2, '0')}</span>
      ${bodyMini(levels)}
      <div class="ex-title">
        <h3>${esc(m.ex.name)}</h3>
        <p>${esc(m.ex.equipment)} · ${item.sets} × ${repsLabel(item.reps)} reps</p>
      </div>
      ${anyPR ? '<span class="pr-pill">PR</span>' : complete ? '<span class="done-pill">DONE</span>' : ''}
    </header>
    <div class="ex-actions">${sameBtn}${sugg}</div>
    <div class="set-cols"><span>Weight · ${unit}</span><span></span><span>Reps</span><span></span></div>
    ${m.sets.map((_, i) => renderSet(m, item, i, unit)).join('')}
    <footer class="ex-foot">
      <button type="button" class="btn ghost" data-act="wk:add-set">+ Add set</button>
      <button type="button" class="btn ghost" data-act="wk:remove-set" ${m.sets.length <= 1 ? 'disabled' : ''}>− Remove</button>
    </footer>
  </article>`;
}

function sessionStats(app) {
  const day = DAY_BY_ID[app.ui.dayId];
  let total = 0, done = 0, volume = 0, prs = 0;
  for (const item of day.exercises) {
    const m = cardModel(app, item);
    total += m.sets.length;
    done += m.sets.filter(isLogged).length;
    volume += m.summary?.volume ?? 0;
    if (m.pr.weight || m.pr.e1rm) prs++;
  }
  return { total, done, volume, prs };
}

function renderProgress(app) {
  const { total, done, volume, prs } = sessionStats(app);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return `
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div>
    <div class="stat-row">
      <div><b>${done}/${total}</b><span>sets</span></div>
      <div><b>${fmtInt(volume)}</b><span>${app.store.unit} volume</span></div>
      <div class="${prs ? 'gold' : ''}"><b>${prs}</b><span>PR${prs === 1 ? '' : 's'}</span></div>
    </div>`;
}

function renderDayPicker(app) {
  const { ui, store } = app;
  const ws = weekStart(ui.date);
  const doneIds = new Set(store.sessions().filter((s) => s.date >= ws && s.date <= addDays(ws, 6) && Object.values(s.exercises).some((sets) => sets.some(isLogged))).map((s) => s.dayId));
  const scheduled = scheduledDayFor(ui.date);
  return `<nav class="days" aria-label="Pick a workout day">${DAYS.map((d) => `
    <button type="button" class="day-chip${d.id === ui.dayId ? ' on' : ''}" data-act="wk:day" data-day="${d.id}" aria-pressed="${d.id === ui.dayId}">
      <b>${d.name}</b>
      <small>${d.id === scheduled ? 'Today' : WEEKDAYS[SCHEDULE.indexOf(d.id)]}</small>
      ${doneIds.has(d.id) ? '<i class="tick" aria-label="done this week">■</i>' : ''}
    </button>`).join('')}</nav>`;
}

export function render(app) {
  ensureDraft(app);
  const { ui } = app;
  const day = DAY_BY_ID[ui.dayId];
  const levels = dayMuscleLevels(day);
  const scheduled = scheduledDayFor(ui.date);
  const restNote = scheduled === null && !app.store.findSession(ui.date, ui.dayId)
    ? `<p class="rest-note">${WEEKDAYS[weekdayIndex(ui.date)]} is a scheduled rest day — here's the next session up. Rest is when you grow.</p>` : '';

  return `
  ${renderDayPicker(app)}
  <div class="date-row">
    <button type="button" class="icon-btn" data-act="wk:date" data-d="-1" aria-label="Previous day">${icon.chevL}</button>
    <label class="date-pick">
      <span>${formatLong(ui.date)}${ui.date === app.today ? ' · Today' : ''}</span>
      <input type="date" value="${ui.date}" max="${app.today}" data-change="wk:pick-date" aria-label="Workout date">
    </label>
    <button type="button" class="icon-btn" data-act="wk:date" data-d="1" aria-label="Next day" ${ui.date >= app.today ? 'disabled' : ''}>${icon.chevR}</button>
  </div>
  ${restNote}
  <section class="card hero">
    <div class="hero-top">
      <div>
        <p class="eyebrow">${day.style} day</p>
        <h2>${day.name}</h2>
        <p class="focus">${day.focus}</p>
      </div>
    </div>
    <div class="hero-body">
      ${bodyPair(levels, { height: 190 })}
      ${muscleChips(levels)}
    </div>
    <p class="day-note">${esc(day.note)}</p>
    <div id="wk-progress">${renderProgress(app)}</div>
  </section>
  <div id="wk-cards">${day.exercises.map((item) => renderCard(app, item)).join('')}</div>
  <section class="card finish" id="wk-finish">${renderFinish(app)}</section>`;
}

function renderFinish(app) {
  const { total, done, prs } = sessionStats(app);
  if (!done) return '<p class="muted">Check off each set as you finish it — everything saves instantly on this phone.</p>';
  if (done < total) return `<p><b>${total - done}</b> set${total - done === 1 ? '' : 's'} to go. Nice work so far${prs ? ` — ${prs} PR${prs === 1 ? '' : 's'} already!` : '.'}</p>`;
  return `<p class="all-done"><b>Session complete.</b> ${prs ? `${prs} personal record${prs === 1 ? '' : 's'} today. 🏆` : 'Eat, sleep, repeat.'}</p>`;
}

// ── Partial refreshes (keep scroll position + keyboard intact) ──────────────

let refreshing = false;

function refreshCard(app, exId) {
  const item = DAY_BY_ID[app.ui.dayId].exercises.find((e) => e.id === exId);
  const el = app.root.querySelector(`.ex[data-ex="${exId}"]`);
  refreshing = true; // removing a focused input fires blur → change; ignore that echo
  try {
    if (item && el) {
      const tpl = document.createElement('template');
      tpl.innerHTML = renderCard(app, item);
      el.replaceWith(tpl.content.firstElementChild);
    }
  } finally {
    refreshing = false;
  }
  app.root.querySelector('#wk-progress').innerHTML = renderProgress(app);
  app.root.querySelector('#wk-finish').innerHTML = renderFinish(app);
}

const ctx = (el) => {
  const card = el.closest('.ex');
  const setEl = el.closest('.set');
  return { exId: card?.dataset.ex, i: setEl ? Number(setEl.dataset.i) : -1 };
};

function setValue(app, exId, i, f, value) {
  const s = app.ui.draft[exId][i];
  s[f] = value;
  persist(app);
  refreshCard(app, exId);
}

// ── Actions ─────────────────────────────────────────────────────────────────

export const actions = {
  'wk:day'(app, el) {
    app.ui.dayId = el.dataset.day;
    app.render();
  },

  'wk:date'(app, el) {
    const next = addDays(app.ui.date, Number(el.dataset.d));
    if (next > app.today) return;
    gotoDate(app, next);
  },

  'wk:pick-date'(app, el) {
    if (el.value && el.value <= app.today) gotoDate(app, el.value);
  },

  'wk:step'(app, el) {
    const { exId, i } = ctx(el);
    const f = el.dataset.f;
    const dir = Number(el.dataset.d);
    const s = app.ui.draft[exId][i];
    const ex = EXERCISES[exId];
    if (f === 'w') setValue(app, exId, i, 'w', clamp(round((s.w ?? 0) + dir * stepFor(ex, app.store.unit), 2), 0, 5000));
    else setValue(app, exId, i, 'r', clamp((s.r ?? 0) + dir, 0, 500));
  },

  'wk:field'(app, el) {
    if (refreshing) return;
    const { exId, i } = ctx(el);
    const f = el.dataset.f;
    const n = parseFloat(el.value.replace(',', '.'));
    const valid = Number.isFinite(n) && n >= 0;
    const value = valid ? (f === 'r' ? Math.round(n) : round(n, 2)) : null;
    setValue(app, exId, i, f, value);
  },

  'wk:toggle'(app, el) {
    const { exId, i } = ctx(el);
    const s = app.ui.draft[exId][i];
    if (!s.done && !(s.w > 0 && s.r > 0)) {
      app.toast('Enter a weight and reps first');
      el.closest('.set').classList.add('shake');
      return;
    }
    s.done = !s.done;
    if (s.done) navigator.vibrate?.(18);
    persist(app);
    refreshCard(app, exId);
  },

  'wk:add-set'(app, el) {
    const { exId } = ctx(el);
    const sets = app.ui.draft[exId];
    const last = sets[sets.length - 1];
    sets.push({ w: last?.w ?? null, r: last?.r ?? DAY_BY_ID[app.ui.dayId].exercises.find((e) => e.id === exId).reps[0], done: false });
    persist(app);
    refreshCard(app, exId);
  },

  'wk:remove-set'(app, el) {
    const { exId } = ctx(el);
    const sets = app.ui.draft[exId];
    if (sets.length <= 1) return;
    sets.pop();
    persist(app);
    refreshCard(app, exId);
  },

  /** One tap: copy last session's sets and mark them all logged. Undo is offered. */
  'wk:same'(app, el) {
    const { exId } = ctx(el);
    const item = DAY_BY_ID[app.ui.dayId].exercises.find((e) => e.id === exId);
    const m = cardModel(app, item);
    if (!m.lastSets.length) return;
    const before = app.ui.draft[exId].map((s) => ({ ...s }));
    app.ui.draft[exId] = m.lastSets.map((s) => ({ w: s.w, r: s.r, done: true }));
    navigator.vibrate?.(18);
    persist(app);
    refreshCard(app, exId);
    app.toast('Logged — same as last time', {
      label: 'Undo',
      onAction: () => { app.ui.draft[exId] = before; persist(app); refreshCard(app, exId); },
    });
  },

  /** Apply the double-progression suggestion to every set that is not yet logged. */
  'wk:suggest'(app, el) {
    const { exId } = ctx(el);
    const item = DAY_BY_ID[app.ui.dayId].exercises.find((e) => e.id === exId);
    const { suggestion } = cardModel(app, item);
    if (!suggestion) return;
    for (const s of app.ui.draft[exId]) {
      if (s.done) continue;
      s.w = suggestion.weight;
      s.r = suggestion.reps;
    }
    persist(app);
    refreshCard(app, exId);
    app.toast(suggestion.reason);
  },
};

function gotoDate(app, date) {
  const { ui, store } = app;
  ui.date = date;
  const existing = store.sessions().find((s) => s.date === date);
  ui.dayId = existing ? existing.dayId : suggestedDayFor(date);
  app.render();
}
