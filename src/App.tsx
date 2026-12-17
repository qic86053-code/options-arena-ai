import { useEffect, useMemo, useState } from 'react';
import { AccountStrip } from './components/AccountStrip';
import { AgentCoPilotPanel } from './components/AgentCoPilotPanel';
import { AiSettingsModal } from './components/AiSettingsModal';
import { OptionChainTable } from './components/OptionChainTable';
import { OrderBasket } from './components/OrderBasket';
import { PriceChart } from './components/PriceChart';
import { SetupModal } from './components/SetupModal';
import { TailDecisionModal } from './components/TailDecisionModal';
import { TopBar } from './components/TopBar';
import {
  enhanceCoachWithLLM,
  runBehavioralCoachAgent,
  runEodStrategistAgent,
  runRiskSentinelAgent,
} from './lib/agents';
import { buildOptionChainAtMinute } from './lib/scenarios';
import {
  cancelPendingOrders,
  computeRiskMetrics,
  createSession,
  getBarIntervalMs,
  previewBasket,
  queueCloseAll,
  resolveTailDecision,
  stepMinute,
  submitBasket,
} from './lib/simEngine';
import {
  AgentTraceEvent,
  AiSettings,
  BasketLeg,
  BehavioralScorecard,
  ExpiryBucket,
  GameSettings,
  Language,
  OptionQuote,
  OrderSide,
  SessionState,
} from './lib/types';

const AI_KEY = 'options_arena_ai_settings_v1';

const DEFAULT_AI: AiSettings = {
  mode: 'instant',
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.0-flash',
  customEndpoint: '',
};

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [session, setSession] = useState<SessionState>(() => createSession(undefined, 'en'));
  const [expiry, setExpiry] = useState<ExpiryBucket>('front');
  const [legs, setLegs] = useState<BasketLeg[]>([]);
  const [batchCount, setBatchCount] = useState(1);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const [aiSettings, setAiSettings] = useState<AiSettings>(() => {
    try {
      const saved = localStorage.getItem(AI_KEY);
      return saved ? { ...DEFAULT_AI, ...JSON.parse(saved) } : DEFAULT_AI;
    } catch {
      return DEFAULT_AI;
    }
  });

  const [llmCoach, setLlmCoach] = useState<BehavioralScorecard | null>(null);
  const [llmRunning, setLlmRunning] = useState(false);
  const [llmError, setLlmError] = useState<string | null>(null);
  const [traces, setTraces] = useState<AgentTraceEvent[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(AI_KEY, JSON.stringify(aiSettings));
    } catch {
      // ignore storage errors
    }
  }, [aiSettings]);

  // Playback timer
  useEffect(() => {
    if (!session.playing || session.status !== 'active') return;
    const intervalMs = getBarIntervalMs(session.settings.dayMinutes);
    const timer = setInterval(() => {
      setSession((prev) => {
        if (!prev.playing || prev.status !== 'active') return prev;
        return stepMinute(prev, lang);
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [session.playing, session.status, session.settings.dayMinutes, lang]);

  const currentBar = session.scenario.intradayBars[session.currentIndex];
  const quotes = useMemo(
    () => buildOptionChainAtMinute(session.scenario, session.currentIndex, session.settings.broker),
    [session.scenario, session.currentIndex, session.settings.broker]
  );

  const metrics = useMemo(
    () =>
      computeRiskMetrics(
        session.cash,
        session.positions,
        quotes,
        session.settings,
        session.scenario.prevClose,
        currentBar.close
      ),
    [session.cash, session.positions, quotes, session.settings, session.scenario.prevClose, currentBar.close]
  );

  const preview = useMemo(
    () => previewBasket(session, legs, batchCount, lang),
    [session, legs, batchCount, lang]
  );

  const sentinel = useMemo(
    () => runRiskSentinelAgent(session, legs, batchCount, lang),
    [session, legs, batchCount, lang]
  );

  const baseCoach = useMemo(() => runBehavioralCoachAgent(session, lang), [session, lang]);
  const coach = llmCoach ?? baseCoach;

  const eodAdvice = useMemo(
    () => (session.status === 'paused_1455' ? runEodStrategistAgent(session, lang) : null),
    [session, lang]
  );

  const appendTraces = (newTraces: AgentTraceEvent[]) => {
    setTraces((prev) => [...newTraces, ...prev].slice(0, 40));
  };

  const handlePickLeg = (quote: OptionQuote, side: OrderSide) => {
    setOrderError(null);
    const existingPos = session.positions[quote.contractId];
    const isClosing =
      existingPos &&
      ((existingPos.netQty > 0 && side === 'sell') || (existingPos.netQty < 0 && side === 'buy'));

    const nextLeg: BasketLeg = {
      id: `leg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      contractId: quote.contractId,
      expiry: quote.expiry,
      kind: quote.kind,
      strike: quote.strike,
      side,
      action: isClosing ? 'close' : 'open',
      qtyPerLot: 1,
    };
    const nextLegs = [...legs, nextLeg];
    setLegs(nextLegs);
    const nextSentinel = runRiskSentinelAgent(session, nextLegs, batchCount, lang);
    appendTraces(nextSentinel.trace);
  };

  const handleSubmitOrder = () => {
    const res = submitBasket(session, legs, batchCount, lang);
    if (res.error) {
      setOrderError(res.error);
      return;
    }
    setOrderError(null);
    setSession(res.session);
    appendTraces([
      {
        id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        clock: currentBar.clock,
        agent: 'Risk Sentinel',
        tool: 'queueNextMinuteBasket',
        inputs: { legs: legs.length, batchCount },
        outputs: {
          queuedPendingOrders: res.session.pendingOrders.length,
          postOpeningRiskPct: sentinel.postTradeOpeningRiskPct,
          verdict: sentinel.level,
        },
      },
    ]);
    setLegs([]);
    setBatchCount(1);
  };

  const handleStartNew = (nextSettings: GameSettings) => {
    setSession(createSession(nextSettings, lang));
    setLegs([]);
    setBatchCount(1);
    setOrderError(null);
    setLlmCoach(null);
    setLlmError(null);
    setTraces([]);
  };

  const handleRunLlmCoach = async () => {
    setLlmRunning(true);
    setLlmError(null);
    try {
      const enhanced = await enhanceCoachWithLLM(session, baseCoach, aiSettings, lang);
      setLlmCoach(enhanced);
      appendTraces(enhanced.trace);
    } catch (err) {
      setLlmError(err instanceof Error ? err.message : 'LLM request failed');
    } finally {
      setLlmRunning(false);
    }
  };

  const handleEndAndReview = () => {
    setSession((prev) => ({ ...prev, status: 'completed', playing: false }));
    appendTraces(baseCoach.trace);
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <TopBar
        session={session}
        lang={lang}
        speed={session.settings.dayMinutes}
        onChangeSpeed={(dayMinutes) =>
          setSession((prev) => ({
            ...prev,
            settings: { ...prev.settings, dayMinutes },
          }))
        }
        onTogglePlay={() =>
          setSession((prev) =>
            prev.status === 'active' ? { ...prev, playing: !prev.playing } : prev
          )
        }
        onStepMinute={() => setSession((prev) => stepMinute(prev, lang))}
        onToggleHideDates={() =>
          setSession((prev) => ({
            ...prev,
            settings: { ...prev.settings, hideDates: !prev.settings.hideDates },
          }))
        }
        onOpenSetup={() => setSetupOpen(true)}
        onOpenAiSettings={() => setAiOpen(true)}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'zh' : 'en'))}
        aiSettings={aiSettings}
      />

      <main className="mx-auto max-w-[1600px] space-y-2.5 px-3 py-2.5">
        <AccountStrip
          metrics={metrics}
          forceLiquidatePct={session.settings.forceLiquidatePct}
          lang={lang}
        />

        {/* Row 1: Intraday / Minute K-Line & IV Chart (Left) + Options T-Quote Chain (Right) */}
        <div className="grid items-stretch gap-3 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <PriceChart session={session} lang={lang} />
          </div>
          <div className="lg:col-span-6">
            <OptionChainTable
              quotes={quotes}
              spot={currentBar.close}
              expiry={expiry}
              onChangeExpiry={setExpiry}
              onPickLeg={handlePickLeg}
              lang={lang}
            />
          </div>
        </div>

        {/* Row 2: Order Basket & Live Positions (Left) + Multi-Agent Co-Pilot (Right) */}
        <div className="grid items-start gap-3 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <OrderBasket
              session={session}
              legs={legs}
              batchCount={batchCount}
              onChangeBatchCount={setBatchCount}
              onUpdateLeg={(id, patch) =>
                setLegs((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
              }
              onRemoveLeg={(id) => setLegs((prev) => prev.filter((l) => l.id !== id))}
              onClearLegs={() => {
                setLegs([]);
                setOrderError(null);
              }}
              onSubmitOrder={handleSubmitOrder}
              onCloseAllPositions={() => setSession((prev) => queueCloseAll(prev, lang))}
              onCancelPending={() => setSession((prev) => cancelPendingOrders(prev, lang))}
              preview={preview}
              sentinel={sentinel}
              lang={lang}
              orderError={orderError}
            />
          </div>

          <div className="lg:col-span-4">
            <AgentCoPilotPanel
              sentinel={sentinel}
              coach={coach}
              traces={traces}
              lang={lang}
              llmEnabled={aiSettings.mode === 'llm' && Boolean(aiSettings.apiKey.trim())}
              llmRunning={llmRunning}
              llmError={llmError}
              onRunLlmCoach={() => void handleRunLlmCoach()}
              onEndAndReview={handleEndAndReview}
            />
          </div>
        </div>

        <footer className="rounded-xl border border-slate-800/80 bg-[#111827]/70 px-4 py-2.5 text-[11px] text-slate-400">
          {lang === 'zh'
            ? '教育与风险模拟免责声明：OptionsArena AI 仅使用脱敏/合成仿真数据进行期权交易纪律训练与 AI 风控演示，不连接真实交易账户，不构成任何投资或买卖建议。'
            : 'Educational & Simulation Disclaimer: OptionsArena AI uses synthetic intraday market regimes solely for options risk-discipline training and multi-agent diagnostics. It does not connect to live brokerage accounts or provide investment advice.'}
        </footer>
      </main>

      <TailDecisionModal
        open={session.status === 'paused_1455'}
        metrics={metrics}
        advice={eodAdvice}
        onChoose={(decision) => {
          if (eodAdvice) appendTraces(eodAdvice.trace);
          setSession((prev) => resolveTailDecision(prev, decision, lang));
        }}
        lang={lang}
      />

      <SetupModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        settings={session.settings}
        onStartNew={handleStartNew}
        lang={lang}
      />

      <AiSettingsModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        settings={aiSettings}
        onSave={setAiSettings}
        lang={lang}
      />
    </div>
  );
}
