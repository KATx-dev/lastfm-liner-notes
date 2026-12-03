export interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  weekday: number; // 0 (Sun) .. 6 (Sat)
  hour: number; // 0..23
  dateKey: string; // YYYY-MM-DD
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimezone(timezone?: string): string {
  if (!timezone || !timezone.trim()) return 'UTC';
  const trimmed = timezone.trim();
  return isValidTimezone(trimmed) ? trimmed : 'UTC';
}

function getFormatter(timezone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
}

function formatToUtcGuess(formatter: Intl.DateTimeFormat, ms: number): {
  utcEquivalentMs: number;
  parts: LocalDateParts;
} {
  const rawParts = formatter.formatToParts(new Date(ms));
  const map: Record<string, string> = {};
  for (const part of rawParts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const second = Number(map.second);
  const weekday = WEEKDAY_MAP[map.weekday] ?? 0;

  const pad = (n: number) => String(n).padStart(2, '0');
  const dateKey = `${year}-${pad(month)}-${pad(day)}`;

  return {
    utcEquivalentMs: Date.UTC(year, month - 1, day, hour, minute, second),
    parts: { year, month, day, weekday, hour, dateKey },
  };
}

/**
 * Converts a local wall-clock instant in `timezone` into a UTC Unix timestamp (seconds).
 * Runs two refinement passes so DST transitions around midnight resolve accurately.
 */
export function zonedWallClockToUtcSeconds(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timezone: string,
): number {
  const tz = normalizeTimezone(timezone);
  const formatter = getFormatter(tz);
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute, second);

  let candidate = targetUtc;
  for (let i = 0; i < 3; i += 1) {
    const { utcEquivalentMs } = formatToUtcGuess(formatter, candidate);
    const delta = targetUtc - utcEquivalentMs;
    if (delta === 0) break;
    candidate += delta;
  }

  return Math.floor(candidate / 1000);
}

/**
 * Returns `[fromUnix, toUnix)` UTC second boundaries covering `[YYYY-01-01 00:00:00, (YYYY+1)-01-01 00:00:00)`
 * in the selected IANA timezone.
 */
export function getCalendarYearUtcBounds(
  year: number,
  timezone: string,
): { fromUnix: number; toUnix: number; fromIso: string; toIso: string; timezone: string } {
  const tz = normalizeTimezone(timezone);
  const fromUnix = zonedWallClockToUtcSeconds(year, 1, 1, 0, 0, 0, tz);
  const toUnix = zonedWallClockToUtcSeconds(year + 1, 1, 1, 0, 0, 0, tz);

  return {
    fromUnix,
    toUnix,
    fromIso: new Date(fromUnix * 1000).toISOString(),
    toIso: new Date(toUnix * 1000).toISOString(),
    timezone: tz,
  };
}

export function createLocalPartProjector(timezone: string): (unixSeconds: number) => LocalDateParts {
  const formatter = getFormatter(normalizeTimezone(timezone));
  return (unixSeconds: number) => formatToUtcGuess(formatter, unixSeconds * 1000).parts;
}

/**
 * Computes longest consecutive calendar-day streak from `YYYY-MM-DD` keys.
 * Uses pure UTC calendar day index so DST / leap years never drift.
 */
export function computeLongestStreak(dateKeys: Iterable<string>): {
  days: number;
  startDate?: string;
  endDate?: string;
} {
  const uniqueSorted = Array.from(new Set(dateKeys)).sort();
  if (uniqueSorted.length === 0) {
    return { days: 0 };
  }

  const toDayIndex = (key: string): number => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };

  let bestLen = 1;
  let bestStart = uniqueSorted[0];
  let bestEnd = uniqueSorted[0];

  let curLen = 1;
  let curStart = uniqueSorted[0];
  let prevIdx = toDayIndex(uniqueSorted[0]);

  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const key = uniqueSorted[i];
    const idx = toDayIndex(key);
    if (idx === prevIdx + 1) {
      curLen += 1;
      if (curLen > bestLen) {
        bestLen = curLen;
        bestStart = curStart;
        bestEnd = key;
      }
    } else {
      curLen = 1;
      curStart = key;
    }
    prevIdx = idx;
  }

  return { days: bestLen, startDate: bestStart, endDate: bestEnd };
}
