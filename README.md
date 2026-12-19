# Simple Workout — Offline Workout Tracker

An offline-first, installable web app for logging lifts at the gym. Built for one-handed use on a phone: big tap targets, dark theme, and everything saves the instant you tap a set.

**Zero runtime dependencies. No build step. No backend.** Plain ES modules, hand-written SVG charts, `localStorage`, and a service worker.

> **Live demo:** [**pluhm.github.io/Simple-Workout**](https://pluhm.github.io/Simple-Workout/?demo) — opens a sandbox pre-filled with ten weeks of sample training.

<p align="center">
  <img src="docs/screenshots/workout.png" width="230" alt="Workout screen with muscle map">
  <img src="docs/screenshots/log-set-pr.png" width="230" alt="Logging a set and flagging a PR">
  <img src="docs/screenshots/progress.png" width="230" alt="Per-lift progress chart">
</p>
<p align="center">
  <img src="docs/screenshots/bodyweight.png" width="230" alt="Bodyweight trend">
  <img src="docs/screenshots/plan.png" width="230" alt="Training plan">
</p>

## Features

- **Pick a day, log sets** — weight, reps and set count per exercise, with ± steppers sized for thumbs.
- **Last session beside today** — every set shows what you did last time, and **“Same as last time”** logs the whole exercise in one tap (with undo).
- **Double-progression coach** — a “Try 165 × 7” button suggests your next target: add a rep until you hit the top of the range on every set, then add weight.
- **Personal-record detection** — flags weight PRs and estimated-1RM (Epley) PRs on the exact set, per exercise and per session. The first log of a lift is a baseline, not a PR.
- **Progress charts** — per-lift line chart (est. 1RM / top weight / volume) with PR markers and tap-for-details; weekly sets per muscle vs. the plan.
- **Muscle map** — front/back anatomy diagram (inline SVG) highlighting primary and assisting muscles for the day and for each exercise.
- **Bodyweight tracking** — 7-day moving average, least-squares weekly trend, and a lean-bulk target (0.25–0.5 % of bodyweight per week).
- **Built-in 5-day program** — Push / Pull / Legs / Push / Pull, upper-body biased, one leg day.
- **Private & portable** — data stays on the device; JSON export/import; lb ⇄ kg conversion.
- **Installable & offline** — web manifest + service worker; works without signal in the gym basement.

## The program

| Day | Focus | Style |
|-----|-------|-------|
| Push A | Chest · Shoulders · Triceps | Heavy |
| Pull A | Back · Rear delts · Biceps | Heavy |
| Legs | Quads · Hamstrings · Glutes · Calves · Abs | Full |
| Push B | Shoulders · Chest · Triceps | Volume |
| Pull B | Back · Traps · Rear delts · Biceps | Volume |

Chest, back and shoulders are each trained twice a week; arms get direct work on both push and pull days. The program lives in [`js/data/routine.js`](js/data/routine.js) and is validated by tests (see below).

## Run it

```bash
git clone https://github.com/pluhm/Simple-Workout.git
cd Simple-Workout
npm start            # http://localhost:5173   (add ?demo for sample data)
npm test             # unit tests, Node's built-in runner — no installs needed
```

ES modules don't load from `file://`, so serve the folder (`npm start`, or `python3 -m http.server`).

### Put it on your phone

1. Push to GitHub and enable **Settings → Pages → Source: GitHub Actions** (the included workflow tests, then deploys).
2. Open the Pages URL in **Safari (iPhone)** or **Chrome (Android)**.
3. iPhone: Share → **Add to Home Screen**. Android: ⋮ → **Install app**.

## Architecture

```
js/
├── app.js            shell: state, tab routing, event delegation, toast, settings
├── data/routine.js   muscles, exercises, weekly split (pure data + helpers)
├── lib/              pure logic — no DOM, fully unit-tested
│   ├── stats.js        e1RM, PR detection, progression rule, weekly volume, trend maths
│   ├── store.js        validated localStorage persistence, import/export, unit conversion
│   ├── dates.js        local-calendar ISO date helpers
│   └── demo.js         deterministic seeded demo data
└── ui/               view layer: each screen = render(app) + an actions map
    ├── workout.js  progress.js  weight.js  plan.js
    ├── body.js         SVG anatomy diagram
    └── charts.js       dependency-free SVG line chart
```

**Design decisions**

- **Pure core, thin UI.** All training maths lives in `lib/` with no DOM access, so it is tested in Node and the UI is just string templates over that data.
- **Event delegation.** One `click` and one `change` listener on `document`; markup declares `data-act="screen:action"` and the shell dispatches. Cards re-render individually, so scroll position and the keyboard are preserved while logging.
- **Storage is injected** (`createStore({ storage })`), which makes persistence testable with an in-memory fake. Loaded and imported data is **validated and sanitised** — a corrupt backup can't crash the app, and a failed import leaves existing data untouched.
- **Local-date strings, not timestamps** — a 11 pm workout never lands on tomorrow because of UTC.
- **Stale-while-revalidate service worker** for instant, fully offline launches.
- **Accessible by default** — semantic buttons, ARIA labels/pressed states, ≥16 px inputs (no iOS zoom), `prefers-reduced-motion`.

## Testing

`npm test` runs 24 tests covering: Epley e1RM, set summarising, PR rules (baseline, ties, weight-vs-e1RM), chart series, double progression, weekly volume weighting, moving average, trend regression, store persistence/validation/round-trip/unit conversion, deterministic demo data, and **program invariants** (every exercise/muscle reference resolves, exactly five training days, exactly one leg day, upper body dominates volume, major muscles hit ≥ 2×/week). CI runs them on every push before deploying.

## Design

A flat, ruled “training log” look rather than a card-and-pill app template: hairline dividers, tabular monospace numerals, square tap targets, text-only tabs, lime for actions and amber reserved for PR stamps. System fonts only, so it stays instant and offline.

## Tech

JavaScript (ES2022 modules) · HTML5 · CSS custom properties · SVG · Web App Manifest · Service Worker · `localStorage` · Node `node:test` · GitHub Actions → GitHub Pages

## License

MIT
