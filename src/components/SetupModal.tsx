import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SCENARIOS } from '../lib/scenarios';
import { BrokerId, GameSettings, Language, PlaybackSpeed } from '../lib/types';

interface SetupModalProps {
  open: boolean;
  onClose: () => void;
  settings: GameSettings;
  onStartNew: (next: GameSettings) => void;
  lang: Language;
}

export const SetupModal: React.FC<SetupModalProps> = ({
  open,
  onClose,
  settings,
  onStartNew,
  lang,
}) => {
  const [draft, setDraft] = useState<GameSettings>(settings);
  const isZh = lang === 'zh';

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">
              {isZh ? '开始新的一局 · 选择行情关卡与风控参数' : 'New Training Session · Select Regime & Risk Rules'}
            </h2>
            <p className="text-xs text-slate-400">
              {isZh
                ? '使用无版权合规仿真数据，完整还原券商双套保证金与滑点摩擦。'
                : 'Uses copyright-free synthetic intraday chains with realistic broker margin & friction.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scenario Cards */}
        <div className="mt-4 space-y-2">
          {SCENARIOS.map((sc) => {
            const active = draft.scenarioId === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    scenarioId: sc.id,
                    hideDates: sc.id === 'blind_random' ? true : draft.hideDates,
                  })
                }
                className={`w-full rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-cyan-500 bg-cyan-950/30'
                    : 'border-slate-800 bg-[#0B1120] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    {sc.symbol} · {isZh ? sc.titleZh : sc.titleEn}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                    {isZh ? sc.tagZh : sc.tagEn}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {isZh ? sc.descriptionZh : sc.descriptionEn}
                </p>
              </button>
            );
          })}
        </div>

        {/* Numeric Settings */}
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
          <label className="block text-slate-300">
            {isZh ? '初始本金' : 'Initial Capital'}
            <input
              type="number"
              min={10000}
              max={10000000}
              value={draft.capital}
              onChange={(e) => setDraft({ ...draft, capital: Math.max(10000, Number(e.target.value) || 100000) })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-2.5 py-1.5 text-white"
            />
          </label>

          <label className="block text-slate-300">
            {isZh ? '往返滑点（元/张）' : 'Round-Trip Slippage'}
            <input
              type="number"
              min={0}
              max={200}
              value={draft.slippagePerLot}
              onChange={(e) => setDraft({ ...draft, slippagePerLot: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-2.5 py-1.5 text-white"
            />
          </label>

          <label className="block text-slate-300">
            {isZh ? '券商保证金口径' : 'Broker Margin Tier'}
            <select
              value={draft.broker}
              onChange={(e) => setDraft({ ...draft, broker: e.target.value as BrokerId })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-2.5 py-1.5 text-white"
            >
              <option value="guojin">{isZh ? '国金（近月卖沽 1.6x）' : 'Guojin (1.6x Near Put)'}</option>
              <option value="galaxy">{isZh ? '银河（E-2 1.4x）' : 'Galaxy (1.4x E-2)'}</option>
            </select>
          </label>

          <label className="block text-slate-300">
            {isZh ? '实时风险强平线 (%)' : 'Forced Liq. (%)'}
            <input
              type="number"
              min={50}
              max={150}
              value={draft.forceLiquidatePct}
              onChange={(e) => setDraft({ ...draft, forceLiquidatePct: Math.max(50, Number(e.target.value) || 95) })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-2.5 py-1.5 text-white"
            />
          </label>

          <label className="block text-slate-300">
            {isZh ? '本金止损线 (%)' : 'Max Loss Stop (%)'}
            <input
              type="number"
              min={5}
              max={100}
              value={draft.lossLimitPct}
              onChange={(e) => setDraft({ ...draft, lossLimitPct: Math.max(5, Number(e.target.value) || 50) })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-2.5 py-1.5 text-white"
            />
          </label>

          <label className="block text-slate-300">
            {isZh ? '盲练隐藏标签' : 'Hide Regime Label'}
            <select
              value={String(draft.hideDates)}
              onChange={(e) => setDraft({ ...draft, hideDates: e.target.value === 'true' })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-2.5 py-1.5 text-white"
            >
              <option value="true">{isZh ? '隐藏（盲测）' : 'Hidden (Blind)'}</option>
              <option value="false">{isZh ? '显示（教学）' : 'Visible'}</option>
            </select>
          </label>

          <label className="block text-slate-300">
            {isZh ? '全天回放时长' : 'Full-Day Replay'}
            <select
              value={draft.dayMinutes}
              onChange={(e) => setDraft({ ...draft, dayMinutes: Number(e.target.value) as PlaybackSpeed })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-2.5 py-1.5 text-white"
            >
              <option value={20}>{isZh ? '全天20分钟 (5秒/分)' : '20m/Day (5s/bar)'}</option>
              <option value={30}>{isZh ? '全天30分钟 (7.5秒/分)' : '30m/Day (7.5s/bar)'}</option>
              <option value={60}>{isZh ? '全天1小时 (15秒/分)' : '1h/Day (15s/bar)'}</option>
              <option value={120}>{isZh ? '全天2小时 (30秒/分)' : '2h/Day (30s/bar)'}</option>
              <option value={240}>{isZh ? '原速4小时 (60秒/分)' : '4h Real-Time (60s/bar)'}</option>
            </select>
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            {isZh ? '取消' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              onStartNew(draft);
              onClose();
            }}
            className="rounded-lg bg-cyan-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            {isZh ? '立即开局' : 'Launch Session'}
          </button>
        </div>
      </div>
    </div>
  );
};
