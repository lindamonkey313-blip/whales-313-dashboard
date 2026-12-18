import { useMemo } from 'react';
import { formatDecimalCount, roundSales } from '../utils/csvParser';
import { MonthlyAgentSummary } from '../utils/sheetAggregation';
import { formatMonthYearLabel } from '../utils/timezone';
import { AgentAvatar } from './AgentAvatar';

interface MonthlyViewProps {
  monthlyAgents: MonthlyAgentSummary[];
  selectedDate: string;
}

export function MonthlyView({ monthlyAgents, selectedDate }: MonthlyViewProps) {
  const yearMonth = selectedDate.slice(0, 7);

  const monthLabel = useMemo(
    () => formatMonthYearLabel(yearMonth),
    [yearMonth]
  );

  const totals = useMemo(() => {
    const leads = roundSales(monthlyAgents.reduce((s, r) => s + r.leads, 0));
    const sales = roundSales(monthlyAgents.reduce((s, r) => s + r.sales, 0));
    const closeRate = leads > 0 ? (sales / leads) * 100 : 0;
    const topCloser = monthlyAgents[0] ?? null;
    return { leads, sales, closeRate, topCloser };
  }, [monthlyAgents]);

  const maxLeads = Math.max(1, ...monthlyAgents.map((r) => r.leads));

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Monthly Performance — {monthLabel}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
            <span>
              Monthly Leads{' '}
              <strong className="font-mono tabular-nums text-white">
                {formatDecimalCount(totals.leads)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Monthly Sales{' '}
              <strong className="font-mono tabular-nums text-emerald-400">
                {formatDecimalCount(totals.sales)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Avg Close Rate{' '}
              <strong className="font-mono tabular-nums text-cyan-300">
                {totals.closeRate.toFixed(1)}%
              </strong>
            </span>
            {totals.topCloser && totals.topCloser.sales > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Top Closer{' '}
                  <strong className="text-white uppercase">
                    {totals.topCloser.name}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {monthlyAgents.length === 0 ? (
        <div className="rounded-2xl border border-cyan-500/20 bg-[#131b2e]/75 backdrop-blur-md px-6 py-12 text-center text-sm text-slate-400">
          No agent data available for {monthLabel}.
        </div>
      ) : (
        <>
          {/* Bar Comparison Visual */}
          <div className="rounded-2xl border border-cyan-500/20 bg-[#131b2e]/75 backdrop-blur-md p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold uppercase tracking-wider text-white">
                Leads vs Sales by Agent
              </h2>
              <div className="flex items-center gap-5 text-xs font-medium text-slate-300">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400/80" />
                  Leads
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                  Sales
                </span>
              </div>
            </div>

            <div className="space-y-4">
              {monthlyAgents.map((row) => {
                const leadPct = Math.round((row.leads / maxLeads) * 100);
                const salesPct = Math.round((row.sales / maxLeads) * 100);
                return (
                  <div key={row.agentKey} className="grid grid-cols-12 items-center gap-3">
                    <div className="col-span-4 sm:col-span-3 flex items-center gap-2.5 min-w-0">
                      <AgentAvatar name={row.name} photo={row.photo} size="sm" />
                      <span className="truncate font-display text-xs sm:text-sm font-bold uppercase tracking-wide text-white">
                        {row.name}
                      </span>
                    </div>

                    <div className="col-span-5 sm:col-span-7 space-y-1.5">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                          style={{ width: `${leadPct}%` }}
                        />
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80">
                        <div
                          className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                          style={{ width: `${salesPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="col-span-3 sm:col-span-2 text-right font-mono text-xs tabular-nums">
                      <div className="font-bold text-white">
                        {formatDecimalCount(row.leads)} L
                      </div>
                      <div className="font-bold text-emerald-400">
                        {formatDecimalCount(row.sales)} S
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Monthly Rollup Table */}
          <div className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-[#131b2e]/75 backdrop-blur-md">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    <th className="py-3.5 pl-6 pr-3">Agent</th>
                    <th className="py-3.5 px-3 text-right">Monthly Leads</th>
                    <th className="py-3.5 px-3 text-right">Monthly Sales</th>
                    <th className="py-3.5 px-3 text-right">Daily Avg Sales</th>
                    <th className="py-3.5 pl-3 pr-6 text-right">Conversion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {monthlyAgents.map((row) => {
                    const closeRate = row.leads > 0 ? (row.sales / row.leads) * 100 : 0;
                    const avgDailySales = row.sales / row.activeDays;
                    return (
                      <tr
                        key={row.agentKey}
                        className="hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="py-3.5 pl-6 pr-3 font-display text-sm font-bold uppercase tracking-wide text-white">
                          {row.name}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-sm font-bold tabular-nums text-white">
                          {formatDecimalCount(row.leads)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-sm font-bold tabular-nums text-emerald-400">
                          {formatDecimalCount(row.sales)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-sm tabular-nums text-slate-300">
                          {avgDailySales.toFixed(1)}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right font-mono text-sm font-semibold tabular-nums text-cyan-300">
                          {closeRate.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
