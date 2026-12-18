import { SheetRow } from '../types/dashboard';
import { convertKarachiToCalifornia } from './timezone';

/**
 * Normalizes a Google Sheets URL so standard /edit or /view URLs
 * automatically export as CSV, while preserving already-formatted CSV URLs.
 */
export function normalizeGoogleSheetCsvUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  // Already a pub CSV or export CSV link
  if (trimmed.includes('output=csv') || trimmed.includes('format=csv')) {
    return trimmed;
  }

  // Convert standard Google Sheets /edit or /view link to /export?format=csv
  const match = trimmed.match(
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/
  );
  if (match) {
    const sheetId = match[1];
    const gidMatch = trimmed.match(/[?&#]gid=([0-9]+)/);
    const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
    return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gidParam}`;
  }

  return trimmed;
}

/**
 * RFC-4180 compliant CSV parser that properly handles:
 * - Multiline quoted fields (e.g. multi-line street addresses)
 * - Escaped quotes ("") inside quoted fields
 * - CRLF (\r\n) and LF (\n) line endings
 * - Empty rows
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  // Strip UTF-8 BOM if present
  const text = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (char === '\r') {
      if (i + 1 < text.length && text[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (char === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  // Flush final field/row if non-empty
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Skip completely empty rows
  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function parseTimePart(timePart?: string): {
  hour24: number;
  minute: number;
  second: number;
} {
  if (!timePart) {
    return { hour24: 0, minute: 0, second: 0 };
  }
  const timeMatch = timePart
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?$/i);
  if (!timeMatch) {
    return { hour24: 0, minute: 0, second: 0 };
  }
  let hour = Number(timeMatch[1]);
  const minute = Math.min(59, Math.max(0, Number(timeMatch[2])));
  const second = Math.min(59, Math.max(0, Number(timeMatch[3] ?? '0')));
  const meridiem = timeMatch[4]?.toUpperCase();

  if (meridiem === 'PM' && hour < 12) {
    hour += 12;
  } else if (meridiem === 'AM' && hour === 12) {
    hour = 0;
  }

  return {
    hour24: Math.min(23, Math.max(0, hour)),
    minute,
    second,
  };
}

/**
 * Parses Column A Timestamp in Asia/Karachi (UTC+5) and converts it
 * to America/Los_Angeles (handling PST/PDT daylight saving time automatically).
 * Expected primary format: MM/DD/YYYY HH:MM:SS (e.g., 12/4/2026 23:54:29)
 */
export function parseSheetTimestamp(raw: string): {
  dateKey: string;
  monthKey: string;
  timestampPT: string;
} | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // Match MM/DD/YYYY (with optional time part)
  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(.*))?$/);
  if (slashMatch) {
    const monthNum = Number(slashMatch[1]);
    const dayNum = Number(slashMatch[2]);
    const yearNum = Number(slashMatch[3]);
    if (
      monthNum >= 1 &&
      monthNum <= 12 &&
      dayNum >= 1 &&
      dayNum <= 31 &&
      yearNum >= 1900
    ) {
      const { hour24, minute, second } = parseTimePart(slashMatch[4]);
      return convertKarachiToCalifornia(
        yearNum,
        monthNum,
        dayNum,
        hour24,
        minute,
        second
      );
    }
  }

  // Fallback for ISO YYYY-MM-DD (with optional time part)
  const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](.*))?$/);
  if (isoMatch) {
    const yearNum = Number(isoMatch[1]);
    const monthNum = Number(isoMatch[2]);
    const dayNum = Number(isoMatch[3]);
    if (
      monthNum >= 1 &&
      monthNum <= 12 &&
      dayNum >= 1 &&
      dayNum <= 31 &&
      yearNum >= 1900
    ) {
      const { hour24, minute, second } = parseTimePart(isoMatch[4]);
      return convertKarachiToCalifornia(
        yearNum,
        monthNum,
        dayNum,
        hour24,
        minute,
        second
      );
    }
  }

  return null;
}

export function normalizeAgentName(raw: string): {
  agentKey: string;
  agentName: string;
} {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  return {
    agentKey: collapsed.toLowerCase(),
    agentName: collapsed,
  };
}

/**
 * Parses Google Sheet CSV text into typed SheetRow records:
 * - Column A (0): Timestamp (MM/DD/YYYY HH:MM:SS)
 * - Column B (1): Agent Name (skips row if blank)
 * - Column C (2): Primary Phone Number
 * - Column D (3): Secondary Phone Number
 * - Column H (7): Call Disposition (SALE vs Decline)
 */
export function parseSheetRows(csvText: string): SheetRow[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return [];

  const parsed: SheetRow[] = [];

  for (let i = 0; i < matrix.length; i++) {
    const cols = matrix[i];

    const colA = (cols[0] ?? '').trim();
    const colB = cols[1] ?? '';
    const colC = (cols[2] ?? '').trim();
    const colD = (cols[3] ?? '').trim();
    const colH = (cols[7] ?? '').trim();

    // Detect and skip header row on row 0
    if (
      i === 0 &&
      (colA.toLowerCase().includes('timestamp') ||
        colB.trim().toLowerCase() === 'agent' ||
        colB.trim().toLowerCase() === 'agent name')
    ) {
      continue;
    }

    // Ignore rows where Agent Name (Column B) is blank
    const { agentKey, agentName } = normalizeAgentName(colB);
    if (!agentKey) {
      continue;
    }

    // Parse Column A Timestamp
    const ts = parseSheetTimestamp(colA);
    if (!ts) {
      continue;
    }

    const isSale = colH.toLowerCase() === 'sale';

    parsed.push({
      timestampRaw: colA,
      timestampPT: ts.timestampPT,
      dateKey: ts.dateKey,
      monthKey: ts.monthKey,
      agentKey,
      agentName,
      phonePrimary: colC,
      phoneSecondary: colD,
      disposition: colH || 'Decline',
      isSale,
    });
  }

  return parsed;
}
