// Anatomy diagram: front + back silhouettes drawn as inline SVG.
//
// Every muscle group is one <g data-m="…"> element. Colouring is driven by a
// `levels` map ({ chest: 2, triceps: 1 }) → CSS classes, so the same two figures
// serve the hero diagram, the per-exercise thumbnails and the plan screen.

import { MUSCLES } from '../data/routine.js';

const mirror = (inner) => `${inner}<g transform="translate(200 0) scale(-1 1)">${inner}</g>`;
const line = (x1, y1, x2, y2, w) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}" stroke-linecap="round"/>`;

// The grey body underneath the muscles.
const SILHOUETTE = `<g class="sil">
  <circle cx="100" cy="28" r="18"/>
  <rect x="91" y="42" width="18" height="22" rx="7"/>
  <path d="M62 72Q100 58 138 72Q142 100 140 130Q138 170 132 200Q100 212 68 200Q62 170 60 130Q58 100 62 72Z"/>
  ${mirror(`${line(48, 90, 40, 140, 26)}${line(39, 146, 33, 200, 19)}<circle cx="31" cy="211" r="9"/>
  ${line(84, 216, 80, 302, 38)}${line(79, 316, 78, 398, 25)}<ellipse cx="75" cy="414" rx="13" ry="7"/>`)}
</g>`;

const FRONT = {
  shoulders: mirror('<ellipse cx="52" cy="85" rx="14" ry="14"/>'),
  traps: mirror('<path d="M93 59L99 61L99 73L70 76Q80 66 93 59Z"/>'),
  chest: mirror('<path d="M69 84Q86 77 99 87L99 113Q81 121 69 104Q65 94 69 84Z"/>'),
  biceps: mirror(line(45, 97, 41, 136, 15)),
  forearms: mirror(line(39, 150, 34, 196, 13)),
  abs: mirror(`<rect x="89" y="126" width="10" height="17" rx="3.5"/><rect x="89" y="146" width="10" height="17" rx="3.5"/>
    <rect x="89" y="166" width="10" height="17" rx="3.5"/><path d="M76 122Q70 158 77 190L85 188L85 128Z"/>`),
  quads: mirror(line(86, 224, 82, 298, 28)),
  calves: mirror(line(80, 320, 79, 392, 16)),
};

const BACK = {
  traps: '<path d="M100 54L117 63L135 77L100 99L65 77L83 63Z"/>',
  'rear-delts': mirror('<ellipse cx="52" cy="85" rx="14" ry="14"/>'),
  lats: mirror('<path d="M67 102Q64 152 84 184L98 186L97 138Q80 128 72 102Z"/>'),
  'upper-back': mirror('<ellipse cx="84" cy="113" rx="14" ry="12"/>'),
  'lower-back': '<rect x="87" y="174" width="26" height="28" rx="8"/>',
  triceps: mirror(line(45, 97, 41, 136, 15)),
  forearms: mirror(line(39, 150, 34, 196, 13)),
  glutes: mirror('<ellipse cx="85" cy="224" rx="17" ry="16"/>'),
  hamstrings: mirror(line(86, 248, 83, 300, 27)),
  calves: mirror(line(80, 320, 79, 392, 19)),
};

function figure(view, levels) {
  const shapes = view === 'front' ? FRONT : BACK;
  const body = Object.entries(shapes)
    .map(([id, svg]) => `<g class="m lv${levels[id] ?? 0}" data-m="${id}">${svg}</g>`)
    .join('');
  const label = view === 'front' ? 'Front' : 'Back';
  return `<svg class="fig" viewBox="0 0 200 430" role="img" aria-label="${label} view">${SILHOUETTE}${body}</svg>`;
}

const describe = (levels) => {
  const names = (lv) => Object.keys(levels).filter((m) => levels[m] === lv).map((m) => MUSCLES[m].label);
  const p = names(2);
  const s = names(1);
  return `Muscles worked: ${p.join(', ') || 'none'}${s.length ? `. Assisting: ${s.join(', ')}` : ''}`;
};

/** Front and back side by side, with captions. */
export function bodyPair(levels, { height = 210 } = {}) {
  return `<div class="body-pair" role="group" aria-label="${describe(levels)}" style="--fig-h:${height}px">
    <div class="fig-col">${figure('front', levels)}<span>Front</span></div>
    <div class="fig-col">${figure('back', levels)}<span>Back</span></div>
  </div>`;
}

/** Tiny front+back thumbnail used in exercise cards. */
export function bodyMini(levels) {
  return `<div class="body-mini" role="img" aria-label="${describe(levels)}">${figure('front', levels)}${figure('back', levels)}</div>`;
}

/** Pills listing primary / assisting muscles (the diagram's legend). */
export function muscleChips(levels) {
  const by = (lv) => Object.keys(levels).filter((m) => levels[m] === lv).map((m) => MUSCLES[m].label);
  const chip = (t, cls) => `<span class="m-tag ${cls}">${t}</span>`;
  const p = by(2).map((t) => chip(t, 'p')).join('');
  const s = by(1).map((t) => chip(t, 's')).join('');
  return `<div class="legend">
    ${p ? `<div class="legend-row"><b>Primary</b>${p}</div>` : ''}
    ${s ? `<div class="legend-row"><b>Assisting</b>${s}</div>` : ''}
  </div>`;
}
