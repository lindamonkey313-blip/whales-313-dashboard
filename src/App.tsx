import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Link2, RefreshCw } from 'lucide-react';
import { AdminModal } from './components/AdminModal';
import { AgentCard } from './components/AgentCard';
import { BigScreenView } from './components/BigScreenView';
import { MonthlyView } from './components/MonthlyView';
import { SalesView } from './components/SalesView';
import { TopNav } from './components/TopNav';
import {
  AgentDisplayData,
  AgentProfileStore,
  CsvDebugInfo,
  DateAdjustmentsMap,
  PersistedLiveState,
  SheetRow,
  TabId,
} from './types/dashboard';
import {
  formatDecimalCount,
  normalizeAgentName,
  normalizeGoogleSheetCsvUrl,
  parseSheetCsv,
  roundSales,
} from './utils/csvParser';
import {
  buildDailyAgentSummaries,
  buildMonthlyAgentSummaries,
} from './utils/sheetAggregation';
import {
  formatEasternTime,
  getEasternTodayIso,
} from './utils/timezone';

const STORAGE_KEY = 'whales313_live_sheet_v1';
const AUTO_REFRESH_MS = 60_000;
const DEFAULT_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSy5eR9uwvPuf4Ufg5cg1ayUrzVm4JDyqPssc92yd5V_ywe1NNwlLzNNFjc3Layyuv4fLuViJ2aO8lp/pub?gid=189903391&single=true&output=csv';
const DEFAULT_BACKGROUND_IMAGE =
  '/src/assets/images/dashboard_bg_backdrop_1797620949737.jpg';
const DEFAULT_OVERLAY_OPACITY = 0.78;

function loadInitialPersistedState(): PersistedLiveState {
  const urlFromQuery =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('sheetUrl') ?? ''
      : '';
  const envUrl = import.meta.env.VITE_SHEET_CSV_URL ?? '';

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedLiveState>;
      const hasSavedBg = Object.prototype.hasOwnProperty.call(
        parsed,
        'backgroundImage'
      );
      const savedOpacity =
        typeof parsed.backgroundOverlayOpacity === 'number'
          ? Math.min(0.95, Math.max(0, parsed.backgroundOverlayOpacity))
          : DEFAULT_OVERLAY_OPACITY;

      return {
        sheetUrl:
          urlFromQuery || parsed.sheetUrl || envUrl || DEFAULT_SHEET_CSV_URL,
        profiles: parsed.profiles ?? {},
        adjustments: parsed.adjustments ?? {},
        backgroundImage: hasSavedBg
          ? parsed.backgroundImage ?? null
          : DEFAULT_BACKGROUND_IMAGE,
        backgroundOverlayOpacity: savedOpacity,
      };
    }
  } catch {
    // Ignore storage read errors
  }

  return {
    sheetUrl: urlFromQuery || envUrl || DEFAULT_SHEET_CSV_URL,
    profiles: {},
    adjustments: {},
    backgroundImage: DEFAULT_BACKGROUND_IMAGE,
    backgroundOverlayOpacity: DEFAULT_OVERLAY_OPACITY,
  };
}

export default function App() {
  const initialState = useMemo(() => loadInitialPersistedState(), []);

  const [sheetUrl, setSheetUrl] = useState<string>(initialState.sheetUrl);
  const [urlInputDraft, setUrlInputDraft] = useState<string>(initialState.sheetUrl);
  const [profiles, setProfiles] = useState<Record<string, AgentProfileStore>>(
    initialState.profiles
  );
  const [adjustments, setAdjustments] = useState<DateAdjustmentsMap>(
    initialState.adjustments
  );

  const [sheetRows, setSheetRows] = useState<SheetRow[]>([]);
  const [csvMeta, setCsvMeta] = useState<{
    headers: string[];
    dispositionColIndex: number;
    fetchUrl: string | null;
  }>({ headers: [], dispositionColIndex: 7, fetchUrl: null });
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(initialState.sheetUrl));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('DASHBOARD');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getEasternTodayIso()
  );

  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<AgentDisplayData | null>(null);
  const [backgroundImage, setBackgroundImage] = useState<string | null>(
    initialState.backgroundImage ?? null
  );
  const [overlayOpacity, setOverlayOpacity] = useState<number>(
    initialState.backgroundOverlayOpacity ?? DEFAULT_OVERLAY_OPACITY
  );

  // Persist Sheet URL, uploaded agent photos, manual count adjustments, and background preferences
  useEffect(() => {
    try {
      const payload: PersistedLiveState = {
        sheetUrl,
        profiles,
        adjustments,
        backgroundImage,
        backgroundOverlayOpacity: overlayOpacity,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Safeguard against storage quota exceeded
    }
  }, [sheetUrl, profiles, adjustments, backgroundImage, overlayOpacity]);

  const fetchLiveSheet = useCallback(
    async (targetUrl: string, options?: { silent?: boolean }) => {
      const normalized = normalizeGoogleSheetCsvUrl(targetUrl);
      if (!normalized) {
        setSheetRows([]);
        setFetchError(null);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (options?.silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
        setIsRefreshing(true);
      }

      try {
        const separator = normalized.includes('?') ? '&' : '?';
        const cacheBustedUrl = `${normalized}${separator}t=${Date.now()}`;
        const response = await fetch(cacheBustedUrl, {
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status} while fetching CSV`);
        }

        const csvText = await response.text();
        if (csvText.trim().startsWith('<!doctype') || csvText.trim().startsWith('<html')) {
          throw new Error(
            'Received HTML instead of CSV. Make sure the Google Sheet is published to web as CSV or shared publicly.'
          );
        }

        const parsed = parseSheetCsv(csvText);
        setSheetRows(parsed.rows);
        setCsvMeta({
          headers: parsed.headers,
          dispositionColIndex: parsed.dispositionColIndex,
          fetchUrl: cacheBustedUrl,
        });
        setFetchError(null);
        setLastSyncedAt(formatEasternTime(new Date()));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to fetch Google Sheet CSV';
        setFetchError(message);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    []
  );

  // Initial fetch & 60-second auto-refresh
  useEffect(() => {
    if (!sheetUrl) return;
    fetchLiveSheet(sheetUrl);

    const intervalId = window.setInterval(() => {
      fetchLiveSheet(sheetUrl, { silent: true });
    }, AUTO_REFRESH_MS);

    return () => window.clearInterval(intervalId);
  }, [sheetUrl, fetchLiveSheet]);

  const handleManualRefresh = useCallback(() => {
    if (!sheetUrl) return;
    fetchLiveSheet(sheetUrl, { silent: true });
  }, [sheetUrl, fetchLiveSheet]);

  const handleConnectSheetUrl = (newUrl: string) => {
    const normalized = normalizeGoogleSheetCsvUrl(newUrl);
    setSheetUrl(normalized);
    setUrlInputDraft(normalized);
    if (normalized) {
      fetchLiveSheet(normalized);
    } else {
      setSheetRows([]);
      setFetchError(null);
      setLastSyncedAt(null);
    }
  };

  const handleInlineConnectSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!urlInputDraft.trim()) return;
    handleConnectSheetUrl(urlInputDraft);
  };

  // Daily rows & summaries
  const dayRows = useMemo(
    () => sheetRows.filter((r) => r.dateKey === selectedDate),
    [sheetRows, selectedDate]
  );

  useEffect(() => {
    if (sheetRows.length === 0 && csvMeta.headers.length === 0) return;
    console.log('[SHEET DEBUG]', {
      headers: csvMeta.headers,
      sampleRow: sheetRows[0],
      dispositions: dayRows.map((r) => r.rawDisposition),
    });
  }, [csvMeta.headers, sheetRows, dayRows]);

  const csvDebug: CsvDebugInfo = useMemo(() => {
    const sourceRows = dayRows.length > 0 ? dayRows : sheetRows;
    const bilalRows = sourceRows.filter((r) =>
      r.agentKey.includes('bilal awan')
    );
    return {
      headers: csvMeta.headers,
      dispositionColIndex: csvMeta.dispositionColIndex,
      bilalRows,
      totalRows: sourceRows.length,
      fetchUrl: csvMeta.fetchUrl,
    };
  }, [dayRows, sheetRows, csvMeta]);

  const dailyAgents = useMemo(
    () => buildDailyAgentSummaries(sheetRows, selectedDate, profiles, adjustments),
    [sheetRows, selectedDate, profiles, adjustments]
  );

  const monthKey = selectedDate.slice(0, 7);
  const monthlyAgents = useMemo(
    () => buildMonthlyAgentSummaries(sheetRows, monthKey, profiles, adjustments),
    [sheetRows, monthKey, profiles, adjustments]
  );

  const latestDateInSheet = useMemo(() => {
    if (sheetRows.length === 0) return null;
    let latest = sheetRows[0].dateKey;
    for (const r of sheetRows) {
      if (r.dateKey > latest) latest = r.dateKey;
    }
    return latest;
  }, [sheetRows]);

  // Admin: set exact target Leads & Sales for selectedDate (stored as delta over CSV)
  const handleSetAgentDailyCounts = useCallback(
    (agentKey: string, targetLeads: number, targetSales: number) => {
      const current = dailyAgents.find((a) => a.agentKey === agentKey);
      const csvLeads = current?.csvLeads ?? 0;
      const csvSales = current?.csvSales ?? 0;

      setAdjustments((prev) => ({
        ...prev,
        [selectedDate]: {
          ...(prev[selectedDate] ?? {}),
          [agentKey]: {
            leadsDelta: roundSales(Math.max(0, targetLeads) - csvLeads),
            salesDelta: roundSales(Math.max(0, targetSales) - csvSales),
          },
        },
      }));
    },
    [dailyAgents, selectedDate]
  );

  const handleQuickIncrement = useCallback(
    (agentKey: string, field: 'leads' | 'sales', delta: number) => {
      const current = dailyAgents.find((a) => a.agentKey === agentKey);
      if (!current) return;
      const nextLeads =
        field === 'leads'
          ? roundSales(Math.max(0, current.leads + delta))
          : current.leads;
      const nextSales =
        field === 'sales'
          ? roundSales(Math.max(0, current.sales + delta))
          : current.sales;
      handleSetAgentDailyCounts(agentKey, nextLeads, nextSales);
    },
    [dailyAgents, handleSetAgentDailyCounts]
  );

  const handleSaveAgent = useCallback(
    (payload: {
      agentKey?: string;
      name: string;
      photo: string | null;
      leads: number;
      sales: number;
    }) => {
      const normalized = normalizeAgentName(payload.name);
      const targetKey = payload.agentKey ?? normalized.agentKey;

      setProfiles((prev) => {
        const existing = prev[targetKey];
        const existsInSheet = sheetRows.some((r) => r.agentKey === targetKey);
        return {
          ...prev,
          [targetKey]: {
            displayName: normalized.agentName,
            photo: payload.photo,
            isManualOnly: existing?.isManualOnly ?? !existsInSheet,
          },
        };
      });

      const csvEntry = dailyAgents.find((a) => a.agentKey === targetKey);
      const csvLeads = csvEntry?.csvLeads ?? 0;
      const csvSales = csvEntry?.csvSales ?? 0;

      setAdjustments((prev) => ({
        ...prev,
        [selectedDate]: {
          ...(prev[selectedDate] ?? {}),
          [targetKey]: {
            leadsDelta: roundSales(payload.leads - csvLeads),
            salesDelta: roundSales(payload.sales - csvSales),
          },
        },
      }));
    },
    [sheetRows, dailyAgents, selectedDate]
  );

  const handleDeleteManualAgent = useCallback((agentKey: string) => {
    setProfiles((prev) => {
      const next = { ...prev };
      delete next[agentKey];
      return next;
    });
  }, []);

  const handleClearAllAdjustments = useCallback(() => {
    setAdjustments({});
  }, []);

  const handleOpenAdminForAgent = useCallback((agent: AgentDisplayData) => {
    setEditingAgent(agent);
    setIsAdminModalOpen(true);
  }, []);

  const dashboardTotals = useMemo(() => {
    const totalLeads = dailyAgents.reduce(
      (sum, agent) => sum + Number(agent.leads || 0),
      0
    );
    const rawTotalSales = dailyAgents.reduce(
      (sum, agent) => sum + Number(agent.sales || 0),
      0
    );
    return {
      leads: Number(totalLeads.toFixed(2)),
      sales: Number(rawTotalSales.toFixed(2)),
    };
  }, [dailyAgents]);

  const TEAM_DAILY_LEAD_TARGET = 200;
  const closeRate =
    dashboardTotals.leads > 0
      ? ((dashboardTotals.sales / dashboardTotals.leads) * 100).toFixed(1)
      : '0.0';
  const teamTargetRawPct = Math.round(
    (dashboardTotals.leads / TEAM_DAILY_LEAD_TARGET) * 100
  );
  const teamTargetBarPct = Math.min(100, teamTargetRawPct);
  const teamTargetReached = dashboardTotals.leads >= TEAM_DAILY_LEAD_TARGET;

  const handleResetBackground = useCallback(() => {
    setBackgroundImage(null);
    setOverlayOpacity(DEFAULT_OVERLAY_OPACITY);
  }, []);

  const backgroundLayers = (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-20 bg-[#0b0f19] bg-cover bg-center bg-fixed"
        style={
          backgroundImage
            ? { backgroundImage: `url("${backgroundImage.replace(/"/g, '\\"')}")` }
            : undefined
        }
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{ backgroundColor: `rgba(11, 15, 25, ${overlayOpacity})` }}
      />
    </>
  );

  if (activeTab === 'BIG SCREEN') {
    return (
      <div className="relative isolate min-h-screen text-slate-100">
        {backgroundLayers}
        <BigScreenView
          agents={dailyAgents}
          selectedDate={selectedDate}
          onExit={() => setActiveTab('DASHBOARD')}
        />
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen text-slate-100 flex flex-col">
      {backgroundLayers}
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        selectedDate={selectedDate}
        onChangeDate={setSelectedDate}
        onRefresh={handleManualRefresh}
        isRefreshing={isRefreshing}
        isAdmin={isAdmin}
        onOpenAdmin={() => {
          setEditingAgent(null);
          setIsAdminModalOpen(true);
        }}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {fetchError && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 backdrop-blur-md px-4 py-3 text-sm text-rose-200">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              className="rounded-lg border border-rose-400/40 px-3 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-500/20 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'DASHBOARD' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cyan-500/20 bg-[#131b2e]/75 backdrop-blur-md px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                <div className="flex flex-col gap-1">
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
                    Agent Overview
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400 md:text-base">
                    <span className="font-mono font-medium tabular-nums text-slate-300">
                      {selectedDate}
                    </span>
                    {lastSyncedAt && (
                      <>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          Synced {lastSyncedAt}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400 sm:text-xs">
                    <span
                      className={
                        fetchError ? 'text-rose-400 font-semibold' : 'text-cyan-300/90'
                      }
                    >
                      Source: {fetchError ? 'CSV Fetch Error' : lastSyncedAt ? 'Live CSV' : 'Loading CSV...'}
                    </span>
                    {lastSyncedAt && (
                      <>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-400 break-all">
                          Bilal Awan:{' '}
                          <span className="text-slate-200">
                            {JSON.stringify(
                              csvDebug.bilalRows.map((r) => r.disposition)
                            )}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-start gap-3">
                  <div className="inline-flex items-baseline gap-2.5 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 shadow-[0_0_20px_rgba(255,255,255,0.08)]">
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-slate-200">
                      Leads
                    </span>
                    <strong className="font-mono text-xl font-bold tabular-nums text-white md:text-2xl leading-none">
                      {formatDecimalCount(dashboardTotals.leads)}
                    </strong>
                  </div>

                  <div className="inline-flex items-baseline gap-2.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-5 py-2.5 shadow-[0_0_20px_rgba(52,211,153,0.18)]">
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-200">
                      Sales
                    </span>
                    <strong className="font-mono text-xl font-bold tabular-nums text-emerald-400 md:text-2xl leading-none">
                      {formatDecimalCount(dashboardTotals.sales)}
                    </strong>
                  </div>

                  <div className="inline-flex items-baseline gap-2.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-5 py-2.5 shadow-[0_0_20px_rgba(34,211,238,0.18)]">
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-cyan-200">
                      Close Rate
                    </span>
                    <strong className="font-mono text-xl font-bold tabular-nums text-cyan-300 md:text-2xl leading-none">
                      {closeRate}%
                    </strong>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div
                      className={`inline-flex items-baseline gap-2.5 rounded-full border px-5 py-2.5 ${
                        teamTargetReached
                          ? 'border-emerald-400/50 bg-emerald-500/15 shadow-[0_0_20px_rgba(52,211,153,0.22)]'
                          : 'border-blue-400/45 bg-blue-500/15 shadow-[0_0_20px_rgba(59,130,246,0.18)]'
                      }`}
                    >
                      <span
                        className={`text-xs font-bold uppercase tracking-[0.14em] whitespace-nowrap ${
                          teamTargetReached ? 'text-emerald-200' : 'text-blue-200'
                        }`}
                      >
                        Daily Target:
                      </span>
                      <strong
                        className={`font-mono text-xl font-bold tabular-nums md:text-2xl leading-none whitespace-nowrap ${
                          teamTargetReached ? 'text-emerald-400' : 'text-white'
                        }`}
                      >
                        {formatDecimalCount(dashboardTotals.leads)} / {TEAM_DAILY_LEAD_TARGET}
                      </strong>
                    </div>
                    <div className="flex items-center gap-2 px-2">
                      <div
                        role="progressbar"
                        aria-valuenow={Math.min(
                          dashboardTotals.leads,
                          TEAM_DAILY_LEAD_TARGET
                        )}
                        aria-valuemin={0}
                        aria-valuemax={TEAM_DAILY_LEAD_TARGET}
                        aria-label="Team daily leads target progress"
                        className="h-1.5 flex-1 min-w-[110px] overflow-hidden rounded-full bg-slate-800"
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            teamTargetReached
                              ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.65)]'
                              : 'bg-gradient-to-r from-blue-500 to-cyan-400'
                          }`}
                          style={{ width: `${teamTargetBarPct}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                          teamTargetReached ? 'text-emerald-400' : 'text-cyan-300'
                        }`}
                      >
                        {teamTargetRawPct}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {latestDateInSheet &&
                dayRows.length === 0 &&
                latestDateInSheet !== selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(latestDateInSheet)}
                    className="rounded-lg border border-cyan-500/35 bg-[#131b2e] px-3.5 py-1.5 text-xs font-semibold text-cyan-300 hover:border-cyan-400 hover:bg-cyan-500/10 transition-colors"
                  >
                    Jump to Latest Sheet Date ({latestDateInSheet})
                  </button>
                )}
            </div>

            {!sheetUrl && dailyAgents.length === 0 ? (
              <div className="mx-auto max-w-2xl rounded-2xl border border-cyan-500/25 bg-[#131b2e]/75 backdrop-blur-md p-8 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                  <Link2 className="h-6 w-6" />
                </div>
                <h2 className="font-display text-xl font-bold text-white">
                  Connect Your Google Sheet CSV
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  Paste your published Google Sheet CSV URL below to load live agents, leads, and sales (auto-refreshes every 60 seconds).
                </p>

                <form
                  onSubmit={handleInlineConnectSubmit}
                  className="mt-6 flex flex-col gap-3 sm:flex-row"
                >
                  <input
                    type="url"
                    required
                    value={urlInputDraft}
                    onChange={(e) => setUrlInputDraft(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
                    className="flex-1 rounded-lg border border-slate-700 bg-[#0b0f19] px-4 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_0_20px_rgba(14,165,233,0.4)] hover:brightness-110 transition-all whitespace-nowrap shrink-0"
                  >
                    Connect Live Sheet
                  </button>
                </form>
              </div>
            ) : isLoading && dailyAgents.length === 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-60 animate-pulse rounded-2xl border border-slate-800 bg-[#131b2e]/75 backdrop-blur-md"
                  />
                ))}
              </div>
            ) : dailyAgents.length === 0 ? (
              <div className="rounded-2xl border border-cyan-500/20 bg-[#131b2e]/75 backdrop-blur-md px-6 py-14 text-center">
                <p className="text-base font-medium text-slate-300">
                  No valid rows with an Agent Name found in the connected CSV.
                </p>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-blue-500 transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh CSV
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {dailyAgents.map((agent) => (
                  <AgentCard
                    key={agent.agentKey}
                    agent={agent}
                    isAdmin={isAdmin}
                    onEdit={handleOpenAdminForAgent}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'SALES' && (
          <SalesView
            agents={dailyAgents}
            dayRows={dayRows}
            selectedDate={selectedDate}
            isAdmin={isAdmin}
            onQuickIncrement={handleQuickIncrement}
            onOpenAdminForAgent={handleOpenAdminForAgent}
          />
        )}

        {activeTab === 'MONTHLY' && (
          <MonthlyView monthlyAgents={monthlyAgents} selectedDate={selectedDate} />
        )}
      </main>

      <AdminModal
        isOpen={isAdminModalOpen}
        onClose={() => {
          setIsAdminModalOpen(false);
          setEditingAgent(null);
        }}
        isAdmin={isAdmin}
        onLoginSuccess={() => setIsAdmin(true)}
        onLogout={() => {
          setIsAdmin(false);
          setEditingAgent(null);
        }}
        sheetUrl={sheetUrl}
        onSaveSheetUrl={handleConnectSheetUrl}
        agents={dailyAgents}
        selectedDate={selectedDate}
        initialEditingAgent={editingAgent}
        onSaveAgent={handleSaveAgent}
        onSetAgentDailyCounts={handleSetAgentDailyCounts}
        onDeleteManualAgent={handleDeleteManualAgent}
        onClearAllAdjustments={handleClearAllAdjustments}
        backgroundImage={backgroundImage}
        overlayOpacity={overlayOpacity}
        onChangeBackgroundImage={setBackgroundImage}
        onChangeOverlayOpacity={setOverlayOpacity}
        onResetBackground={handleResetBackground}
        csvDebug={csvDebug}
      />
    </div>
  );
}
