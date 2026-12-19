// Bodyweight screen: quick log, 7-day moving average, weekly trend vs a lean-bulk target.

import { addDays, formatLong, formatShort, parseISO } from '../lib/dates.js';
import { bulkTarget, movingAverage, round, weeklyRate } from '../lib/stats.js';
import { lineChart } from './charts.js';
import { clamp, fmt } from './util.js';

const RANGES = [[30, '30 days'], [90, '90 days'], [0, 'All']]; // array: object keys would reorder numerically

export function render(app) {
  const { store, ui } = app;
  const unit = store.unit;
  const all = store.bodyweight();
  const withAvg = movingAverage(all, 7);
  const cutoff = ui.bwRange ? addDays(app.today, -ui.bwRange) : '0000-00-00';
  const visible = withAvg.filter((e) => e.date >= cutoff);

  const latest = all[all.length - 1];
  const avg = withAvg[withAvg.length - 1]?.avg;
  const rate = weeklyRate(all, 28);
  const target = avg ? bulkTarget(avg) : null;

  if (ui.bwValue == null) ui.bwValue = latest?.w ?? (unit === 'kg' ? 75 : 165);
  const existingToday = all.find((e) => e.date === ui.bwDate);

  let status = '';
  if (rate != null && target) {
    if (rate < target.min) status = `<span class="chip chip-warn">Below target</span>`;
    else if (rate > target.max) status = `<span class="chip chip-warn">Above target</span>`;
    else status = `<span class="chip chip-ok">On target</span>`;
  }

  const chart = lineChart({
    unit,
    empty: 'Log your weight a few mornings in a row and the trend line shows up here.',
    series: [
      {
        name: 'Weigh-ins', color: 'var(--muted2)', small: true, width: 1.2,
        points: visible.map((e) => ({ t: parseISO(e.date).getTime(), v: e.w, tip: `${formatShort(e.date)} · ${fmt(e.w)} ${unit}` })),
      },
      {
        name: '7-day average', color: 'var(--accent)', dots: false, width: 2.6,
        points: visible.map((e) => ({ t: parseISO(e.date).getTime(), v: e.avg, tip: `${formatShort(e.date)} · 7-day avg ${fmt(e.avg)} ${unit}` })),
      },
    ],
  });

  const recent = [...all].reverse().slice(0, 7).map((e) => `
    <li><span>${formatLong(e.date)}</span><b>${fmt(e.w)} ${unit}</b>
      <button type="button" class="x" data-act="bw:del" data-date="${e.date}" aria-label="Delete entry for ${e.date}">×</button></li>`).join('');

  return `
  <section class="card bw-entry">
    <div class="card-head"><h3>Log bodyweight</h3>
      <label class="date-mini"><span>${ui.bwDate === app.today ? 'Today' : formatShort(ui.bwDate)}</span>
        <input type="date" value="${ui.bwDate}" max="${app.today}" data-change="bw:date" aria-label="Weigh-in date"></label>
    </div>
    <div class="bw-stepper">
      <button type="button" class="step big" data-act="bw:step" data-d="-1" aria-label="Decrease">−</button>
      <div class="bw-val"><input inputmode="decimal" data-change="bw:field" value="${fmt(ui.bwValue)}" aria-label="Bodyweight in ${unit}"><small>${unit}</small></div>
      <button type="button" class="step big" data-act="bw:step" data-d="1" aria-label="Increase">+</button>
    </div>
    <button type="button" class="btn primary wide" data-act="bw:save">${existingToday ? 'Update' : 'Save'} weight</button>
  </section>

  <section class="card">
    <div class="tiles three">
      <div class="tile"><span>Latest</span><b>${latest ? fmt(latest.w) : '—'}</b></div>
      <div class="tile"><span>7-day avg</span><b>${avg ? fmt(round(avg, 1)) : '—'}</b></div>
      <div class="tile"><span>Per week</span><b>${rate == null ? '—' : `${rate > 0 ? '+' : ''}${fmt(rate)}`}</b></div>
    </div>
    ${target ? `<p class="muted small center">Lean-bulk target ≈ <b>+${fmt(target.min)} to +${fmt(target.max)} ${unit}/week</b> ${status}</p>`
      : '<p class="muted small center">Trend appears after a week or more of weigh-ins.</p>'}
  </section>

  <section class="card">
    <div class="card-head"><h3>Trend</h3>
      <div class="seg mini" role="tablist" aria-label="Range">
        ${RANGES.map(([k, v]) => `<button type="button" role="tab" class="${k === ui.bwRange ? 'on' : ''}" aria-selected="${k === ui.bwRange}" data-act="bw:range" data-range="${k}">${v}</button>`).join('')}
      </div>
    </div>
    ${chart}
  </section>
  ${recent ? `<section class="card"><h3>Recent weigh-ins</h3><ul class="recent bw-list">${recent}</ul></section>` : ''}`;
}

const bwStep = (unit) => (unit === 'kg' ? 0.1 : 0.2);

export const actions = {
  'bw:step'(app, el) {
    const { ui, store } = app;
    ui.bwValue = clamp(round((ui.bwValue ?? 0) + Number(el.dataset.d) * bwStep(store.unit), 1), 1, 1000);
    app.root.querySelector('.bw-val input').value = fmt(ui.bwValue);
  },
  'bw:field'(app, el) {
    const n = parseFloat(el.value.replace(',', '.'));
    if (Number.isFinite(n) && n > 0) app.ui.bwValue = round(n, 1);
    el.value = fmt(app.ui.bwValue);
  },
  'bw:date'(app, el) {
    if (el.value && el.value <= app.today) { app.ui.bwDate = el.value; app.render(); }
  },
  'bw:save'(app) {
    const { ui, store } = app;
    store.setBodyweight(ui.bwDate, ui.bwValue);
    navigator.vibrate?.(18);
    app.toast(`Saved ${fmt(ui.bwValue)} ${store.unit}`);
    app.render();
  },
  'bw:del'(app, el) {
    if (!confirm(`Delete the ${el.dataset.date} entry?`)) return;
    app.store.removeBodyweight(el.dataset.date);
    app.render();
  },
  'bw:range'(app, el) {
    app.ui.bwRange = Number(el.dataset.range);
    app.render();
  },
};
