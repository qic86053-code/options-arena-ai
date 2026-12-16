import React, { useMemo, useState } from 'react';
import { Language, SessionState } from '../lib/types';

interface PriceChartProps {
  session: SessionState;
  lang: Language;
}

type ChartMode = 'candles5m' | 'line1m' | 'daily' | 'equity';

interface CandlePoint {
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export const PriceChart: React.FC<PriceChartProps> = ({ session, lang }) => {
  const [mode, setMode] = useState<ChartMode>('candles5m');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const isZh = lang === 'zh';

  // Only expose bars <= currentIndex (zero look-ahead)
  const revealedBars = useMemo(
    () => session.scenario.intradayBars.slice(0, session.currentIndex + 1),
    [session.scenario.intradayBars, session.currentIndex]
  );

  const currentBar = revealedBars[revealedBars.length - 1];
  const dayChgPct =
    Math.round(((currentBar.close - session.scenario.prevClose) / session.scenario.prevClose) * 10000) /
    100;

  const candles5m: CandlePoint[] = useMemo(() => {
    const out: CandlePoint[] = [];
    for (let i = 0; i < revealedBars.length; i += 5) {
      const slice = revealedBars.slice(i, i + 5);
      out.push({
        label: slice[0].clock,
        open: slice[0].open,
        high: Math.max(...slice.map((b) => b.high)),
        low: Math.min(...slice.map((b) => b.low)),
        close: slice[slice.length - 1].close,
      });
    }
    return out;
  }, [revealedBars]);

  const width = 760;
  const height = 220;
  const padX = 48;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const renderData = useMemo(() => {
    if (mode === 'daily') {
      return session.scenario.dailyLookback.map((d, idx) => ({
        label: session.settings.hideDates ? `D-${session.scenario.dailyLookback.length - idx}` : d.realDate,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
      }));
    }
    if (mode === 'equity') {
      return session.curve.map((pt) => ({
        label: pt.clock,
        open: pt.equity,
        high: pt.equity,
        low: pt.equity,
        close: pt.equity,
      }));
    }
    if (mode === 'line1m') {
      return revealedBars.map((b) => ({
        label: b.clock,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }));
    }
    return candles5m;
  }, [mode, session.scenario.dailyLookback, session.settings.hideDates, session.curve, revealedBars, candles5m]);

  const { minVal, maxVal } = useMemo(() => {
    if (renderData.length === 0) return { minVal: 0, maxVal: 1 };
    let lo = Math.min(...renderData.map((d) => d.low));
    let hi = Math.max(...renderData.map((d) => d.high));
    if (mode !== 'daily' && mode !== 'equity') {
      lo = Math.min(lo, session.scenario.prevClose);
      hi = Math.max(hi, session.scenario.prevClose);
    }
    const pad = Math.max((hi - lo) * 0.12, hi * 0.004 || 1);
    return { minVal: lo - pad, maxVal: hi + pad };
  }, [renderData, mode, session.scenario.prevClose]);

  const yOf = (val: number) => {
    const ratio = (val - minVal) / Math.max(maxVal - minVal, 1e-6);
    return padY + innerH - ratio * innerH;
  };

  const xOf = (idx: number) => {
    if (renderData.length <= 1) return padX + innerW / 2;
    return padX + (idx / (renderData.length - 1)) * innerW;
  };

  const activePoint =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < renderData.length
      ? renderData[hoverIdx]
      : renderData[renderData.length - 1];

  const isCandleMode = mode === 'candles5m' || mode === 'daily';

  const linePoints = renderData.map((d, idx) => `${xOf(idx)},${yOf(d.close)}`).join(' ');

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-sm font-bold text-white">
            {isZh ? session.scenario.symbolNameZh : session.scenario.symbolNameEn}
          </h2>
          <span className="font-mono text-lg font-extrabold tabular-nums text-white">
            {currentBar.close.toFixed(3)}
          </span>
          <span
            className={`text-xs font-bold tabular-nums ${
              dayChgPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {dayChgPct >= 0 ? '+' : ''}
            {dayChgPct.toFixed(2)}%
          </span>
          <span className="text-[11px] tabular-nums text-slate-400">
            ATM IV: <b className="text-amber-300">{(currentBar.ivBase * 100).toFixed(1)}%</b>
          </span>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-900 p-1">
          {(
            [
              ['candles5m', isZh ? '5分钟K' : '5m Candles'],
              ['line1m', isZh ? '分时线' : '1m Tape'],
              ['daily', isZh ? '30日K线' : '30D Daily'],
              ['equity', isZh ? '账户净值' : 'Equity Curve'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                mode === key
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Hover Readout */}
      <div className="mt-2 flex flex-wrap items-center justify-between text-[11px] tabular-nums text-slate-400">
        {activePoint ? (
          <span>
            <b className="text-slate-200">{activePoint.label}</b> · O:{' '}
            {activePoint.open.toFixed(mode === 'equity' ? 0 : 3)} · H:{' '}
            {activePoint.high.toFixed(mode === 'equity' ? 0 : 3)} · L:{' '}
            {activePoint.low.toFixed(mode === 'equity' ? 0 : 3)} · C:{' '}
            <b className="text-cyan-300">{activePoint.close.toFixed(mode === 'equity' ? 0 : 3)}</b>
          </span>
        ) : (
          <span>-</span>
        )}
        <span>
          {isZh ? `仅展示已揭晓行情 (${revealedBars.length}/240 分钟)` : `Revealed bars only (${revealedBars.length}/240m · zero look-ahead)`}
        </span>
      </div>

      <div className="mt-2 overflow-hidden rounded-xl border border-slate-800/80 bg-[#0B1120]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const ratio = Math.max(0, Math.min(1, (relX - padX) / innerW));
            const idx = Math.round(ratio * Math.max(0, renderData.length - 1));
            setHoverIdx(idx);
          }}
        >
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padY + t * innerH;
            const val = maxVal - t * (maxVal - minVal);
            return (
              <g key={t}>
                <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#1E293B" strokeDasharray="3 3" />
                <text x={width - padX + 5} y={y + 3} fill="#64748B" fontSize="9">
                  {val.toFixed(mode === 'equity' ? 0 : 3)}
                </text>
              </g>
            );
          })}

          {/* Previous close reference line */}
          {mode !== 'daily' && mode !== 'equity' && (
            <line
              x1={padX}
              y1={yOf(session.scenario.prevClose)}
              x2={width - padX}
              y2={yOf(session.scenario.prevClose)}
              stroke="#64748B"
              strokeDasharray="5 4"
            />
          )}

          {/* Candles or Line */}
          {isCandleMode ? (
            renderData.map((c, idx) => {
              const cx = xOf(idx);
              const bw = Math.max(4, Math.min(14, innerW / Math.max(renderData.length, 12) - 2));
              const up = c.close >= c.open;
              const color = up ? '#10B981' : '#F43F5E';
              const top = yOf(Math.max(c.open, c.close));
              const bot = yOf(Math.min(c.open, c.close));
              return (
                <g key={idx}>
                  <line x1={cx} y1={yOf(c.high)} x2={cx} y2={yOf(c.low)} stroke={color} strokeWidth="1.2" />
                  <rect
                    x={cx - bw / 2}
                    y={top}
                    width={bw}
                    height={Math.max(2, bot - top)}
                    fill={color}
                    rx="1"
                  />
                </g>
              );
            })
          ) : (
            <polyline
              fill="none"
              stroke={mode === 'equity' ? '#10B981' : '#06B6D4'}
              strokeWidth="2"
              points={linePoints}
            />
          )}

          {/* Hover vertical line */}
          {hoverIdx !== null && renderData[hoverIdx] && (
            <line
              x1={xOf(hoverIdx)}
              y1={padY}
              x2={xOf(hoverIdx)}
              y2={height - padY}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}
        </svg>
      </div>
    </section>
  );
};
