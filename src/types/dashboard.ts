export type TabId = 'SALES' | 'DASHBOARD' | 'MONTHLY' | 'BIG SCREEN';

export interface SheetRow {
  timestampRaw: string;
  dateKey: string; // Exact YYYY-MM-DD parsed directly from Column A
  monthKey: string; // Exact YYYY-MM parsed directly from Column A
  agentKey: string; // trimmed, collapsed whitespace, lowercase
  agentName: string; // trimmed, collapsed whitespace, display casing
  phonePrimary: string; // Column C
  phoneSecondary: string; // Column D
  disposition: string; // Matched disposition/status column (fallback Column H)
  rawDisposition: string; // Exact raw disposition cell text from CSV
  leadValue: number; // Numeric lead weight parsed from row/disposition (always 1)
  saleValue: number; // Numeric sale value parsed from row/disposition (0, 0.5, or 1)
  isSale: boolean; // True when saleValue > 0
  rawCells?: string[]; // Raw CSV cells for debugging
}

export interface CsvDebugInfo {
  headers: string[];
  dispositionColIndex: number;
  bilalRows: SheetRow[];
  totalRows: number;
  fetchUrl: string | null;
}

export interface AgentDisplayData {
  agentKey: string;
  name: string;
  photo: string | null;
  leads: number;
  sales: number;
  csvLeads: number;
  csvSales: number;
  isManualOnly: boolean;
}

export interface AgentProfileStore {
  displayName?: string;
  photo: string | null;
  isManualOnly?: boolean;
}

export interface DailyAdjustment {
  leadsDelta: number;
  salesDelta: number;
}

// dateKey (YYYY-MM-DD) -> agentKey -> DailyAdjustment
export type DateAdjustmentsMap = Record<string, Record<string, DailyAdjustment>>;

export interface PersistedLiveState {
  sheetUrl: string;
  profiles: Record<string, AgentProfileStore>;
  adjustments: DateAdjustmentsMap;
  backgroundImage?: string | null;
  backgroundOverlayOpacity?: number;
}
