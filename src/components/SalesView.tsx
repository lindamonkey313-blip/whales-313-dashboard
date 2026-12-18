import { useMemo, useState } from 'react';
import { ArrowDownUp, Plus, Search } from 'lucide-react';
import { AgentDisplayData, SheetRow } from '../types/dashboard';
import { formatDecimalCount, roundSales } from '../utils/csvParser';
import { AgentAvatar } from './AgentAvatar';

interface SalesRow {
  agent: AgentDisplayData;
  leads: number;
  sales: number;
  closeRate: number;
}

interface SalesViewProps {
  agents: AgentDisplayData[];
  dayRows: SheetRow[];
  selectedDate: string;
  isAdmin: boolean;
  onQuickIncrement: (agentKey: string, field: 'leads' | 'sales', delta: number) => void;
  onOpenAdminForAgent: (agent: AgentDisplayData) => void;
}

type SortKey = 'sales' | 'leads' | 'closeRate';

export function SalesView({
  agents,
  dayRows,
  selectedDate,
  isAdmin,
  onQuickIncrement,
  onOpenAdminForAgent,
}: SalesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('sales');

  const rows: SalesRow[] = useMemo(() => {
    const mapped = agents.map((agent) => {
      const closeRate = agent.leads > 0 ? (agent.sales / agent.leads) * 100 : 0;
      return {
        agent,
        leads: agent.leads,
        sales: agent.sales,
        closeRate,
      };
    });

    const filtered = mapped.filter((row) =>
      row.agent.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );

    return filtered.sort((a, b) => b[sortBy] - a[sortBy]);
  }, [agents, searchQuery, sortBy]);

  const filteredCallLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? dayRows.filter(
          (r) =>
            r.agentName.toLowerCase().includes(q) ||
            r.phonePrimary.toLowerCase().includes(q) ||
            r.phoneSecondary.toLowerCase().includes(q) ||
            r.disposition.toLowerCase().includes(q)
        )
      : dayRows;
    return [...list].reverse();
  }, [dayRows, searchQuery]);

  const totals = useMemo(() => {
    const leads = roundSales(rows.reduce((acc, r) => acc + r.leads, 0));
    const sales = roundSales(rows.reduce((acc, r) => acc + r.sales, 0));
    const rate = leads > 0 ? (sales / leads) * 100 : 0;
    return { leads, sales, rate };
  }, [rows]);

  const maxSales = useMemo(() => Math.max(1, ...rows.map((r) => r.sales)), [rows]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Sales Leaderboard
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
            <span className="font-mono tabular-nums">{selectedDate}</span>
            <span aria-hidden="true">·</span>
            <span>
              Total Leads{' '}
              <strong className="font-mono tabular-nums text-white">
                {formatDecimalCount(totals.leads)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total Sales{' '}
              <strong className="font-mono tabular-nums text-emerald-400">
                {formatDecimalCount(totals.sales)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Team Close Rate{' '}
              <strong className="font-mono tabular-nums text-cyan-300">
                {totals.rate.toFixed(1)}%
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter agents or phones..."
              aria-label="Filter agents or phones"
              className="min-h-[40px] w-56 rounded-lg border border-slate-700/80 bg-[#131b2e] pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#131b2e] p-1">
            {(
              [
                { key: 'sales', label: 'Top Sales' },
                { key: 'leads', label: 'Top Leads' },
                { key: 'closeRate', label: 'Close %' },
              ] as { key: SortKey; label: string }[]
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setSortBy(option.key)}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  sortBy === option.key
                    ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ArrowDownUp className="h-3 w-3" />
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Agent Leaderboard */}
      <div className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-[#131b2e]/75 backdrop-blur-md">
        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-400">
            No agent records found for {selectedDate}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  <th className="py-3.5 pl-6 pr-3">Rank</th>
                  <th className="py-3.5 px-3">Agent</th>
                  <th className="py-3.5 px-3 text-right">Leads</th>
                  <th className="py-3.5 px-3 text-right">Sales</th>
                  <th className="py-3.5 px-3 text-right">Close Rate</th>
                  <th className="py-3.5 px-3 w-48 hidden md:table-cell">Sales Volume</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">
                    {isAdmin ? 'Quick Log' : 'Details'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rows.map((row, idx) => {
                  const pctWidth = Math.round((row.sales / maxSales) * 100);
                  return (
                    <tr
                      key={row.agent.agentKey}
                      className="transition-colors hover:bg-slate-800/35"
                    >
                      <td className="py-3.5 pl-6 pr-3 font-mono text-sm font-bold tabular-nums text-cyan-400">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-3">
                          <AgentAvatar
                            name={row.agent.name}
                            photo={row.agent.photo}
                            size="sm"
                          />
                          <span className="font-display text-sm font-bold uppercase tracking-wide text-white whitespace-nowrap">
                            {row.agent.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-base font-bold tabular-nums text-white">
                        {formatDecimalCount(row.leads)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-base font-bold tabular-nums text-emerald-400">
                        {formatDecimalCount(row.sales)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm font-semibold tabular-nums text-cyan-300">
                        {row.closeRate.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-3 hidden md:table-cell">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
                            style={{ width: `${pctWidth}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right">
                        {isAdmin ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onQuickIncrement(row.agent.agentKey, 'leads', 1)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-700 bg-[#0b0f19] px-2.5 py-1 text-xs font-semibold text-white hover:border-cyan-400/60 hover:text-cyan-200 transition-colors whitespace-nowrap"
                            >
                              <Plus className="h-3 w-3" />
                              Lead
                            </button>
                            <button
                              type="button"
                              onClick={() => onQuickIncrement(row.agent.agentKey, 'sales', 1)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                            >
                              <Plus className="h-3 w-3" />
                              Sale
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenAdminForAgent(row.agent)}
                            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap"
                          >
                            Edit via Admin
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Sheet Call Log for Selected Date */}
      <div className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-[#131b2e]/75 backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white">
            Call Submissions ({filteredCallLogs.length})
          </h2>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {selectedDate}
          </span>
        </div>
        {filteredCallLogs.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-400">
            No call submissions logged in the sheet for {selectedDate}.
          </div>
        ) : (
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#131b2e]/90 backdrop-blur-md">
                <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  <th className="py-3 pl-6 pr-3">Timestamp</th>
                  <th className="py-3 px-3">Agent</th>
                  <th className="py-3 px-3">Phone 1</th>
                  <th className="py-3 px-3">Phone 2</th>
                  <th className="py-3 pl-3 pr-6 text-right">Disposition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredCallLogs.map((entry, index) => (
                  <tr
                    key={`${entry.timestampRaw}-${entry.agentKey}-${index}`}
                    className="hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3 pl-6 pr-3 font-mono text-xs tabular-nums text-slate-300 whitespace-nowrap">
                      {entry.timestampRaw}
                    </td>
                    <td className="py-3 px-3 font-display text-xs font-bold uppercase tracking-wide text-white whitespace-nowrap">
                      {entry.agentName}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-300 whitespace-nowrap">
                      {entry.phonePrimary || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
                      {entry.phoneSecondary || '—'}
                    </td>
                    <td
                      className={`py-3 pl-3 pr-6 text-right font-mono text-xs font-bold uppercase whitespace-nowrap ${
                        entry.saleValue >= 1
                          ? 'text-emerald-400'
                          : entry.saleValue > 0
                          ? 'text-cyan-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {entry.disposition}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
