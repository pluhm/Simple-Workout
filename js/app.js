// Application shell: state, tab routing, global event delegation, toast, settings.
// Screens live in ./ui/* and expose `render(app)` plus an `actions` map keyed by the
// `data-act` / `data-change` attributes in their markup.

import { suggestedDayFor } from './data/routine.js';
import { toISO } from './lib/dates.js';
import { generateDemo } from './lib/demo.js';
import { createStore } from './lib/store.js';
import * as plan from './ui/plan.js';
import * as progress from './ui/progress.js';
import * as weight from './ui/weight.js';
import * as workout from './ui/workout.js';
import { esc, icon } from './ui/util.js';

const TABS = {
  workout: { title: 'Workout', view: workout },
  progress: { title: 'Progress', view: progress },
  weight: { title: 'Bodyweight', view: weight },
  plan: { title: 'Plan', view: plan },
};

// ?demo opens a separate, auto-filled sandbox so reviewers can explore without touching real data.
const isDemo = new URLSearchParams(location.search).has('demo');
const store = createStore({ key: isDemo ? 'simple-workout:demo' : 'simple-workout:v1' });
const today = toISO();
if (isDemo) store.replaceAll(generateDemo({ today, unit: store.unit }));

const $ = (sel) => document.querySelector(sel);

const app = {
  store,
  today,
  root: $('#view'),
  ui: {
    tab: 'workout',
    date: today,
    dayId: suggestedDayFor(today),
    draftKey: null,
    metric: 'e1rm',
    exId: null,
    bwRange: 90,
    bwDate: today,
    bwValue: null,
    planOpen: null,
  },

  render() {
    const y = window.scrollY;
    const tab = TABS[this.ui.tab];
    $('#title').textContent = tab.title;
    this.root.innerHTML = tab.view.render(this);
    document.querySelectorAll('#tabs button').forEach((b) => {
      const on = b.dataset.tab === this.ui.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
    });
    window.scrollTo(0, y);
  },

  toast(message, { label, onAction } = {}) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(message)}</span>${label ? `<button type="button" id="toast-act">${icon.undo}${esc(label)}</button>` : ''}`;
    el.classList.add('show');
    clearTimeout(app._toastTimer);
    app._toastTimer = setTimeout(() => el.classList.remove('show'), label ? 6000 : 2600);
    if (label) {
      $('#toast-act').onclick = () => { el.classList.remove('show'); onAction?.(); };
    }
  },
};

// ── Settings sheet ──────────────────────────────────────────────────────────

function renderSettings() {
  const unit = store.unit;
  $('#sheet-body').innerHTML = `
    <h2>Settings</h2>
    <div class="set-block">
      <h3>Units</h3>
      <div class="seg" role="group" aria-label="Weight unit">
        ${['lb', 'kg'].map((u) => `<button type="button" class="${u === unit ? 'on' : ''}" aria-pressed="${u === unit}" data-act="set:unit" data-unit="${u}">${u}</button>`).join('')}
      </div>
      <p class="muted small">Switching converts all saved weights (lifts rounded to 0.5, bodyweight to 0.1).</p>
    </div>
    <div class="set-block">
      <h3>Your data</h3>
      <p class="muted small">Everything lives on this device only — no account, no server. Back it up now and then.</p>
      <div class="btn-grid">
        <button type="button" class="btn ghost" data-act="set:export">Export backup</button>
        <button type="button" class="btn ghost" data-act="set:import">Import backup</button>
      </div>
    </div>
    <div class="set-block">
      <h3>Demo &amp; reset</h3>
      <div class="btn-grid">
        <button type="button" class="btn ghost" data-act="set:demo">Load demo data</button>
        <button type="button" class="btn danger" data-act="set:reset">Erase everything</button>
      </div>
    </div>
    <button type="button" class="btn primary wide" data-act="set:close">Done</button>
    <p class="muted small center about">Simple Workout · open source · v1.0</p>`;
}

const invalidate = () => { app.ui.draftKey = null; app.ui.bwValue = null; };

const appActions = {
  tab(a, el) {
    a.ui.tab = el.dataset.tab;
    a.render();
    window.scrollTo(0, 0);
  },
  'set:open'() { renderSettings(); $('#sheet').hidden = false; document.body.classList.add('lock'); },
  'set:close'() { $('#sheet').hidden = true; document.body.classList.remove('lock'); },
  'set:unit'(a, el) {
    store.setUnit(el.dataset.unit);
    invalidate();
    renderSettings();
    a.render();
  },
  'set:export'() {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `simple-workout-backup-${today}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  },
  'set:import'() { $('#file').click(); },
  'set:demo'(a) {
    if (!store.isEmpty() && !confirm('Replace your current data with demo data?')) return;
    store.replaceAll(generateDemo({ today, unit: store.unit }));
    invalidate();
    appActions['set:close']();
    a.render();
    a.toast('Demo data loaded');
  },
  'set:reset'(a) {
    if (!confirm('Erase ALL workouts and bodyweight entries on this device? This cannot be undone.')) return;
    store.reset();
    invalidate();
    appActions['set:close']();
    a.render();
    a.toast('All data erased');
  },
};

const ACTIONS = { ...workout.actions, ...progress.actions, ...weight.actions, ...plan.actions, ...appActions };

// ── Global event delegation ─────────────────────────────────────────────────

document.addEventListener('click', (e) => {
  const hit = e.target.closest('[data-tip]');
  if (hit) {
    const chart = hit.closest('.chart');
    chart.querySelectorAll('.hit.sel').forEach((n) => n.classList.remove('sel'));
    hit.classList.add('sel');
    chart.querySelector('[data-readout]').textContent = hit.dataset.tip;
    return;
  }
  const el = e.target.closest('[data-act], [data-tab]');
  if (!el || el.disabled) return;
  const name = el.dataset.act ?? 'tab';
  ACTIONS[name]?.(app, el, e);
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el) ACTIONS[el.dataset.change]?.(app, el, e);
});

$('#file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    store.importJSON(await file.text());
    invalidate();
    appActions['set:close']();
    app.render();
    app.toast('Backup restored');
  } catch {
    app.toast('That file isn’t a Simple Workout backup');
  }
});

$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') appActions['set:close'](); });
document.addEventListener('animationend', (e) => e.target.classList?.remove('shake'));

// If the app stays open past midnight, roll "today" forward when it comes back into view.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || toISO() === app.today) return;
  const wasToday = app.ui.date === app.today;
  app.today = toISO();
  if (wasToday) { app.ui.date = app.today; app.ui.dayId = suggestedDayFor(app.today); app.ui.draftKey = null; }
  app.ui.bwDate = app.today;
  app.render();
});

// ── Boot ────────────────────────────────────────────────────────────────────

if (isDemo) {
  $('#demo-banner').hidden = false;
}
$('#settings-btn').innerHTML = icon.gear;
app.render();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is a bonus, never fatal */ });
}
