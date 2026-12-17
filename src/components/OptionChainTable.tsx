import React from 'react';
import { ExpiryBucket, Language, OptionQuote, OrderSide } from '../lib/types';

interface OptionChainTableProps {
  quotes: OptionQuote[];
  spot: number;
  expiry: ExpiryBucket;
  onChangeExpiry: (e: ExpiryBucket) => void;
  onPickLeg: (quote: OptionQuote, side: OrderSide) => void;
  lang: Language;
}

export const OptionChainTable: React.FC<OptionChainTableProps> = ({
  quotes,
  spot,
  expiry,
  onChangeExpiry,
  onPickLeg,
  lang,
}) => {
  const isZh = lang === 'zh';
  const filtered = quotes.filter((q) => q.expiry === expiry);
  const strikes = Array.from(new Set(filtered.map((q) => q.strike))).sort((a, b) => a - b);
  const byKey = new Map(filtered.map((q) => [`${q.strike}_${q.kind}`, q]));
  const frontDte = quotes.find((q) => q.expiry === 'front')?.dte ?? 0;
  const nextDte = quotes.find((q) => q.expiry === 'next')?.dte ?? 0;

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-800 bg-[#111827] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-white">
            {isZh ? '期权 T 型报价' : 'Options T-Quote Chain'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {isZh
              ? '点选 买/卖 加入下方多腿委托篮 · 按下一分钟成交'
              : 'Click B / S to stage legs below · Next-minute fills'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => onChangeExpiry('front')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              expiry === 'front' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? `当月 (${frontDte}天)` : `Front (${frontDte} DTE)`}
          </button>
          <button
            type="button"
            onClick={() => onChangeExpiry('next')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              expiry === 'next' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? `次月 (${nextDte}天)` : `Next (${nextDte} DTE)`}
          </button>
        </div>
      </div>

      <div className="mt-2 max-h-[282px] flex-1 overflow-auto rounded-xl border border-slate-800/80 bg-[#0B1120]">
        <table className="w-full min-w-[540px] border-collapse text-center text-[11px] tabular-nums">
          <thead className="sticky top-0 z-10 bg-[#111827]">
            <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider">
              <th colSpan={6} className="bg-emerald-950/35 py-1 font-bold text-emerald-300">
                {isZh ? '认购 CALL' : 'CALL'}
              </th>
              <th className="bg-slate-900 py-1 font-bold text-cyan-300">
                {isZh ? '行权价' : 'Strike'}
              </th>
              <th colSpan={6} className="bg-rose-950/35 py-1 font-bold text-rose-300">
                {isZh ? '认沽 PUT' : 'PUT'}
              </th>
            </tr>
            <tr className="border-b border-slate-800 text-[10px] text-slate-400">
              <th className="px-1 py-1">{isZh ? '保证金' : 'Mgn'}</th>
              <th className="px-1">IV</th>
              <th className="px-1">Δ</th>
              <th className="px-1">{isZh ? '涨跌%' : 'Chg%'}</th>
              <th className="px-1">{isZh ? '现价' : 'Price'}</th>
              <th className="px-1">{isZh ? '下单' : 'Pick'}</th>
              <th className="bg-slate-900/80 px-1.5">K</th>
              <th className="px-1">{isZh ? '下单' : 'Pick'}</th>
              <th className="px-1">{isZh ? '现价' : 'Price'}</th>
              <th className="px-1">{isZh ? '涨跌%' : 'Chg%'}</th>
              <th className="px-1">Δ</th>
              <th className="px-1">IV</th>
              <th className="px-1">{isZh ? '保证金' : 'Mgn'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {strikes.map((strike) => {
              const c = byKey.get(`${strike}_C`);
              const p = byKey.get(`${strike}_P`);
              const isAtm = Math.abs(strike - spot) <= (spot >= 4 ? 0.06 : 0.03);
              if (!c || !p) return null;

              return (
                <tr
                  key={strike}
                  className={`transition hover:bg-slate-800/50 ${isAtm ? 'bg-cyan-950/25' : ''}`}
                >
                  <td className="px-1 py-1 text-slate-400">{Math.round(c.openMarginPerLot)}</td>
                  <td className="px-1 text-slate-400">{(c.iv * 100).toFixed(1)}%</td>
                  <td className="px-1 text-slate-300">{c.delta.toFixed(2)}</td>
                  <td className={`px-1 ${c.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {c.changePct >= 0 ? '+' : ''}
                    {c.changePct.toFixed(1)}%
                  </td>
                  <td className="px-1 font-bold text-white">{c.price.toFixed(4)}</td>
                  <td className="px-1">
                    <div className="inline-flex gap-0.5">
                      <button
                        type="button"
                        onClick={() => onPickLeg(c, 'buy')}
                        className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950"
                      >
                        {isZh ? '买' : 'B'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onPickLeg(c, 'sell')}
                        className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-500 hover:text-white"
                      >
                        {isZh ? '卖' : 'S'}
                      </button>
                    </div>
                  </td>

                  <td className="bg-slate-900/75 px-1.5 font-mono text-[11px] font-extrabold text-cyan-300">
                    <div>{strike.toFixed(3)}</div>
                    {isAtm && (
                      <div className="text-[8px] font-bold leading-none text-amber-300">ATM</div>
                    )}
                  </td>

                  <td className="px-1">
                    <div className="inline-flex gap-0.5">
                      <button
                        type="button"
                        onClick={() => onPickLeg(p, 'buy')}
                        className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950"
                      >
                        {isZh ? '买' : 'B'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onPickLeg(p, 'sell')}
                        className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-500 hover:text-white"
                      >
                        {isZh ? '卖' : 'S'}
                      </button>
                    </div>
                  </td>
                  <td className="px-1 font-bold text-white">{p.price.toFixed(4)}</td>
                  <td className={`px-1 ${p.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {p.changePct >= 0 ? '+' : ''}
                    {p.changePct.toFixed(1)}%
                  </td>
                  <td className="px-1 text-slate-300">{p.delta.toFixed(2)}</td>
                  <td className="px-1 text-slate-400">{(p.iv * 100).toFixed(1)}%</td>
                  <td className="px-1 text-slate-400">{Math.round(p.openMarginPerLot)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
