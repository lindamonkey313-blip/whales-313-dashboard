export const CALIFORNIA_TIMEZONE = 'America/Los_Angeles';

const caDatePartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CALIFORNIA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const caTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CALIFORNIA_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const caDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CALIFORNIA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const caMonthYearFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CALIFORNIA_TIMEZONE,
  month: 'long',
  year: 'numeric',
});

function extractCaDateParts(date: Date): {
  year: string;
  month: string;
  day: string;
} {
  const parts = caDatePartsFormatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return { year, month, day };
}

/**
 * Returns today's current YYYY-MM-DD date locked to America/Los_Angeles (PST/PDT).
 */
export function getCaliforniaTodayIso(): string {
  const { year, month, day } = extractCaDateParts(new Date());
  return `${year}-${month}-${day}`;
}

/**
 * Formats a Date as California time with a PT label (e.g., "06:24:10 AM PT").
 */
export function formatCaliforniaTime(date: Date = new Date()): string {
  return `${caTimeFormatter.format(date)} PT`;
}

/**
 * Formats a YYYY-MM month key as "Month Year" in America/Los_Angeles.
 */
export function formatCaliforniaMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const anchor = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return caMonthYearFormatter.format(anchor);
}

/**
 * Converts a wall-clock timestamp from Asia/Karachi (UTC+5, no DST)
 * into America/Los_Angeles (PST/PDT automatically handled via Intl).
 */
export function convertKarachiToCalifornia(
  year: number,
  month: number,
  day: number,
  hour24: number,
  minute: number,
  second: number
): {
  dateKey: string;
  monthKey: string;
  timestampPT: string;
} {
  // Asia/Karachi is fixed UTC+5:00
  const utcInstant = new Date(
    Date.UTC(year, month - 1, day, hour24 - 5, minute, second)
  );
  const parts = extractCaDateParts(utcInstant);
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    monthKey: `${parts.year}-${parts.month}`,
    timestampPT: `${caDateTimeFormatter.format(utcInstant)} PT`,
  };
}
