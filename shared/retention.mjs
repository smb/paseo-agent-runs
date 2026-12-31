export const KEEP_MODES = ["now", "timed", "forever"];
export const DEFAULT_KEEP_MINUTES = 15;
export const MIN_KEEP_MINUTES = 1;
export const MAX_KEEP_MINUTES = 10080;
const STEP = 5;

const isValid = (minutes) =>
  Number.isInteger(minutes) && minutes >= MIN_KEEP_MINUTES && minutes <= MAX_KEEP_MINUTES;

export function parseMinutes(text) {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const minutes = Number(trimmed);
  return isValid(minutes) ? minutes : null;
}

// Moves to the neighbouring multiple of five, so 1 goes to 5 and 12 to 15.
export function stepMinutes(minutes, direction) {
  const next = direction > 0 ? (Math.floor(minutes / STEP) + 1) * STEP : (Math.ceil(minutes / STEP) - 1) * STEP;
  return Math.min(MAX_KEEP_MINUTES, Math.max(MIN_KEEP_MINUTES, next));
}

export function keepMilliseconds({ keepMode, keepMinutes }) {
  if (keepMode === "now") return 0;
  if (keepMode === "forever") return Infinity;
  return keepMinutes * 60_000;
}

export function migrateSettings(values) {
  return isValid(values?.keepMinutes) ? { keepMinutes: values.keepMinutes } : {};
}
