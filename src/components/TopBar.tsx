import React from 'react';
import {
  Activity,
  Bot,
  Eye,
  EyeOff,
  Languages,
  Pause,
  Play,
  PlusCircle,
  SkipForward,
} from 'lucide-react';
import { AiSettings, Language, PlaybackSpeed, SessionState } from '../lib/types';

interface TopBarProps {
  session: SessionState;
  lang: Language;
  speed: PlaybackSpeed;
  onChangeSpeed: (s: PlaybackSpeed) => void;
  onTogglePlay: () => void;
  onStepMinute: () => void;
  onToggleHideDates: () => void;
  onOpenSetup: () => void;
  onOpenAiSettings: () => void;
  onToggleLang: () => void;
  aiSettings: AiSettings;
}

export const TopBar: React.FC<TopBarProps> = ({
  session,
  lang,
  speed,
  onChangeSpeed,
  onTogglePlay,
  onStepMinute,
  onToggleHideDates,
  onOpenSetup,
  onOpenAiSettings,
  onToggleLang,
  aiSettings,
}) => {
  const isZh = lang === 'zh';
  const currentBar = session.scenario.intradayBars[session.currentIndex];
  const isLlmActive = aiSettings.mode === 'llm' && Boolean(aiSettings.apiKey.trim());

  const statusLabel =
    session.status === 'active'
      ? session.playing
        ? isZh
          ? '回放中'
          : 'Playing'
        : isZh
          ? '已暂停'
          : 'Paused'
      : session.status === 'paused_1455'
        ? isZh
          ? '14:55 尾盘决策'
          : '14:55 EOD Pause'
        : session.status === 'liquidated'
          ? isZh
            ? '触发强平'
            : 'Liquidated'
          : session.status === 'loss_stopped'
            ? isZh
              ? '止损结束'
              : 'Loss Stopped'
            : isZh
              ? '收盘结束'
              : 'Closed';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0F172A]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Left: Brand & Scenario Badge */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/40">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white">
                  OptionsArena AI
                </span>
                <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300 ring-1 ring-cyan-500/30">
                  {session.scenario.symbol}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {isZh ? session.scenario.titleZh : session.scenario.titleEn}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleHideDates}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-600 hover:text-white"
            title={isZh ? '切换盲练隐藏日期' : 'Toggle blind-test hidden dates'}
          >
            {session.settings.hideDates ? (
              <EyeOff className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Eye className="h-3.5 w-3.5 text-cyan-400" />
            )}
            <span>
              {session.settings.hideDates
                ? isZh
                  ? '盲练模式 (日期隐藏)'
                  : 'Blind Mode'
                : session.scenario.realDateLabel}
            </span>
          </button>
        </div>

        {/* Center: Playback Controls */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
          <span className="font-mono text-lg font-extrabold tabular-nums text-cyan-300">
            {currentBar.clock}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              session.status === 'liquidated' || session.status === 'loss_stopped'
                ? 'bg-rose-500/20 text-rose-300'
                : session.status === 'paused_1455'
                  ? 'bg-amber-500/20 text-amber-300'
                  : session.playing
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-300'
            }`}
          >
            {statusLabel}
          </span>

          <div className="mx-1 h-4 w-px bg-slate-700" />

          <select
            value={speed}
            onChange={(e) => onChangeSpeed(Number(e.target.value) as PlaybackSpeed)}
            aria-label={isZh ? '全天回放时长' : 'Full-day replay duration'}
            className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-200 focus:outline-none"
          >
            <option value={20}>{isZh ? '全天20分钟 (5秒/分)' : '20m/Day (5s/bar)'}</option>
            <option value={30}>{isZh ? '全天30分钟 (7.5秒/分)' : '30m/Day (7.5s/bar)'}</option>
            <option value={60}>{isZh ? '全天1小时 (15秒/分)' : '1h/Day (15s/bar)'}</option>
            <option value={120}>{isZh ? '全天2小时 (30秒/分)' : '2h/Day (30s/bar)'}</option>
            <option value={240}>{isZh ? '原速4小时 (60秒/分)' : '4h Real-Time (60s/bar)'}</option>
          </select>

          <button
            type="button"
            onClick={onStepMinute}
            disabled={session.status !== 'active'}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>{isZh ? '+1分' : '+1m'}</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={session.status !== 'active'}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold text-slate-950 transition disabled:opacity-40 ${
              session.playing
                ? 'bg-amber-400 hover:bg-amber-300'
                : 'bg-cyan-400 hover:bg-cyan-300'
            }`}
          >
            {session.playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{session.playing ? (isZh ? '暂停' : 'Pause') : isZh ? '开始回放' : 'Play'}</span>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSetup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-500/50 hover:text-white"
          >
            <PlusCircle className="h-3.5 w-3.5 text-cyan-400" />
            <span>{isZh ? '新开一局 / 选关卡' : 'New Session'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAiSettings}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition ${
              isLlmActive
                ? 'bg-indigo-500/20 text-indigo-200 ring-indigo-400/50'
                : 'bg-slate-800 text-slate-300 ring-slate-700 hover:text-white'
            }`}
          >
            <Bot className="h-3.5 w-3.5 text-indigo-400" />
            <span>
              {isLlmActive
                ? `LLM: ${aiSettings.provider.toUpperCase()}`
                : isZh
                  ? 'Agent 设置'
                  : 'AI Agents'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <Languages className="h-3.5 w-3.5 text-cyan-400" />
            <span>{isZh ? 'EN' : '中文'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
