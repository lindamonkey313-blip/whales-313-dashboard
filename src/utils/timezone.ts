export const MAINE_TIMEZONE = 'America/New_York';

const etDatePartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MAINE_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const etTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MAINE_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Returns today's current YYYY-MM-DD calendar date locked to Maine time (America/New_York, EST/EDT).
 */
export function getEasternTodayIso(): string {
  const parts = etDatePartsFormatter.formatToParts(new Date());
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Formats a Date in America/New_York time with an ET label (e.g., "10:46:10 AM ET").
 */
export function formatEasternTime(date: Date = new Date()): string {
  return `${etTimeFormatter.format(date)} ET`;
}

/**
 * Formats a YYYY-MM month key as "Month Year" using pure string parsing
 * (no Date/UTC conversion to avoid off-by-one shifts).
 */
export function formatMonthYearLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-');
  const monthIndex = Number(m) - 1;
  const monthName = MONTH_NAMES[monthIndex];
  if (!y || !monthName) return yearMonth;
  return `${monthName} ${y}`;
}
