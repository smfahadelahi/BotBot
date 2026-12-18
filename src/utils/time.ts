/** Small id + time helpers (no external deps, deterministic in tests). */

let counter = 0;

export function uid(prefix = 'id'): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

export function now(): number {
  return Date.now();
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "8:41 AM" for today, "Yesterday", weekday name for this week, else "Dec 3". */
export function listTimestamp(ts: number, ref = Date.now()): string {
  const d = new Date(ts);
  const r = new Date(ref);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(r) - startOfDay(d)) / DAY);

  if (dayDiff <= 0) {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (dayDiff === 1) return 'Yesterday';
  if (dayDiff < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Chat date separator: "Today 3:00 AM", "Yesterday 6:12 PM", "Mar 3 9:01 AM". */
export function chatTimestamp(ts: number, ref = Date.now()): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = new Date(ref);
  const sameDay =
    d.getFullYear() === day.getFullYear() && d.getMonth() === day.getMonth() && d.getDate() === day.getDate();
  if (sameDay) return `Today ${time}`;
  const yesterday = new Date(ref - DAY);
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return `Yesterday ${time}`;
  }
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${time}`;
}

/** Library buckets used by the reference app. */
export function bucketFor(ts: number, ref = Date.now()): 'today' | 'week' | 'older' {
  const age = ref - ts;
  if (age < DAY) return 'today';
  if (age < 7 * DAY) return 'week';
  return 'older';
}

export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  if (m === 0) return `${s} sec`;
  return `${m} min ${s.toString().padStart(2, '0')} sec`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function relativeFromNow(ts: number, ref = Date.now()): string {
  const diff = ts - ref;
  const abs = Math.abs(diff);
  if (abs < MIN) return diff >= 0 ? 'in a moment' : 'just now';
  if (abs < HOUR) {
    const m = Math.round(abs / MIN);
    return diff >= 0 ? `in ${m} min` : `${m} min ago`;
  }
  if (abs < DAY) {
    const h = Math.round(abs / HOUR);
    return diff >= 0 ? `in ${h} h` : `${h} h ago`;
  }
  const d = Math.round(abs / DAY);
  return diff >= 0 ? `in ${d} d` : `${d} d ago`;
}

/** Next weekday occurrence at hour:minute (used for routine next-run text). */
export function nextWeekdayRun(hour = 8, minute = 0, ref = Date.now()): number {
  const d = new Date(ref);
  d.setHours(hour, minute, 0, 0);
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 0 || d.getDay() === 6);
  return d.getTime();
}

export function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
