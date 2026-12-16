import React from 'react';
import { Language, RiskMetrics } from '../lib/types';

interface AccountStripProps {
  metrics: RiskMetrics;
  forceLiquidatePct: number;
  lang: Language;
}

export const AccountStrip: React.FC<AccountStripProps> = ({
  metrics,
  forceLiquidatePct,
  lang,
}) => {
  const isZh = lang === 'zh';
  const pnlPos = metrics.cumulativePnl >= 0;

  const openColor =
    metrics.openingRiskPct >= 75
      ? 'bg-rose-500'
      : metrics.openingRiskPct >= 55
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const liveColor =
    metrics.liveRiskPct >= 85
      ? 'bg-rose-500'
      : metrics.liveRiskPct >= 65
        ? 'bg-amber-400'
        : 'bg-cyan-400';

  return (
    <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      <div className="rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-400">
          {isZh ? '账户净资产' : 'Net Equity'}
        </div>
        <div className="mt-0.5 text-xl font-extrabold tabular-nums text-white">
          {metrics.netEquity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-400">
          {isZh ? '累计净盈亏' : 'Cumulative PnL'}
        </div>
        <div
          className={`mt-0.5 text-xl font-extrabold tabular-nums ${
            pnlPos ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {pnlPos ? '+' : ''}
          {metrics.cumulativePnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-400">
          {isZh ? '可用资金（含1.05安全因子）' : 'Available Margin'}
        </div>
        <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-100">
          {metrics.availableMargin.toLocaleString('en-US', { maximumFractionDigits: 0 })}
        </div>
        <div className="text-[10px] tabular-nums text-slate-500">
          {isZh ? '现金' : 'Cash'}: {metrics.cash.toLocaleString('en-US', { maximumFractionDigits: 0 })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-400">
          {isZh ? '组合 Greeks（实时）' : 'Portfolio Greeks'}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] tabular-nums">
          <span className="text-slate-400">
            Δ <b className="text-slate-100">{metrics.netDelta}</b>
          </span>
          <span className="text-slate-400">
            Θ <b className="text-emerald-300">{metrics.netTheta}</b>
          </span>
          <span className="text-slate-400">
            Γ <b className="text-slate-100">{metrics.netGamma}</b>
          </span>
          <span className="text-slate-400">
            ν <b className="text-amber-300">{metrics.netVega}</b>
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-400">
            {isZh ? '开仓风险度' : 'Opening Risk'}
          </span>
          <span className="text-[10px] text-slate-500">{isZh ? '上限 80%' : 'Cap 80%'}</span>
        </div>
        <div className="mt-0.5 text-lg font-extrabold tabular-nums text-white">
          {metrics.openingRiskPct.toFixed(1)}%
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-200 ${openColor}`}
            style={{ width: `${Math.min(100, metrics.openingRiskPct)}%` }}
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-400">
            {isZh ? '实时风险度' : 'Live Risk'}
          </span>
          <span className="text-[10px] text-rose-400">
            {isZh ? `85%禁开 / ${forceLiquidatePct}%强平` : `85% Block / ${forceLiquidatePct}% Liq`}
          </span>
        </div>
        <div
          className={`mt-0.5 text-lg font-extrabold tabular-nums ${
            metrics.liveRiskPct >= 85 ? 'text-rose-400' : 'text-cyan-300'
          }`}
        >
          {metrics.liveRiskPct.toFixed(1)}%
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-200 ${liveColor}`}
            style={{ width: `${Math.min(100, metrics.liveRiskPct)}%` }}
          />
        </div>
      </div>
    </section>
  );
};
