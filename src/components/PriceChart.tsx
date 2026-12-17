import React, { useMemo, useState } from 'react';
import { Language, SessionState } from '../lib/types';

interface PriceChartProps {
  session: SessionState;
  lang: Language;
}

type ChartMode = 'minute' | 'intraday' | 'daily' | 'ivDaily' | 'equity';
type MinutePeriod = 1 | 5 | 10 | 15 | 30 | 60;

interface ChartPoint {
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  iv?: number;
}

export const PriceChart: React.FC<PriceChartProps> = ({ session, lang }) => {
  const [mode, setMode] = useState<ChartMode>('minute');
  const [minutePeriod, setMinutePeriod] = useState<MinutePeriod>(1);
  const [showIvOverlay, setShowIvOverlay] = useState(true);
  const [bareK, setBareK] = useState(false);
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

  const minuteCandles: ChartPoint[] = useMemo(() => {
    const out: ChartPoint[] = [];
    for (let i = 0; i < revealedBars.length; i += minutePeriod) {
      const slice = revealedBars.slice(i, i + minutePeriod);
      const last = slice[slice.length - 1];
      out.push({
        label: slice[0].clock,
        open: slice[0].open,
        high: Math.max(...slice.map((b) => b.high)),
        low: Math.min(...slice.map((b) => b.low)),
        close: last.close,
        iv: last.ivBase * 100,
      });
    }
    return out;
  }, [revealedBars, minutePeriod]);

  const width = 680;
  const height = 248;
  const padLeft = 46;
  const padRight = 50;
  const padTop = 14;
  const padBottom = 22;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const renderData: ChartPoint[] = useMemo(() => {
    if (mode === 'daily') {
      return session.scenario.dailyLookback.map((d, idx) => ({
        label: session.settings.hideDates ? `D-${session.scenario.dailyLookback.length - idx}` : d.realDate,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        iv: d.ivClose * 100,
      }));
    }
    if (mode === 'ivDaily') {
      const history: ChartPoint[] = session.scenario.dailyLookback.map((d, idx) => ({
        label: session.settings.hideDates ? `D-${session.scenario.dailyLookback.length - idx}` : d.realDate,
        open: d.ivOpen * 100,
        high: d.ivHigh * 100,
        low: d.ivLow * 100,
        close: d.ivClose * 100,
        iv: d.ivClose * 100,
      }));
      const ivs = revealedBars.map((b) => b.ivBase * 100);
      history.push({
        label: isZh ? '今日实时' : 'Live',
        open: ivs[0],
        high: Math.max(...ivs),
        low: Math.min(...ivs),
        close: ivs[ivs.length - 1],
        iv: ivs[ivs.length - 1],
      });
      return history;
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
    if (mode === 'intraday') {
      return revealedBars.map((b) => ({
        label: b.clock,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        iv: b.ivBase * 100,
      }));
    }
    return minuteCandles;
  }, [
    mode,
    session.scenario.dailyLookback,
    session.settings.hideDates,
    session.curve,
    revealedBars,
    minuteCandles,
    isZh,
  ]);

  const { minVal, maxVal, ivMin, ivMax } = useMemo(() => {
    if (renderData.length === 0) return { minVal: 0, maxVal: 1, ivMin: 15, ivMax: 35 };
    let lo = Math.min(...renderData.map((d) => d.low));
    let hi = Math.max(...renderData.map((d) => d.high));
    if (mode === 'minute' || mode === 'intraday') {
      lo = Math.min(lo, session.scenario.prevClose);
      hi = Math.max(hi, session.scenario.prevClose);
    }
    const pad = Math.max((hi - lo) * 0.12, mode === 'ivDaily' ? 0.6 : hi * 0.004 || 1);

    const ivVals = renderData.map((d) => d.iv).filter((v): v is number => v !== undefined);
    const iLo = ivVals.length ? Math.min(...ivVals) : 18;
    const iHi = ivVals.length ? Math.max(...ivVals) : 30;
    const iPad = Math.max((iHi - iLo) * 0.2, 1.0);

    return {
      minVal: lo - pad,
      maxVal: hi + pad,
      ivMin: Math.max(5, iLo - iPad),
      ivMax: iHi + iPad,
    };
  }, [renderData, mode, session.scenario.prevClose]);

  const yOf = (val: number) => {
    const ratio = (val - minVal) / Math.max(maxVal - minVal, 1e-6);
    return padTop + innerH - ratio * innerH;
  };

  const ivYOf = (ivPct: number) => {
    const ratio = (ivPct - ivMin) / Math.max(ivMax - ivMin, 1e-6);
    return padTop + innerH - ratio * innerH;
  };

  const xOf = (idx: number) => {
    if (renderData.length <= 1) return padLeft + innerW / 2;
    return padLeft + (idx / (renderData.length - 1)) * innerW;
  };

  const activePoint =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < renderData.length
      ? renderData[hoverIdx]
      : renderData[renderData.length - 1];

  const isCandleMode = mode === 'minute' || mode === 'daily' || mode === 'ivDaily';
  const showOverlay = showIvOverlay && (mode === 'minute' || mode === 'intraday') && renderData.length > 0;
  const linePoints = renderData.map((d, idx) => `${xOf(idx)},${yOf(d.close)}`).join(' ');
  const ivPoints = showOverlay
    ? renderData.map((d, idx) => `${xOf(idx)},${ivYOf(d.iv ?? currentBar.ivBase * 100)}`).join(' ')
    : '';

  const valueDigits = mode === 'equity' ? 0 : mode === 'ivDaily' ? 1 : 3;
  const valueSuffix = mode === 'ivDaily' ? '%' : '';

  const timeTicks = useMemo(() => {
    if (renderData.length === 0) return [];
    if (renderData.length <= 3) {
      return renderData.map((d, idx) => ({ idx, label: d.label }));
    }
    const indices = [
      0,
      Math.floor((renderData.length - 1) * 0.33),
      Math.floor((renderData.length - 1) * 0.66),
      renderData.length - 1,
    ];
    return Array.from(new Set(indices)).map((idx) => ({ idx, label: renderData[idx].label }));
  }, [renderData]);

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-800 bg-[#111827] p-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="text-sm font-bold text-white">
            {isZh ? session.scenario.symbolNameZh : session.scenario.symbolNameEn}
          </h2>
          <span className="font-mono text-base font-extrabold tabular-nums text-white">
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
            IV <b className="text-amber-300">{(currentBar.ivBase * 100).toFixed(1)}%</b>
          </span>
        </div>

        {/* Mode & Period Toolbar */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setMode('minute')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              mode === 'minute' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? `${minutePeriod}分K` : `${minutePeriod}m K`}
          </button>
          <select
            value={minutePeriod}
            onChange={(e) => {
              setMinutePeriod(Number(e.target.value) as MinutePeriod);
              setMode('minute');
            }}
            aria-label={isZh ? '分钟K线周期' : 'Minute bar period'}
            className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-slate-200 focus:outline-none"
          >
            <option value={1}>1m</option>
            <option value={5}>5m</option>
            <option value={10}>10m</option>
            <option value={15}>15m</option>
            <option value={30}>30m</option>
            <option value={60}>60m</option>
          </select>

          <button
            type="button"
            onClick={() => setMode('intraday')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              mode === 'intraday' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? '分时线' : 'Intraday'}
          </button>
          <button
            type="button"
            onClick={() => setMode('daily')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              mode === 'daily' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? '日K' : 'Daily'}
          </button>
          <button
            type="button"
            onClick={() => setMode('ivDaily')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              mode === 'ivDaily' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? '波动率日K' : 'IV K'}
          </button>
          <button
            type="button"
            onClick={() => setMode('equity')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              mode === 'equity' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? '净值' : 'Equity'}
          </button>

          {(mode === 'minute' || mode === 'intraday') && (
            <button
              type="button"
              onClick={() => setShowIvOverlay((v) => !v)}
              aria-pressed={showIvOverlay}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                showIvOverlay
                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isZh ? '+隐波' : '+IV'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setBareK((v) => !v)}
            aria-pressed={bareK}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              bareK
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isZh ? '裸K' : 'Bare'}
          </button>
        </div>
      </div>

      {/* Hover Readout */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between text-[11px] tabular-nums text-slate-400">
        {activePoint ? (
          <span>
            <b className="text-slate-200">{activePoint.label}</b> · O:{' '}
            {activePoint.open.toFixed(valueDigits)}
            {valueSuffix} · H: {activePoint.high.toFixed(valueDigits)}
            {valueSuffix} · L: {activePoint.low.toFixed(valueDigits)}
            {valueSuffix} · C:{' '}
            <b className="text-cyan-300">
              {activePoint.close.toFixed(valueDigits)}
              {valueSuffix}
            </b>
            {activePoint.iv !== undefined && mode !== 'ivDaily' && (
              <>
                {' '}
                · <span className="text-amber-300">IV {activePoint.iv.toFixed(1)}%</span>
              </>
            )}
          </span>
        ) : (
          <span>-</span>
        )}
        <span>
          {isZh
            ? `已揭晓 ${revealedBars.length}/240 分`
            : `${revealedBars.length}/240m revealed`}
        </span>
      </div>

      <div className="mt-1.5 flex-1 overflow-hidden rounded-xl border border-slate-800/80 bg-[#0B1120]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[248px] w-full select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const ratio = Math.max(0, Math.min(1, (relX - padLeft) / innerW));
            const idx = Math.round(ratio * Math.max(0, renderData.length - 1));
            setHoverIdx(idx);
          }}
        >
          {/* Horizontal grid lines & dual axis labels */}
          {!bareK &&
            [0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padTop + t * innerH;
              const val = maxVal - t * (maxVal - minVal);
              const pct = ((val - session.scenario.prevClose) / session.scenario.prevClose) * 100;
              return (
                <g key={t}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#1E293B"
                    strokeDasharray="3 3"
                  />
                  {(mode === 'minute' || mode === 'intraday') && (
                    <text
                      x={padLeft - 4}
                      y={y + 3}
                      textAnchor="end"
                      fill={pct >= 0 ? '#10B981' : '#F43F5E'}
                      fontSize="8.5"
                    >
                      {pct >= 0 ? '+' : ''}
                      {pct.toFixed(1)}%
                    </text>
                  )}
                  <text x={width - padRight + 4} y={y + 3} fill="#64748B" fontSize="9">
                    {val.toFixed(valueDigits)}
                    {valueSuffix}
                  </text>
                </g>
              );
            })}

          {/* Previous close reference line */}
          {!bareK && (mode === 'minute' || mode === 'intraday') && (
            <line
              x1={padLeft}
              y1={yOf(session.scenario.prevClose)}
              x2={width - padRight}
              y2={yOf(session.scenario.prevClose)}
              stroke="#64748B"
              strokeDasharray="5 4"
            />
          )}

          {/* Candles or Line */}
          {isCandleMode ? (
            renderData.map((c, idx) => {
              const cx = xOf(idx);
              const bw = Math.max(2.5, Math.min(12, innerW / Math.max(renderData.length, 16) - 1.5));
              const up = c.close >= c.open;
              const color = up ? '#10B981' : '#F43F5E';
              const top = yOf(Math.max(c.open, c.close));
              const bot = yOf(Math.min(c.open, c.close));
              return (
                <g key={idx}>
                  <line x1={cx} y1={yOf(c.high)} x2={cx} y2={yOf(c.low)} stroke={color} strokeWidth="1.1" />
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

          {/* Optional Intraday ATM IV Overlay */}
          {showOverlay && (
            <polyline
              fill="none"
              stroke="#F59E0B"
              strokeWidth="1.5"
              strokeDasharray="4 2"
              opacity="0.9"
              points={ivPoints}
            />
          )}

          {/* Bottom Time Labels */}
          {!bareK &&
            timeTicks.map((tick) => (
              <text
                key={tick.idx}
                x={xOf(tick.idx)}
                y={height - 6}
                textAnchor="middle"
                fill="#64748B"
                fontSize="9"
              >
                {tick.label}
              </text>
            ))}

          {/* Hover vertical line */}
          {hoverIdx !== null && renderData[hoverIdx] && (
            <line
              x1={xOf(hoverIdx)}
              y1={padTop}
              x2={xOf(hoverIdx)}
              y2={height - padBottom}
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
