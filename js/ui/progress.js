// Progress screen: per-lift chart (est. 1RM / top weight / volume), PR markers,
// recent sessions, and this week's sets per muscle against the plan.

import { DAYS, EXERCISES, MUSCLES, plannedWeeklySets } from '../data/routine.js';
import { formatShort, parseISO, weekStart } from '../lib/dates.js';
import { exerciseHistory, progressSeries, round, weeklySets } from '../lib/stats.js';
import { lineChart } from './charts.js';
import { esc, fmt, fmtInt } from './util.js';

const METRICS = {
  e1rm: { label: 'Est. 1RM', short: 'e1RM' },
  topWeight: { label: 'Top weight', short: 'top set' },
  volume: { label: 'Volume', short: 'volume' },
};

function defaultLift(app) {
  const withData = DAYS.flatMap((d) => d.exercises).find((e) => exerciseHistory(app.store.sessions(), e.id).length);
  return withData?.id ?? DAYS[0].exercises[0].id;
}

function liftPicker(app) {
  const { ui, store } = app;
  const has = new Set(store.sessions().flatMap((s) => Object.keys(s.exercises)));
  return `<label class="select-wrap"><span class="eyebrow">Lift</span>
    <select data-change="pg:lift" aria-label="Choose a lift">
      ${DAYS.map((d) => `<optgroup label="${d.name}">${d.exercises.map((e) =>
        `<option value="${e.id}" ${e.id === ui.exId ? 'selected' : ''}>${esc(EXERCISES[e.id].name)}${has.has(e.id) ? ' •' : ''}</option>`).join('')}</optgroup>`).join('')}
    </select></label>`;
}

function weekBars(app) {
  const planned = plannedWeeklySets();
  const actual = weeklySets(app.store.sessions(), EXERCISES, weekStart(app.today));
  const rows = Object.keys(planned).sort((a, b) => planned[b] - planned[a]).map((m) => {
    const a = actual[m] ?? 0;
    const p = planned[m];
    const pct = Math.min(100, Math.round((a / p) * 100));
    return `<div class="bar-row">
      <span class="bar-label">${MUSCLES[m].label}</span>
      <div class="bar"><i style="width:${pct}%" class="${a >= p ? 'full' : ''}"></i></div>
      <span class="bar-val">${fmt(round(a, 1))}<small>/${fmt(p)}</small></span>
    </div>`;
  });
  return `<section class="card">
    <h3>This week vs plan</h3>
    <p class="muted small">Working sets per muscle since Monday. Assisting muscles count half.</p>
    ${rows.join('')}
  </section>`;
}

export function render(app) {
  const { ui, store } = app;
  if (!ui.exId) ui.exId = defaultLift(app);
  const unit = store.unit;
  const hist = exerciseHistory(store.sessions(), ui.exId);
  const series = progressSeries(hist, ui.metric);
  const m = METRICS[ui.metric];
  const ex = EXERCISES[ui.exId];

  const points = series.map((p) => ({
    t: parseISO(p.date).getTime(),
    v: p.value,
    pr: p.isPR,
    tip: `${formatShort(p.date)} · ${fmt(p.entry.topWeight)}×${p.entry.topReps} top set · ${m.short} ${fmtInt(p.value)} ${ui.metric === 'volume' ? unit : unit}${p.isPR ? ' · PR' : ''}`,
  }));

  const best = hist.length ? Math.max(...hist.map((h) => h.e1rm)) : null;
  const heaviest = hist.length ? Math.max(...hist.map((h) => h.topWeight)) : null;
  const first = hist[0];
  const last = hist[hist.length - 1];
  const gain = first && last && first !== last ? round(((last.e1rm - first.e1rm) / first.e1rm) * 100, 1) : null;
  const prCount = series.filter((p) => p.isPR).length;

  const recent = hist.slice(-5).reverse().map((h) => {
    const idx = hist.indexOf(h);
    const isPR = series[idx].isPR;
    const sets = h.raw.filter((s) => s.done && s.w > 0 && s.r > 0).map((s) => `${fmt(s.w)}×${s.r}`).join('  ·  ');
    return `<li><div><b>${formatShort(h.date)}</b>${isPR ? '<span class="pr-badge">PR</span>' : ''}</div><span>${sets}</span></li>`;
  }).join('');

  return `
  ${liftPicker(app)}
  <div class="seg" role="tablist" aria-label="Chart metric">
    ${Object.entries(METRICS).map(([k, v]) => `<button type="button" role="tab" class="${k === ui.metric ? 'on' : ''}" aria-selected="${k === ui.metric}" data-act="pg:metric" data-metric="${k}">${v.label}</button>`).join('')}
  </div>
  <section class="card">
    <div class="card-head"><h3>${esc(ex.name)}</h3><span class="muted small">${unit}</span></div>
    ${lineChart({
      series: [{ name: m.label, color: 'var(--accent)', points }],
      unit,
      empty: 'No sets logged for this lift yet. Log it on the Workout tab and your curve starts here.',
    })}
    <div class="tiles">
      <div class="tile"><span>Best e1RM</span><b>${best ? fmtInt(best) : '—'}</b></div>
      <div class="tile"><span>Heaviest</span><b>${heaviest ? fmt(heaviest) : '—'}</b></div>
      <div class="tile"><span>Sessions</span><b>${hist.length}</b></div>
      <div class="tile ${gain > 0 ? 'good' : ''}"><span>Since first</span><b>${gain == null ? '—' : `${gain > 0 ? '+' : ''}${gain}%`}</b></div>
    </div>
    ${prCount ? `<p class="muted small center">${prCount} personal record${prCount === 1 ? '' : 's'} on this lift</p>` : ''}
  </section>
  ${recent ? `<section class="card"><h3>Recent sessions</h3><ul class="recent">${recent}</ul></section>` : ''}
  ${weekBars(app)}`;
}

export const actions = {
  'pg:metric'(app, el) {
    app.ui.metric = el.dataset.metric;
    app.render();
  },
  'pg:lift'(app, el) {
    app.ui.exId = el.value;
    app.render();
  },
};
