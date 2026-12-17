import React, { useState } from 'react';
import { CheckCircle2, Download, Send, Trash2, XCircle } from 'lucide-react';
import { BasketPreview, exportFillsCsv } from '../lib/simEngine';
import { BasketLeg, Language, SentinelVerdict, SessionState } from '../lib/types';

interface OrderBasketProps {
  session: SessionState;
  legs: BasketLeg[];
  batchCount: number;
  onChangeBatchCount: (n: number) => void;
  onUpdateLeg: (id: string, patch: Partial<BasketLeg>) => void;
  onRemoveLeg: (id: string) => void;
  onClearLegs: () => void;
  onSubmitOrder: () => void;
  onCloseAllPositions: () => void;
  onCancelPending: () => void;
  preview: BasketPreview;
  sentinel: SentinelVerdict;
  lang: Language;
  orderError: string | null;
}

type BottomTab = 'basket' | 'positions' | 'orders' | 'fills' | 'events';

export const OrderBasket: React.FC<OrderBasketProps> = ({
  session,
  legs,
  batchCount,
  onChangeBatchCount,
  onUpdateLeg,
  onRemoveLeg,
  onClearLegs,
  onSubmitOrder,
  onCloseAllPositions,
  onCancelPending,
  preview,
  sentinel,
  lang,
  orderError,
}) => {
  const [tab, setTab] = useState<BottomTab>('basket');
  const isZh = lang === 'zh';

  const openPositions = Object.values(session.positions).filter((p) => p.netQty !== 0);
  const pendingCount = session.pendingOrders.filter((o) => o.status === 'pending').length;

  const handleExport = () => {
    const csv = exportFillsCsv(session);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `options-arena-fills-${session.scenario.symbol}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-3">
      {/* Tabs & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-900 p-1">
          {(
            [
              ['basket', isZh ? `委托篮 (${legs.length})` : `Order Basket (${legs.length})`],
              ['positions', isZh ? `持仓 (${openPositions.length})` : `Positions (${openPositions.length})`],
              ['orders', isZh ? `挂单 (${pendingCount})` : `Pending (${pendingCount})`],
              ['fills', isZh ? `成交 (${session.fills.length})` : `Fills (${session.fills.length})`],
              ['events', isZh ? '风控日志' : 'Events'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                tab === key ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {openPositions.length > 0 && (
            <button
              type="button"
              onClick={onCloseAllPositions}
              disabled={session.status !== 'active'}
              className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40"
            >
              {isZh ? '全部平仓' : 'Close All'}
            </button>
          )}
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onCancelPending}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white"
            >
              {isZh ? '撤挂单' : 'Cancel Pending'}
            </button>
          )}
          {session.fills.length > 0 && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab 1: Basket */}
      {tab === 'basket' && (
        <div className="mt-2.5 space-y-2.5">
          {openPositions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-500/25 bg-cyan-950/15 px-3 py-1.5 text-[11px] tabular-nums">
              <button
                type="button"
                onClick={() => setTab('positions')}
                className="font-bold text-cyan-300 hover:underline"
              >
                {isZh ? `当前持仓 (${openPositions.length})：` : `Live Positions (${openPositions.length}):`}
              </button>
              {openPositions.map((pos) => {
                const pnl = (pos.lastMarkPrice - pos.avgEntryPrice) * pos.netQty * pos.multiplier;
                return (
                  <span
                    key={pos.contractId}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-[#0B1120] px-2 py-0.5 font-mono"
                  >
                    <span className={pos.netQty > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      {pos.netQty > 0 ? 'L' : 'S'} {Math.abs(pos.netQty)}×
                    </span>
                    <span className="text-slate-200">
                      {pos.expiry === 'front' ? 'M1' : 'M2'} {pos.kind} {pos.strike.toFixed(3)}
                    </span>
                    <span className={pnl >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                      {pnl >= 0 ? '+' : ''}
                      {pnl.toFixed(0)}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
          {legs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B1120] p-4 text-center text-xs text-slate-400">
              {isZh
                ? '请在上方 T 型报价点击“买”或“卖”添加腿（支持单腿、跨式或价差组合）。'
                : 'Click B (Buy) or S (Sell) in the Option Chain above to stage single or multi-leg orders.'}
            </div>
          ) : (
            <>
              <div className="max-h-[155px] overflow-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                      <th className="py-1.5">{isZh ? '到期' : 'Expiry'}</th>
                      <th>{isZh ? '类型' : 'Type'}</th>
                      <th>{isZh ? '行权价' : 'Strike'}</th>
                      <th>{isZh ? '方向' : 'Side'}</th>
                      <th>{isZh ? '开/平' : 'Action'}</th>
                      <th>{isZh ? '每份张数' : 'Lots'}</th>
                      <th>{isZh ? '合计张数' : 'Total'}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {legs.map((leg) => (
                      <tr key={leg.id}>
                        <td className="py-2 text-slate-300">
                          {leg.expiry === 'front' ? (isZh ? '当月' : 'Front') : isZh ? '次月' : 'Next'}
                        </td>
                        <td>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              leg.kind === 'C'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {leg.kind === 'C' ? (isZh ? '认购 C' : 'CALL') : isZh ? '认沽 P' : 'PUT'}
                          </span>
                        </td>
                        <td className="font-mono font-bold text-cyan-300">{leg.strike.toFixed(3)}</td>
                        <td>
                          <select
                            value={leg.side}
                            onChange={(e) =>
                              onUpdateLeg(leg.id, { side: e.target.value as 'buy' | 'sell' })
                            }
                            className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-xs text-white"
                          >
                            <option value="buy">{isZh ? '买' : 'Buy'}</option>
                            <option value="sell">{isZh ? '卖' : 'Sell'}</option>
                          </select>
                        </td>
                        <td>
                          <select
                            value={leg.action}
                            onChange={(e) =>
                              onUpdateLeg(leg.id, { action: e.target.value as 'open' | 'close' })
                            }
                            className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-xs text-white"
                          >
                            <option value="open">{isZh ? '开仓' : 'Open'}</option>
                            <option value="close">{isZh ? '平仓' : 'Close'}</option>
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={leg.qtyPerLot}
                            onChange={(e) =>
                              onUpdateLeg(leg.id, {
                                qtyPerLot: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-14 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-center text-white"
                          />
                        </td>
                        <td className="font-bold text-white">{leg.qtyPerLot * batchCount}</td>
                        <td>
                          <button
                            type="button"
                            onClick={() => onRemoveLeg(leg.id)}
                            className="text-slate-500 hover:text-rose-400"
                            aria-label="Remove leg"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Preview & Submit Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B1120] p-3">
                <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                  <div>
                    <span className="text-slate-400">{isZh ? '净权利金：' : 'Net Premium: '}</span>
                    <b
                      className={
                        preview.netPremiumCashFlow >= 0 ? 'text-emerald-400' : 'text-amber-300'
                      }
                    >
                      {preview.netPremiumCashFlow >= 0 ? '+' : ''}
                      {preview.netPremiumCashFlow.toLocaleString()}
                    </b>
                  </div>
                  <div>
                    <span className="text-slate-400">{isZh ? '预计开仓风险度：' : 'Post Open Risk: '}</span>
                    <b
                      className={
                        preview.postMetrics.openingRiskPct > 80 ? 'text-rose-400' : 'text-cyan-300'
                      }
                    >
                      {preview.postMetrics.openingRiskPct.toFixed(1)}%
                    </b>
                  </div>
                  <div>
                    <span className="text-slate-400">{isZh ? '哨兵评估：' : 'Sentinel: '}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        sentinel.level === 'DANGER'
                          ? 'bg-rose-500/20 text-rose-300'
                          : sentinel.level === 'CAUTION'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {sentinel.level}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-400">{isZh ? '份数' : 'Batch'}</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={batchCount}
                    onChange={(e) => onChangeBatchCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-center text-xs font-bold text-white"
                  />
                  <button
                    type="button"
                    onClick={onClearLegs}
                    className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    {isZh ? '清空' : 'Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={onSubmitOrder}
                    disabled={!preview.valid || session.status !== 'active'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{isZh ? '提交委托' : 'Submit Order'}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {(orderError || preview.error) && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>{orderError || preview.error}</span>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Positions */}
      {tab === 'positions' && (
        <div className="mt-2.5 max-h-[210px] overflow-auto">
          {openPositions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {isZh ? '当前空仓' : 'No open positions.'}
            </p>
          ) : (
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="py-1.5">{isZh ? '合约' : 'Contract'}</th>
                  <th>{isZh ? '持仓方向' : 'Side'}</th>
                  <th>{isZh ? '净张数' : 'Net Qty'}</th>
                  <th>{isZh ? '成本均价' : 'Avg Entry'}</th>
                  <th>{isZh ? '最新价' : 'Mark'}</th>
                  <th>{isZh ? '浮动盈亏' : 'Unrealized PnL'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {openPositions.map((pos) => {
                  const pnl =
                    (pos.lastMarkPrice - pos.avgEntryPrice) * pos.netQty * pos.multiplier;
                  return (
                    <tr key={pos.contractId}>
                      <td className="py-2 font-mono text-slate-200">
                        {pos.expiry === 'front' ? 'M1' : 'M2'} {pos.kind} {pos.strike.toFixed(3)}
                      </td>
                      <td>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            pos.netQty > 0
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {pos.netQty > 0 ? (isZh ? '权利仓 Long' : 'LONG') : isZh ? '义务仓 Short' : 'SHORT'}
                        </span>
                      </td>
                      <td className="font-bold text-white">{Math.abs(pos.netQty)}</td>
                      <td>{pos.avgEntryPrice.toFixed(4)}</td>
                      <td>{pos.lastMarkPrice.toFixed(4)}</td>
                      <td className={`font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {pnl >= 0 ? '+' : ''}
                        {pnl.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 3: Pending Orders */}
      {tab === 'orders' && (
        <div className="mt-2.5 max-h-[210px] space-y-2 overflow-auto">
          {session.pendingOrders.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {isZh ? '暂无委托记录' : 'No orders queued yet.'}
            </p>
          ) : (
            session.pendingOrders
              .slice()
              .reverse()
              .slice(0, 15)
              .map((ord) => (
                <div
                  key={ord.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B1120] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono text-cyan-300">{ord.placedAtClock}</span> ·{' '}
                    {ord.legs.map((l) => `${l.side.toUpperCase()} ${l.qtyPerLot * ord.batchCount}×${l.kind}@${l.strike}`).join(' + ')}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      ord.status === 'filled'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : ord.status === 'cancelled'
                          ? 'bg-slate-700 text-slate-400'
                          : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {ord.status}
                  </span>
                </div>
              ))
          )}
        </div>
      )}

      {/* Tab 4: Fills */}
      {tab === 'fills' && (
        <div className="mt-3 max-h-56 overflow-auto">
          {session.fills.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {isZh ? '尚无成交明细' : 'No fills yet.'}
            </p>
          ) : (
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="py-1.5">{isZh ? '时间' : 'Clock'}</th>
                  <th>{isZh ? '合约' : 'Contract'}</th>
                  <th>{isZh ? '方向' : 'Side'}</th>
                  <th>{isZh ? '张数' : 'Qty'}</th>
                  <th>{isZh ? '成交价' : 'Fill'}</th>
                  <th>{isZh ? '现金流' : 'Cash Flow'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {session.fills.map((f) => (
                  <tr key={f.id}>
                    <td className="py-1.5 font-mono text-slate-300">{f.clock}</td>
                    <td className="font-mono text-slate-200">
                      {f.kind} {f.strike.toFixed(3)}
                    </td>
                    <td className={f.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'}>
                      {f.side.toUpperCase()}
                    </td>
                    <td>{f.qty}</td>
                    <td>{f.fillPrice.toFixed(4)}</td>
                    <td className={f.cashFlow >= 0 ? 'text-emerald-400' : 'text-slate-200'}>
                      {f.cashFlow >= 0 ? '+' : ''}
                      {f.cashFlow.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 5: Events */}
      {tab === 'events' && (
        <div className="mt-3 max-h-56 space-y-2 overflow-auto">
          {session.events.map((ev) => (
            <div
              key={ev.id}
              className="flex items-start gap-2 rounded-xl border border-slate-800/80 bg-[#0B1120] px-3 py-2 text-xs"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <div>
                <div className="font-semibold text-slate-200">
                  <span className="font-mono text-cyan-300">{ev.clock}</span> · {ev.title}
                </div>
                <p className="text-[11px] text-slate-400">{ev.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
