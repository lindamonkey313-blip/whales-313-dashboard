import {
  AgentDisplayData,
  AgentProfileStore,
  DateAdjustmentsMap,
  SheetRow,
} from '../types/dashboard';
import { roundSales } from './csvParser';

export function buildDailyAgentSummaries(
  rows: SheetRow[],
  dateKey: string,
  profiles: Record<string, AgentProfileStore>,
  adjustments: DateAdjustmentsMap
): AgentDisplayData[] {
  const map = new Map<
    string,
    { name: string; csvLeads: number; csvSales: number }
  >();

  // Register all known agents from the entire sheet so team members with 0 today still show
  for (const row of rows) {
    if (!map.has(row.agentKey)) {
      map.set(row.agentKey, {
        name: row.agentName,
        csvLeads: 0,
        csvSales: 0,
      });
    }
    if (row.dateKey === dateKey) {
      const entry = map.get(row.agentKey)!;
      entry.csvLeads += row.leadValue;
      if (row.saleValue > 0) {
        entry.csvSales += row.saleValue;
      }
    }
  }

  // Include any manually added agents or agents with overrides
  for (const [agentKey, profile] of Object.entries(profiles)) {
    if (!map.has(agentKey) && profile.isManualOnly) {
      map.set(agentKey, {
        name: profile.displayName || agentKey.toUpperCase(),
        csvLeads: 0,
        csvSales: 0,
      });
    }
  }

  const dateAdj = adjustments[dateKey] ?? {};

  const result: AgentDisplayData[] = [];
  for (const [agentKey, entry] of map.entries()) {
    const profile = profiles[agentKey];
    const adj = dateAdj[agentKey];
    const csvLeads = roundSales(entry.csvLeads);
    const leads = roundSales(Math.max(0, csvLeads + (adj?.leadsDelta ?? 0)));
    const csvSales = roundSales(entry.csvSales);
    const sales = roundSales(Math.max(0, csvSales + (adj?.salesDelta ?? 0)));

    result.push({
      agentKey,
      name: profile?.displayName || entry.name,
      photo: profile?.photo ?? null,
      leads,
      sales,
      csvLeads,
      csvSales,
      isManualOnly: Boolean(profile?.isManualOnly),
    });
  }

  // Sort by Sales desc, then Leads desc, then Name asc
  return result.sort((a, b) => {
    if (b.sales !== a.sales) return b.sales - a.sales;
    if (b.leads !== a.leads) return b.leads - a.leads;
    return a.name.localeCompare(b.name);
  });
}

export interface MonthlyAgentSummary extends AgentDisplayData {
  activeDays: number;
}

export function buildMonthlyAgentSummaries(
  rows: SheetRow[],
  monthKey: string,
  profiles: Record<string, AgentProfileStore>,
  adjustments: DateAdjustmentsMap
): MonthlyAgentSummary[] {
  const map = new Map<
    string,
    { name: string; csvLeads: number; csvSales: number; days: Set<string> }
  >();

  for (const row of rows) {
    if (!map.has(row.agentKey)) {
      map.set(row.agentKey, {
        name: row.agentName,
        csvLeads: 0,
        csvSales: 0,
        days: new Set<string>(),
      });
    }
    if (row.monthKey === monthKey) {
      const entry = map.get(row.agentKey)!;
      entry.csvLeads += row.leadValue;
      if (row.saleValue > 0) {
        entry.csvSales += row.saleValue;
      }
      entry.days.add(row.dateKey);
    }
  }

  for (const [agentKey, profile] of Object.entries(profiles)) {
    if (!map.has(agentKey) && profile.isManualOnly) {
      map.set(agentKey, {
        name: profile.displayName || agentKey.toUpperCase(),
        csvLeads: 0,
        csvSales: 0,
        days: new Set<string>(),
      });
    }
  }

  // Sum manual adjustments across all dates in monthKey
  const monthlyAdj = new Map<string, { leadsDelta: number; salesDelta: number }>();
  for (const [dateStr, perAgent] of Object.entries(adjustments)) {
    if (!dateStr.startsWith(monthKey)) continue;
    for (const [agentKey, adj] of Object.entries(perAgent)) {
      const prev = monthlyAdj.get(agentKey) ?? { leadsDelta: 0, salesDelta: 0 };
      prev.leadsDelta += adj.leadsDelta;
      prev.salesDelta += adj.salesDelta;
      monthlyAdj.set(agentKey, prev);
    }
  }

  const result: MonthlyAgentSummary[] = [];
  for (const [agentKey, entry] of map.entries()) {
    const profile = profiles[agentKey];
    const adj = monthlyAdj.get(agentKey);
    const csvLeads = roundSales(entry.csvLeads);
    const leads = roundSales(Math.max(0, csvLeads + (adj?.leadsDelta ?? 0)));
    const csvSales = roundSales(entry.csvSales);
    const sales = roundSales(Math.max(0, csvSales + (adj?.salesDelta ?? 0)));

    result.push({
      agentKey,
      name: profile?.displayName || entry.name,
      photo: profile?.photo ?? null,
      leads,
      sales,
      csvLeads,
      csvSales,
      isManualOnly: Boolean(profile?.isManualOnly),
      activeDays: Math.max(1, entry.days.size),
    });
  }

  return result.sort((a, b) => {
    if (b.sales !== a.sales) return b.sales - a.sales;
    if (b.leads !== a.leads) return b.leads - a.leads;
    return a.name.localeCompare(b.name);
  });
}
