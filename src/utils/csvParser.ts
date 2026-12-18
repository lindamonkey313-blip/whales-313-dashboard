import { SheetRow } from '../types/dashboard';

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

/**
 * Parses the exact calendar date (YYYY-MM-DD) and month (YYYY-MM) directly
 * from the Column A text string (e.g., "12/18/2026 23:54:29" -> "2026-12-18").
 * Never passes date strings into new Date() so zero off-by-one shifts occur.
 */
export function parseSheetTimestamp(raw: string): {
  dateKey: string;
  monthKey: string;
} | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // Match MM/DD/YYYY (with optional time part)
  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+.*)?$/);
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
      const yyyy = String(yearNum).padStart(4, '0');
      const mm = String(monthNum).padStart(2, '0');
      const dd = String(dayNum).padStart(2, '0');
      return {
        dateKey: `${yyyy}-${mm}-${dd}`,
        monthKey: `${yyyy}-${mm}`,
      };
    }
  }

  // Fallback for ISO YYYY-MM-DD (with optional time part)
  const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const yyyy = isoMatch[1];
    const monthNum = Number(isoMatch[2]);
    const dayNum = Number(isoMatch[3]);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      const mm = String(monthNum).padStart(2, '0');
      const dd = String(dayNum).padStart(2, '0');
      return {
        dateKey: `${yyyy}-${mm}-${dd}`,
        monthKey: `${yyyy}-${mm}`,
      };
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

export function roundSales(value: number): number {
  const rounded = Number(value.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function formatDecimalCount(value: number): string {
  return Number(value.toFixed(2)) === 0
    ? '0'
    : Number(value.toFixed(2)).toString();
}

export const formatSalesCount = formatDecimalCount;

/**
 * Shared helper to parse a decimal value from text:
 * - Cleans whitespace: trim().toLowerCase().replace(/\s+/g, ' ')
 * - Checks for leading-dot or decimal numbers using /(\d*\.\d+|\d+)/ first
 * - Checks for "half" (returns 0.5)
 * - Otherwise falls back to 1 for a valid entry
 */
export function parseDecimalValue(raw: unknown): number {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const match = cleaned.match(/(\d*\.\d+|\d+)/);
  if (match) {
    const val = parseFloat(match[1]);
    if (Number.isFinite(val)) {
      return roundSales(val);
    }
  }
  if (cleaned.includes('half')) {
    return 0.5;
  }
  return 1;
}

const NEGATIVE_SALE_RE = /\b(?:no|not)\s+sale\b|\bdecline(?:d)?\b/i;

export interface ParsedSheetResult {
  rows: SheetRow[];
  headers: string[];
  dispositionColIndex: number;
  timestampColIndex: number;
  agentColIndex: number;
  phoneColIndices: number[];
}

function isHeaderLikeRow(row: string[]): boolean {
  const colA = (row[0] ?? '').trim().toLowerCase();
  const colB = (row[1] ?? '').trim().toLowerCase();
  return (
    colA.includes('timestamp') ||
    colA === 'date' ||
    colB === 'agent' ||
    colB === 'agent name'
  );
}

function findColumnIndexByHeaders(headers: string[]): {
  dispositionColIndex: number;
  timestampColIndex: number;
  agentColIndex: number;
  phoneColIndices: number[];
} {
  let dispositionColIndex = -1;
  let timestampColIndex = -1;
  let agentColIndex = -1;
  const phoneColIndices: number[] = [];

  // Pass 1: exact matches for disposition / call disposition
  headers.forEach((raw, idx) => {
    const h = raw.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!h) return;

    if (timestampColIndex === -1 && (h === 'timestamp' || h.includes('timestamp') || h === 'date')) {
      timestampColIndex = idx;
    }
    if (agentColIndex === -1 && (h === 'agent name' || h === 'agent' || h.includes('agent'))) {
      agentColIndex = idx;
    }
    if (h.includes('phone') || h.includes('tel') || h.includes('mobile') || h.includes('number')) {
      phoneColIndices.push(idx);
    }
    if (h === 'call disposition' || h === 'disposition') {
      dispositionColIndex = idx;
    }
  });

  // Pass 2: looser match for disposition or status if not found yet
  if (dispositionColIndex === -1) {
    headers.forEach((raw, idx) => {
      if (dispositionColIndex !== -1) return;
      const h = raw.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!h) return;
      if (h.includes('disposition') || h.includes('status')) {
        dispositionColIndex = idx;
      }
    });
  }

  return {
    dispositionColIndex: dispositionColIndex >= 0 ? dispositionColIndex : 7,
    timestampColIndex: timestampColIndex >= 0 ? timestampColIndex : 0,
    agentColIndex: agentColIndex >= 0 ? agentColIndex : 1,
    phoneColIndices: phoneColIndices.length > 0 ? phoneColIndices : [2],
  };
}

/**
 * Exact per-row scoring rule:
 * - leadValue = 1 ALWAYS (every valid row is 1 full Lead, never 0.5).
 * - saleValue from Column H (Call Disposition), trimmed, whitespace-collapsed, lowercased:
 *   - If disposition matches "0.5 sale", "0.5", ".5 sale", ".5", or contains "half"
 *     (and not "no sale" / "decline") -> 0.5
 *   - Else if disposition includes "sale" (and not "no sale" / "decline") -> 1
 *   - Else -> 0
 */
export function computeRowValues(
  dispositionRaw: string
): { leadValue: number; saleValue: number } {
  const dispClean = String(dispositionRaw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

  if (!dispClean || NEGATIVE_SALE_RE.test(dispClean)) {
    return { leadValue: 1, saleValue: 0 };
  }

  if (
    dispClean.includes('0.5') ||
    dispClean.includes('.5') ||
    dispClean.includes('half')
  ) {
    return { leadValue: 1, saleValue: 0.5 };
  }

  if (dispClean.includes('sale')) {
    return { leadValue: 1, saleValue: 1 };
  }

  return { leadValue: 1, saleValue: 0 };
}

export function parseLeadValue(_colH?: string): number {
  return 1;
}

export function parseSaleValue(rawDisposition: string): number {
  return computeRowValues(rawDisposition).saleValue;
}

/**
 * Parses Google Sheet CSV text dynamically using header detection:
 * - Reads header row case-insensitively to locate disposition/status/call disposition (falls back to index 7 / Column H).
 * - Skips duplicate header rows (e.g. if row 1 and row 2 are both headers).
 * - Scores every valid row as leadValue = 1 and saleValue = 0.5 / 1 / 0 strictly from Column H disposition.
 */
export function parseSheetCsv(csvText: string): ParsedSheetResult {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) {
    return {
      rows: [],
      headers: [],
      dispositionColIndex: 7,
      timestampColIndex: 0,
      agentColIndex: 1,
      phoneColIndices: [2],
    };
  }

  let headers: string[] = [];
  let startIndex = 0;

  if (isHeaderLikeRow(matrix[0])) {
    headers = matrix[0].map((cell) => cell.trim());
    startIndex = 1;
    // Skip any immediately repeated header row
    while (startIndex < matrix.length && isHeaderLikeRow(matrix[startIndex])) {
      startIndex++;
    }
  }

  const {
    dispositionColIndex,
    timestampColIndex,
    agentColIndex,
    phoneColIndices,
  } = findColumnIndexByHeaders(headers);

  const parsed: SheetRow[] = [];

  for (let i = startIndex; i < matrix.length; i++) {
    const cols = matrix[i];

    // Skip stray header rows appearing mid-sheet
    if (isHeaderLikeRow(cols)) {
      continue;
    }

    const colTimestamp = (cols[timestampColIndex] ?? '').trim();
    const colAgent = cols[agentColIndex] ?? '';
    const colPhonePrimary = (cols[phoneColIndices[0] ?? 2] ?? '').trim();
    const colPhoneSecondary =
      phoneColIndices.length > 1
        ? (cols[phoneColIndices[1]] ?? '').trim()
        : (cols[3] ?? '').trim();
    const colDisposition = (cols[dispositionColIndex] ?? '').trim();

    // Ignore rows where Agent Name is blank
    const { agentKey, agentName } = normalizeAgentName(colAgent);
    if (!agentKey) {
      continue;
    }

    // Parse Timestamp
    const ts = parseSheetTimestamp(colTimestamp);
    if (!ts) {
      continue;
    }

    const { leadValue, saleValue } = computeRowValues(colDisposition);

    parsed.push({
      timestampRaw: colTimestamp,
      dateKey: ts.dateKey,
      monthKey: ts.monthKey,
      agentKey,
      agentName,
      phonePrimary: colPhonePrimary,
      phoneSecondary: colPhoneSecondary,
      disposition: colDisposition || 'Decline',
      leadValue,
      saleValue,
      isSale: saleValue > 0,
      rawCells: cols.map((cell) => cell.trim()),
    });
  }

  return {
    rows: parsed,
    headers,
    dispositionColIndex,
    timestampColIndex,
    agentColIndex,
    phoneColIndices,
  };
}

export function parseSheetRows(csvText: string): SheetRow[] {
  return parseSheetCsv(csvText).rows;
}
