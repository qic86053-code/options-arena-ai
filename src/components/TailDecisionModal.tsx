import React, { useEffect, useState } from 'react';
import { Clock, ShieldAlert } from 'lucide-react';
import { EodAdvice, Language, RiskMetrics } from '../lib/types';

interface TailDecisionModalProps {
  open: boolean;
  metrics: RiskMetrics;
  advice: EodAdvice | null;
  onChoose: (decision: 'closed_all' | 'held_overnight') => void;
  lang: Language;
}

export const TailDecisionModal: React.FC<TailDecisionModalProps> = ({
  open,
  metrics,
  advice,
  onChoose,
  lang,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(60);
  const isZh = lang === 'zh';

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(60);
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {isZh ? '14:55 · 尾盘决策暂停' : '14:55 · EOD Decision Pause'}
          </span>
          <span className="font-mono text-lg font-extrabold tabular-nums text-amber-300">
            00:{String(secondsLeft).padStart(2, '0')}
          </span>
        </div>

        <h2 className="mt-3 text-lg font-bold text-white">
          {isZh ? '距离收盘仅剩 5 分钟：今日仓位如何处理？' : '5 Minutes to Close: Close All or Hold Overnight?'}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          {isZh
            ? `当前净资产 ${metrics.netEquity.toLocaleString()} · 实时风险度 ${metrics.liveRiskPct.toFixed(1)}%`
            : `Current Equity ${metrics.netEquity.toLocaleString()} · Live Risk ${metrics.liveRiskPct.toFixed(1)}%`}
        </p>

        {advice && (
          <div className="mt-4 space-y-2.5 rounded-xl border border-cyan-500/30 bg-[#0B1120] p-4 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-cyan-300">
              <ShieldAlert className="h-4 w-4" />
              <span>{isZh ? 'EOD Strategist Agent 分析：' : 'EOD Strategist Agent:'} {advice.headline}</span>
            </div>
            <p className="leading-relaxed text-slate-300">
              <b className="text-emerald-300">{isZh ? '全平方案：' : 'Close All: '}</b>
              {advice.closeAllSummary}
            </p>
            <p className="leading-relaxed text-slate-300">
              <b className="text-amber-300">{isZh ? '隔夜方案：' : 'Hold Overnight: '}</b>
              {advice.holdOvernightSummary}
            </p>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChoose('closed_all')}
            className="rounded-xl bg-cyan-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            {isZh ? '提交全部平仓' : 'Submit Close All'}
          </button>
          <button
            type="button"
            onClick={() => onChoose('held_overnight')}
            className="rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
          >
            {isZh ? '保留仓位隔夜' : 'Hold Overnight'}
          </button>
        </div>
      </div>
    </div>
  );
};
