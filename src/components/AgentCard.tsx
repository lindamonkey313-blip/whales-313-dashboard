import { Pencil } from 'lucide-react';
import { AgentDisplayData } from '../types/dashboard';
import { formatDecimalCount } from '../utils/csvParser';
import { AgentAvatar } from './AgentAvatar';

interface AgentCardProps {
  agent: AgentDisplayData;
  isTvMode?: boolean;
  isAdmin?: boolean;
  onEdit?: (agent: AgentDisplayData) => void;
}

const AGENT_DAILY_LEAD_TARGET = 15;

export function AgentCard({
  agent,
  isTvMode = false,
  isAdmin = false,
  onEdit,
}: AgentCardProps) {
  const targetPct = Math.min(
    100,
    Math.round((agent.leads / AGENT_DAILY_LEAD_TARGET) * 100)
  );
  const targetReached = agent.leads >= AGENT_DAILY_LEAD_TARGET;

  return (
    <article
      className={`group relative flex flex-col justify-between rounded-2xl bg-[#131b2e]/75 backdrop-blur-md border border-cyan-500/20 transition-all duration-200 ease-out hover:border-cyan-400/55 hover:shadow-[0_0_30px_rgba(14,165,233,0.16)] ${
        isTvMode ? 'p-7' : 'p-6'
      }`}
    >
      {isAdmin && onEdit && !isTvMode && (
        <button
          type="button"
          onClick={() => onEdit(agent)}
          title={`Edit ${agent.name}`}
          aria-label={`Edit ${agent.name}`}
          className="absolute top-3.5 right-3.5 p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <Pencil className="w-4 h-4" />
        </button>
      )}

      {/* Top Section: Glowing Avatar & Agent Name */}
      <div className="flex flex-col items-center text-center pt-1 pb-6">
        <AgentAvatar name={agent.name} photo={agent.photo} size={isTvMode ? 'tv' : 'lg'} />
        <h2
          className={`mt-4 font-display font-bold uppercase tracking-wider text-white truncate max-w-full ${
            isTvMode ? 'text-xl' : 'text-lg'
          }`}
          title={agent.name}
        >
          {agent.name}
        </h2>
      </div>

      {/* Bottom Section: Split LEADS (left, white) & SALES (right, green) */}
      <div className="grid grid-cols-2 border-t border-slate-700/60 divide-x divide-slate-700/60 pt-5">
        <div className="flex flex-col items-center justify-center pr-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            LEADS
          </span>
          <span
            className={`mt-1.5 font-mono font-bold tabular-nums text-white leading-none ${
              isTvMode ? 'text-4xl' : 'text-3xl'
            }`}
          >
            {formatDecimalCount(agent.leads)}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center pl-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            SALES
          </span>
          <span
            className={`mt-1.5 font-mono font-bold tabular-nums text-emerald-400 leading-none ${
              isTvMode ? 'text-4xl' : 'text-3xl'
            }`}
          >
            {formatDecimalCount(agent.sales)}
          </span>
        </div>
      </div>

      {/* Daily Lead Target Progress */}
      <div className="mt-5 pt-4 border-t border-slate-800/80">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="text-slate-400">Daily Target</span>
          <span
            className={`font-mono tabular-nums ${
              targetReached ? 'text-emerald-400' : 'text-slate-200'
            }`}
          >
            {formatDecimalCount(agent.leads)} / {AGENT_DAILY_LEAD_TARGET} Leads
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={Math.min(agent.leads, AGENT_DAILY_LEAD_TARGET)}
          aria-valuemin={0}
          aria-valuemax={AGENT_DAILY_LEAD_TARGET}
          aria-label={`${agent.name} daily leads target`}
          className="h-2 w-full overflow-hidden rounded-full bg-slate-800"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              targetReached
                ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.65)]'
                : 'bg-gradient-to-r from-blue-500 to-cyan-400'
            }`}
            style={{ width: `${targetPct}%` }}
          />
        </div>
      </div>
    </article>
  );
}
