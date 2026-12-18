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

const HALF_WEIGHT_TOKEN_RE =
  /^(?:0?\.5|half)(?:\s*(?:lead|sale)s?)?$/;

/**
 * Parses a row's Lead weight:
 * - Checks any explicit lead-weight header column first
 * - Checks Column H (Call Disposition) for 0.5 / .5 / 0.5 sale / 0.5 lead / half
 * - Checks other non-timestamp/agent/phone columns for an exact standalone half/0.5 token
 * - Otherwise counts the valid row as 1 Lead
 */
export function parseLeadValue(
  colH: string,
  cols: string[],
  leadWeightColIndices: number[]
): number {
  for (const idx of leadWeightColIndices) {
    const raw = (cols[idx] ?? '').trim();
    if (!raw) continue;
    const cleaned = raw.toLowerCase().replace(/\s+/g, ' ');
    if (/(\d*\.\d+|\d+)|half/.test(cleaned)) {
      return parseDecimalValue(raw);
    }
  }

  const normalizedH = colH.trim().toLowerCase().replace(/\s+/g, ' ');
  if (
    normalizedH &&
    (HALF_WEIGHT_TOKEN_RE.test(normalizedH) ||
      (normalizedH.includes('lead') && /(\d*\.\d+|\d+)|half/.test(normalizedH)))
  ) {
    return parseDecimalValue(normalizedH);
  }

  // Scan remaining columns (skipping A=Timestamp, B=Agent, C/D=Phones, H=Disposition)
  // for a standalone 0.5 / .5 / 0.5 lead / 0.5 sale / half marker
  for (let c = 4; c < cols.length; c++) {
    if (c === 7) continue;
    const cell = (cols[c] ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (cell && HALF_WEIGHT_TOKEN_RE.test(cell)) {
      return parseDecimalValue(cell);
    }
  }

  return 1;
}

/**
 * Parses Column H (Call Disposition) case-insensitively using parseDecimalValue:
 * - "0.5 sale", ".5", "0.5", "half sale", "half" -> 0.5
 * - "sale" -> 1
 * - "<number> sale(s)" (e.g., "1 sale", "1.5 sale", "2 sales") -> that number
 * - "0.5 lead" / "Decline" / "No Sale" / blank -> 0
 */
export function parseSaleValue(rawDisposition: string): number {
  const normalized = String(rawDisposition ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!normalized) return 0;

  if (/\b(?:no|not)\s+sale\b/.test(normalized)) {
    return 0;
  }

  if (normalized.includes('lead') && !normalized.includes('sale')) {
    return 0;
  }

  if (
    normalized.includes('sale') ||
    HALF_WEIGHT_TOKEN_RE.test(normalized) ||
    /^(\d*\.\d+|\d+)$/.test(normalized)
  ) {
    const val = parseDecimalValue(normalized);
    return val > 0 ? val : 0;
  }

  return 0;
}

/**
 * Parses Google Sheet CSV text into typed SheetRow records:
 * - Column A (0): Timestamp (MM/DD/YYYY HH:MM:SS)
 * - Column B (1): Agent Name (skips row if blank)
 * - Column C (2): Primary Phone Number
 * - Column D (3): Secondary Phone Number
 * - Column H (7): Call Disposition (SALE, 0.5 SALE, half sale, 0.5 lead, N sale, Decline)
 */
export function parseSheetRows(csvText: string): SheetRow[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return [];

  const parsed: SheetRow[] = [];
  const leadWeightColIndices: number[] = [];

  // Detect optional header row & any explicit lead-weight/credit columns
  const firstRow = matrix[0];
  const firstColA = (firstRow[0] ?? '').trim().toLowerCase();
  const firstColB = (firstRow[1] ?? '').trim().toLowerCase();
  const hasHeader =
    firstColA.includes('timestamp') ||
    firstColB === 'agent' ||
    firstColB === 'agent name';

  if (hasHeader) {
    for (let c = 4; c < firstRow.length; c++) {
      if (c === 7) continue;
      const header = (firstRow[c] ?? '').trim().toLowerCase();
      if (
        header.includes('lead weight') ||
        header.includes('lead count') ||
        header.includes('lead credit') ||
        header === 'lead' ||
        header === 'leads' ||
        header === 'weight'
      ) {
        leadWeightColIndices.push(c);
      }
    }
  }

  const startIndex = hasHeader ? 1 : 0;

  for (let i = startIndex; i < matrix.length; i++) {
    const cols = matrix[i];

    const colA = (cols[0] ?? '').trim();
    const colB = cols[1] ?? '';
    const colC = (cols[2] ?? '').trim();
    const colD = (cols[3] ?? '').trim();
    const colH = (cols[7] ?? '').trim();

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

    const leadValue = parseLeadValue(colH, cols, leadWeightColIndices);
    const saleValue = parseSaleValue(colH);
    const isSale = saleValue > 0;

    parsed.push({
      timestampRaw: colA,
      dateKey: ts.dateKey,
      monthKey: ts.monthKey,
      agentKey,
      agentName,
      phonePrimary: colC,
      phoneSecondary: colD,
      disposition: colH || 'Decline',
      leadValue,
      saleValue,
      isSale,
    });
  }

  return parsed;
}
