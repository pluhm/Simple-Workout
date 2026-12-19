// Date helpers. Everything is a local-calendar ISO string ("YYYY-MM-DD") so that
// logging at 11pm never lands on the wrong day because of UTC conversion.

const pad = (n) => String(n).padStart(2, '0');

export const toISO = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseISO = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (iso, n) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

/** Whole days from a to b (Math.round absorbs 23h/25h daylight-saving days). */
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86_400_000);

/** 0 = Monday … 6 = Sunday. */
export const weekdayIndex = (iso) => (parseISO(iso).getDay() + 6) % 7;

/** ISO date of the Monday that starts the week containing `iso`. */
export const weekStart = (iso) => addDays(iso, -weekdayIndex(iso));

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const formatShort = (iso) =>
  parseISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export const formatLong = (iso) =>
  parseISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
