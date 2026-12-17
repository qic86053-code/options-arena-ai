import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Check,
  Copy,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  AgentTraceEvent,
  BehavioralScorecard,
  Language,
  SentinelVerdict,
} from '../lib/types';

interface AgentCoPilotPanelProps {
  sentinel: SentinelVerdict;
  coach: BehavioralScorecard;
  traces: AgentTraceEvent[];
  lang: Language;
  llmEnabled: boolean;
  llmRunning: boolean;
  llmError: string | null;
  onRunLlmCoach: () => void;
  onEndAndReview: () => void;
}

type AgentTab = 'sentinel' | 'coach' | 'trace';

export const AgentCoPilotPanel: React.FC<AgentCoPilotPanelProps> = ({
  sentinel,
  coach,
  traces,
  lang,
  llmEnabled,
  llmRunning,
  llmError,
  onRunLlmCoach,
  onEndAndReview,
}) => {
  const [tab, setTab] = useState<AgentTab>('sentinel');
  const [copied, setCopied] = useState(false);
  const isZh = lang === 'zh';

  const handleCopyCoach = async () => {
    const md = `# OptionsArena AI Behavioral Review\n\n## ${coach.headline}\n${coach.summary}\n\n### Scorecard\n- Risk Discipline: ${coach.scores.riskDiscipline}/100\n- Slippage Efficiency: ${coach.scores.slippageEfficiency}/100\n- Drawdown Control: ${coach.scores.drawdownControl}/100\n- Decision Tempo: ${coach.scores.decisionTempo}/100\n\n### Coaching Takeaways\n${coach.coachingTakeaways.map((t) => `- ${t}`).join('\n')}`;
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-slate-800 bg-[#111827] p-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Sparkles className="h-4 w-4 text-cyan-400" />
            <span>{isZh ? '多智能体协同风控舱' : 'Multi-Agent Co-Pilot'}</span>
          </h2>
          <p className="text-[11px] text-slate-400">
            {isZh
              ? '风控哨兵 + 尾盘顾问 + 行为复盘教练'
              : 'Risk Sentinel + EOD Strategist + Behavioral Coach'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
        <button
          type="button"
          onClick={() => setTab('sentinel')}
          className={`rounded-md py-1.5 text-xs font-semibold transition ${
            tab === 'sentinel' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
          }`}
        >
          {isZh ? '风控哨兵' : 'Sentinel'}
        </button>
        <button
          type="button"
          onClick={() => setTab('coach')}
          className={`rounded-md py-1.5 text-xs font-semibold transition ${
            tab === 'coach' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
          }`}
        >
          {isZh ? '教练复盘' : 'Coach'}
        </button>
        <button
          type="button"
          onClick={() => setTab('trace')}
          className={`rounded-md py-1.5 text-xs font-semibold transition ${
            tab === 'trace' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
          }`}
        >
          {isZh ? `轨迹 (${traces.length})` : `Trace (${traces.length})`}
        </button>
      </div>

      {/* Tab 1: Pre-Trade Risk Sentinel */}
      {tab === 'sentinel' && (
        <div className="mt-2.5 max-h-[235px] space-y-2.5 overflow-y-auto pr-0.5">
          <div
            className={`rounded-xl border p-2.5 ${
              sentinel.level === 'DANGER'
                ? 'border-rose-500/50 bg-rose-950/30 text-rose-100'
                : sentinel.level === 'CAUTION'
                  ? 'border-amber-500/40 bg-amber-950/30 text-amber-100'
                  : 'border-emerald-500/40 bg-emerald-950/25 text-emerald-100'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
              {sentinel.level === 'DANGER' ? (
                <ShieldAlert className="h-4 w-4 text-rose-400" />
              ) : sentinel.level === 'CAUTION' ? (
                <AlertTriangle className="h-4 w-4 text-amber-400" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              )}
              <span>{sentinel.headline}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{sentinel.summary}</p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-400">
              <span>{isZh ? '标的 ±5% / 波动率压力矩阵' : 'Spot / IV Stress Matrix'}</span>
              <span>{isZh ? '实时计算' : 'Live Tool'}</span>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B1120]">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="px-2.5 py-1.5">{isZh ? '情景' : 'Shock'}</th>
                    <th>{isZh ? '预估盈亏' : 'Proj PnL'}</th>
                    <th className="px-2.5 text-right">{isZh ? '风险度' : 'Risk%'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {sentinel.stressRows.map((row) => (
                    <tr
                      key={row.label}
                      className={row.breachesLiquidation ? 'bg-rose-950/30' : ''}
                    >
                      <td className="px-2.5 py-1.5 font-mono text-slate-300">{row.label}</td>
                      <td
                        className={`font-semibold ${
                          row.projectedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.projectedPnl >= 0 ? '+' : ''}
                        {row.projectedPnl.toFixed(0)}
                      </td>
                      <td
                        className={`px-2.5 text-right font-bold ${
                          row.breachesLiquidation
                            ? 'text-rose-400'
                            : row.projectedLiveRiskPct >= 70
                              ? 'text-amber-300'
                              : 'text-cyan-300'
                        }`}
                      >
                        {row.projectedLiveRiskPct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            {isZh
              ? '提示：风控哨兵只做保证金与尾部承压预警，不构成买卖方向建议。'
              : 'Educational risk diagnostics only—not trading or investment advice.'}
          </p>
        </div>
      )}

      {/* Tab 2: Post-Session Behavioral Coach */}
      {tab === 'coach' && (
        <div className="mt-2.5 max-h-[235px] space-y-2.5 overflow-y-auto pr-0.5">
          <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-400" />
                <span className="text-sm font-bold text-white">{coach.headline}</span>
              </div>
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                {coach.engine === 'llm' ? coach.providerLabel : isZh ? '即时引擎' : 'Instant Engine'}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{coach.summary}</p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
            {(
              [
                [isZh ? '风控纪律' : 'Risk Discipline', coach.scores.riskDiscipline],
                [isZh ? '滑点效率' : 'Slippage Eff.', coach.scores.slippageEfficiency],
                [isZh ? '回撤控制' : 'Drawdown Ctrl', coach.scores.drawdownControl],
                [isZh ? '交易节奏' : 'Decision Tempo', coach.scores.decisionTempo],
              ] as const
            ).map(([label, score]) => (
              <div key={label} className="rounded-xl border border-slate-800 bg-[#0B1120] p-2.5">
                <div className="text-[11px] text-slate-400">{label}</div>
                <div className="mt-0.5 text-base font-extrabold text-cyan-300">{score}/100</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-3 text-xs">
            <div className="font-bold text-slate-200">
              {isZh ? '重点教练建议' : 'Actionable Coaching Takeaways'}
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-slate-300">
              {coach.coachingTakeaways.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
            {coach.worstFillSummary && (
              <div className="mt-2 border-t border-slate-800 pt-2 text-[11px] text-amber-300">
                {isZh ? '最大单笔支出/摩擦：' : 'Largest Outflow: '}
                {coach.worstFillSummary}
              </div>
            )}
          </div>

          {llmError && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-2 text-[11px] text-amber-200">
              {llmError}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onEndAndReview}
              className="flex-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              {isZh ? '结算本局' : 'Finish Session'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyCoach()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? (isZh ? '已复制' : 'Copied') : isZh ? '复制报告' : 'Copy'}</span>
            </button>
          </div>

          {llmEnabled && (
            <button
              type="button"
              onClick={onRunLlmCoach}
              disabled={llmRunning}
              className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {llmRunning
                ? isZh
                  ? '大模型复盘中...'
                  : 'Running LLM Coach...'
                : isZh
                  ? '用实时大模型深化复盘'
                  : 'Enhance with Live LLM Coach'}
            </button>
          )}
        </div>
      )}

      {/* Tab 3: Agent Tool-Call Trace */}
      {tab === 'trace' && (
        <div className="mt-2.5 max-h-[235px] space-y-2 overflow-auto pr-0.5">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Terminal className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              {isZh
                ? '实时记录各 Agent 调用金融工具的输入输出（供审计）'
                : 'Live deterministic tool-call traces across all 3 Agents'}
            </span>
          </div>
          {traces.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {isZh ? '点选合约或推进回放即可生成 Agent 工具调用记录' : 'Stage an order or step playback to record tool calls.'}
            </p>
          ) : (
            traces.slice(0, 25).map((tr) => (
              <div
                key={tr.id}
                className="rounded-xl border border-slate-800 bg-[#0B1120] p-2.5 text-[11px]"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-bold text-cyan-300">
                    <Activity className="h-3 w-3" />
                    {tr.agent} → {tr.tool}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">{tr.clock}</span>
                </div>
                <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-[10px] text-slate-400">
                  {JSON.stringify(tr.outputs)}
                </pre>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
};
