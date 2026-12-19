// Plan screen: the weekly schedule, why the split looks the way it does, and the
// program's planned volume per muscle (derived from the same data the app runs on).

import { DAYS, EXERCISES, MUSCLES, SCHEDULE, dayMuscleLevels, plannedWeeklySets, weeklyFrequency } from '../data/routine.js';
import { WEEKDAYS } from '../lib/dates.js';
import { bodyMini } from './body.js';
import { esc, fmt, repsLabel } from './util.js';

export function render(app) {
  const planned = plannedWeeklySets();
  const freq = weeklyFrequency();
  const maxSets = Math.max(...Object.values(planned));
  const rows = Object.keys(planned).sort((a, b) => planned[b] - planned[a]).map((m) => `
    <div class="bar-row">
      <span class="bar-label">${MUSCLES[m].label}</span>
      <div class="bar"><i style="width:${Math.round((planned[m] / maxSets) * 100)}%"></i></div>
      <span class="bar-val">${fmt(planned[m])}<small> · ${freq[m]}×</small></span>
    </div>`).join('');

  const week = WEEKDAYS.map((d, i) => {
    const day = DAYS.find((x) => x.id === SCHEDULE[i]);
    return day
      ? `<button type="button" class="wk-day" data-act="pl:open" data-day="${day.id}"><small>${d}</small><b>${day.name}</b></button>`
      : `<div class="wk-day rest"><small>${d}</small><b>Rest</b></div>`;
  }).join('');

  const days = DAYS.map((d) => `
    <details class="card plan-day" ${app.ui.planOpen === d.id ? 'open' : ''}>
      <summary>
        ${bodyMini(dayMuscleLevels(d))}
        <div><h3>${d.name} <span class="tag">${d.style}</span></h3><p>${d.focus}</p></div>
      </summary>
      <ol class="plan-list">
        ${d.exercises.map((e) => `<li><span>${esc(EXERCISES[e.id].name)}</span><b>${e.sets} × ${repsLabel(e.reps)}</b></li>`).join('')}
      </ol>
      <p class="muted small">${esc(d.note)}</p>
      <button type="button" class="btn ghost wide" data-act="pl:go" data-day="${d.id}">Log ${d.name}</button>
    </details>`).join('');

  return `
  <section class="card">
    <h3>Your week</h3>
    <div class="week-strip">${week}</div>
    <p class="muted small">Push · Pull · Legs · Push · Pull. Chest, back and shoulders get a heavy day and a volume day; legs get one full session. Missed a day? Just pick any day on the Workout tab — nothing is tied to the calendar.</p>
  </section>

  ${days}

  <section class="card">
    <h3>Planned weekly volume</h3>
    <p class="muted small">Working sets per muscle · training frequency. Assisting muscles count half.</p>
    ${rows}
  </section>

  <section class="card how">
    <h3>How to progress (bulking)</h3>
    <ul>
      <li><b>Double progression.</b> Stay at one weight until every set hits the top of the rep range, then add weight (smallest jump) and start again at the bottom. The “Try …” button on each lift does the maths.</li>
      <li><b>Effort.</b> Finish compounds with 1–2 reps in reserve; push isolation sets closer to failure.</li>
      <li><b>Surplus.</b> Aim for roughly +0.25–0.5 % of bodyweight per week — the Weight tab tracks this against your 7-day average.</li>
      <li><b>Stalled 3 sessions?</b> Take a lighter week, check sleep and food, then resume.</li>
    </ul>
  </section>`;
}

export const actions = {
  'pl:go'(app, el) {
    app.ui.dayId = el.dataset.day;
    app.ui.tab = 'workout';
    app.render();
    window.scrollTo(0, 0);
  },
  'pl:open'(app, el) {
    app.ui.planOpen = el.dataset.day;
    app.render();
    app.root.querySelector('details[open]')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  },
};
