import { useEffect, useMemo, useRef, useState } from 'react';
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
import { buildOptionChainAtMinute, SCENARIOS } from './lib/scenarios';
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

interface OptionsArenaPageApi {
  getState: () => Record<string, unknown>;
  runStressTest: (args?: { contractId?: string; side?: OrderSide; qty?: number }) => Record<string, unknown>;
  stageOptionLeg: (args: { contractId: string; side: OrderSide; qtyPerLot?: number }) => Record<string, unknown>;
  clearBasket: () => Record<string, unknown>;
  stepSimulation: (args?: { minutes?: number }) => Record<string, unknown>;
  checkSubmitBasket: (args?: { expectedVersion?: number }) => Record<string, unknown>;
  submitOrderBasket: (args: { expectedVersion: number }) => Record<string, unknown>;
}

declare global {
  interface Window {
    __OPTIONS_ARENA_API__?: OptionsArenaPageApi;
  }
}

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
  const basketVersionRef = useRef(0);
  const sessionRef = useRef(session);
  const legsRef = useRef(legs);
  const batchCountRef = useRef(batchCount);
  const langRef = useRef(lang);
  const bootedRef = useRef(false);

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

  const metricsRef = useRef(metrics);
  const previewRef = useRef(preview);
  const sentinelRef = useRef(sentinel);
  const coachRef = useRef(coach);
  const quotesRef = useRef(quotes);

  sessionRef.current = session;
  legsRef.current = legs;
  batchCountRef.current = batchCount;
  langRef.current = lang;
  metricsRef.current = metrics;
  previewRef.current = preview;
  sentinelRef.current = sentinel;
  coachRef.current = coach;
  quotesRef.current = quotes;

  useEffect(() => {
    window.__OPTIONS_ARENA_API__ = {
      getState: () => {
        const s = sessionRef.current;
        const bar = s.scenario.intradayBars[s.currentIndex];
        const m = metricsRef.current;
        const qList = quotesRef.current;
        const curLegs = legsRef.current;
        const curBatch = batchCountRef.current;
        const pv = previewRef.current;
        const sv = sentinelRef.current;
        const c = coachRef.current;
        return {
          scenario: {
            id: s.scenario.id,
            symbol: s.scenario.symbol,
            name: s.scenario.symbolNameEn,
            title: s.settings.hideDates ? 'Blind Mode (Hidden Regime)' : s.scenario.titleEn,
            difficulty: s.scenario.difficulty,
            prevClose: s.scenario.prevClose,
            frontDte: s.scenario.frontDte,
            nextDte: s.scenario.nextDte,
            hideDates: s.settings.hideDates,
          },
          clock: bar.clock,
          currentIndex: s.currentIndex,
          totalMinutes: 240,
          status: s.status,
          revealedBar: {
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.close,
            atmIvPct: Math.round(bar.ivBase * 10000) / 100,
          },
          account: {
            netEquity: m.netEquity,
            cash: m.cash,
            availableMargin: m.availableMargin,
            cumulativePnl: m.cumulativePnl,
            openingRiskPct: m.openingRiskPct,
            liveRiskPct: m.liveRiskPct,
            netDelta: m.netDelta,
            netGamma: m.netGamma,
            netTheta: m.netTheta,
            netVega: m.netVega,
          },
          rules: {
            openingCapPct: 80,
            blockShortOpenPct: 85,
            forceLiquidatePct: s.settings.forceLiquidatePct,
            lossLimitPct: s.settings.lossLimitPct,
            safetyFactor: s.settings.safetyFactor,
            broker: s.settings.broker,
            dayMinutes: s.settings.dayMinutes,
            slippagePerLot: s.settings.slippagePerLot,
            commissionPerLot: s.settings.commissionPerLot,
          },
          optionChain: qList.map((q) => ({
            contractId: q.contractId,
            expiry: q.expiry,
            dte: q.dte,
            kind: q.kind,
            strike: q.strike,
            price: q.price,
            changePct: q.changePct,
            ivPct: Math.round(q.iv * 10000) / 100,
            delta: q.delta,
            openMarginPerLot: Math.round(q.openMarginPerLot),
          })),
          basket: {
            version: basketVersionRef.current,
            batchCount: curBatch,
            legs: curLegs.map((l) => ({
              contractId: l.contractId,
              expiry: l.expiry,
              kind: l.kind,
              strike: l.strike,
              side: l.side,
              action: l.action,
              qtyPerLot: l.qtyPerLot,
            })),
            valid: pv.valid,
            error: pv.error ?? null,
            netPremiumCashFlow: pv.netPremiumCashFlow,
            postOpeningRiskPct: pv.postMetrics.openingRiskPct,
            postLiveRiskPct: pv.postMetrics.liveRiskPct,
            sentinelLevel: sv.level,
            sentinelHeadline: sv.headline,
          },
          positions: Object.values(s.positions)
            .filter((p) => p.netQty !== 0)
            .map((p) => ({
              contractId: p.contractId,
              expiry: p.expiry,
              kind: p.kind,
              strike: p.strike,
              netQty: p.netQty,
              avgEntryPrice: p.avgEntryPrice,
              lastMarkPrice: p.lastMarkPrice,
              unrealizedPnl:
                Math.round((p.lastMarkPrice - p.avgEntryPrice) * p.netQty * p.multiplier * 100) / 100,
            })),
          pendingOrdersCount: s.pendingOrders.filter((o) => o.status === 'pending').length,
          fillsCount: s.fills.length,
          coachSummary: {
            overallGrade: c.overallGrade,
            headline: c.headline,
            scores: c.scores,
            takeaways: c.coachingTakeaways,
          },
          availableScenarios: SCENARIOS.map((sc) => ({
            id: sc.id,
            symbol: sc.symbol,
            title: sc.titleEn,
            difficulty: sc.difficulty,
            frontDte: sc.frontDte,
            nextDte: sc.nextDte,
          })),
          unsupported: [
            'live brokerage execution or real money orders',
            'real-time exchange market data feeds',
            'financial or investment advice',
            'email or SMS trade alerts',
          ],
        };
      },
      runStressTest: (args) => {
        const s = sessionRef.current;
        const curLegs = legsRef.current;
        const curBatch = batchCountRef.current;
        let targetLegs = curLegs;
        let targetBatch = curBatch;

        if (args && args.contractId) {
          const q = quotesRef.current.find((item) => item.contractId === args.contractId);
          if (!q) {
            return { ok: false, reason: `Unknown contractId: ${args.contractId}` };
          }
          const side: OrderSide = args.side === 'buy' ? 'buy' : 'sell';
          const qty = Math.max(1, Math.min(500, Math.round(Number(args.qty) || 1)));
          targetLegs = [
            ...curLegs,
            {
              id: 'hypothetical',
              contractId: q.contractId,
              expiry: q.expiry,
              kind: q.kind,
              strike: q.strike,
              side,
              action: 'open',
              qtyPerLot: qty,
            },
          ];
          targetBatch = 1;
        }

        const verdict = runRiskSentinelAgent(s, targetLegs, targetBatch, langRef.current);
        return {
          ok: true,
          level: verdict.level,
          headline: verdict.headline,
          summary: verdict.summary,
          postTradeOpeningRiskPct: verdict.postTradeOpeningRiskPct,
          postTradeLiveRiskPct: verdict.postTradeLiveRiskPct,
          netPremiumCashFlow: verdict.netPremiumCashFlow,
          stressRows: verdict.stressRows,
        };
      },
      stageOptionLeg: ({ contractId, side, qtyPerLot = 1 }) => {
        const s = sessionRef.current;
        if (s.status !== 'active') {
          return { ok: false, reason: `Session is ${s.status}; start or resume a session first.` };
        }
        const quote = quotesRef.current.find((q) => q.contractId === contractId);
        if (!quote) {
          return { ok: false, reason: `Contract not found in current option chain: ${contractId}` };
        }
        if (side !== 'buy' && side !== 'sell') {
          return { ok: false, reason: 'side must be "buy" or "sell".' };
        }
        const qty = Math.round(Number(qtyPerLot));
        if (!Number.isFinite(qty) || qty < 1 || qty > 500) {
          return { ok: false, reason: 'qtyPerLot must be an integer between 1 and 500.' };
        }
        const existingPos = s.positions[quote.contractId];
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
          qtyPerLot: qty,
        };
        const nextLegs = [...legsRef.current, nextLeg];
        basketVersionRef.current += 1;
        legsRef.current = nextLegs;
        setLegs(nextLegs);
        setOrderError(null);
        const nextPreview = previewBasket(s, nextLegs, batchCountRef.current, langRef.current);
        const nextSentinel = runRiskSentinelAgent(s, nextLegs, batchCountRef.current, langRef.current);
        setTraces((prev) => [...nextSentinel.trace, ...prev].slice(0, 40));
        return {
          ok: true,
          basketVersion: basketVersionRef.current,
          legsCount: nextLegs.length,
          stagedLeg: nextLeg,
          valid: nextPreview.valid,
          error: nextPreview.error ?? null,
          netPremiumCashFlow: nextPreview.netPremiumCashFlow,
          postOpeningRiskPct: nextPreview.postMetrics.openingRiskPct,
          postLiveRiskPct: nextPreview.postMetrics.liveRiskPct,
          sentinelLevel: nextSentinel.level,
        };
      },
      clearBasket: () => {
        basketVersionRef.current += 1;
        legsRef.current = [];
        batchCountRef.current = 1;
        setLegs([]);
        setBatchCount(1);
        setOrderError(null);
        return { ok: true, basketVersion: basketVersionRef.current };
      },
      stepSimulation: (args) => {
        const count = Math.round(Number(args?.minutes ?? 1));
        if (!Number.isFinite(count) || count < 1 || count > 10) {
          return { ok: false, reason: 'minutes must be an integer between 1 and 10.' };
        }
        let cur = sessionRef.current;
        if (cur.status !== 'active') {
          return { ok: false, reason: `Cannot advance while session status is ${cur.status}.` };
        }
        let advanced = 0;
        for (let i = 0; i < count; i += 1) {
          if (cur.status !== 'active') break;
          cur = stepMinute(cur, langRef.current);
          advanced += 1;
        }
        sessionRef.current = cur;
        setSession(cur);
        const bar = cur.scenario.intradayBars[cur.currentIndex];
        const nextQuotes = buildOptionChainAtMinute(cur.scenario, cur.currentIndex, cur.settings.broker);
        const nextMetrics = computeRiskMetrics(
          cur.cash,
          cur.positions,
          nextQuotes,
          cur.settings,
          cur.scenario.prevClose,
          bar.close
        );
        return {
          ok: true,
          advancedMinutes: advanced,
          clock: bar.clock,
          status: cur.status,
          spot: bar.close,
          atmIvPct: Math.round(bar.ivBase * 10000) / 100,
          fillsCount: cur.fills.length,
          netEquity: nextMetrics.netEquity,
          openingRiskPct: nextMetrics.openingRiskPct,
          liveRiskPct: nextMetrics.liveRiskPct,
        };
      },
      checkSubmitBasket: (args) => {
        const s = sessionRef.current;
        const curLegs = legsRef.current;
        const curBatch = batchCountRef.current;
        if (s.status !== 'active') {
          return { ok: false, reason: `Session is ${s.status}; orders can only be queued when active.` };
        }
        if (curLegs.length === 0) {
          return { ok: false, reason: 'Order basket is empty. Stage at least one leg first.' };
        }
        if (args?.expectedVersion !== undefined && args.expectedVersion !== basketVersionRef.current) {
          return {
            ok: false,
            reason: `Stale basket version (expected ${args.expectedVersion}, current ${basketVersionRef.current}). Call get_market_state again.`,
          };
        }
        const pv = previewBasket(s, curLegs, curBatch, langRef.current);
        if (!pv.valid) {
          return { ok: false, reason: pv.error ?? 'Order violates margin or risk limits.' };
        }
        const sv = runRiskSentinelAgent(s, curLegs, curBatch, langRef.current);
        const worst = sv.stressRows.reduce((a, b) =>
          b.projectedLiveRiskPct > a.projectedLiveRiskPct ? b : a
        );
        return {
          ok: true,
          basketVersion: basketVersionRef.current,
          legsSummary: curLegs
            .map(
              (l) =>
                `${l.side.toUpperCase()} ${l.qtyPerLot * curBatch}x ${l.expiry === 'front' ? 'M1' : 'M2'} ${l.kind} ${l.strike.toFixed(3)}`
            )
            .join(', '),
          netPremiumCashFlow: pv.netPremiumCashFlow,
          postOpeningRiskPct: pv.postMetrics.openingRiskPct,
          postLiveRiskPct: pv.postMetrics.liveRiskPct,
          sentinelLevel: sv.level,
          worstStressScenario: `${worst.label}: PnL ${worst.projectedPnl.toFixed(0)}, Risk ${worst.projectedLiveRiskPct.toFixed(1)}%`,
        };
      },
      submitOrderBasket: ({ expectedVersion }) => {
        const s = sessionRef.current;
        const curLegs = legsRef.current;
        const curBatch = batchCountRef.current;
        const check = window.__OPTIONS_ARENA_API__?.checkSubmitBasket({ expectedVersion });
        if (!check || !check.ok) {
          return check ?? { ok: false, reason: 'Order preflight check failed.' };
        }
        const res = submitBasket(s, curLegs, curBatch, langRef.current);
        if (res.error) {
          setOrderError(res.error);
          return { ok: false, reason: res.error };
        }
        const bar = s.scenario.intradayBars[s.currentIndex];
        const sv = sentinelRef.current;
        setOrderError(null);
        sessionRef.current = res.session;
        setSession(res.session);
        setTraces((prev) =>
          [
            {
              id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              timestamp: new Date().toISOString(),
              clock: bar.clock,
              agent: 'Risk Sentinel' as const,
              tool: 'queueNextMinuteBasket',
              inputs: { legs: curLegs.length, batchCount: curBatch, source: 'open_agentic_web' },
              outputs: {
                queuedPendingOrders: res.session.pendingOrders.length,
                postOpeningRiskPct: sv.postTradeOpeningRiskPct,
                verdict: sv.level,
              },
            },
            ...prev,
          ].slice(0, 40)
        );
        basketVersionRef.current += 1;
        legsRef.current = [];
        batchCountRef.current = 1;
        setLegs([]);
        setBatchCount(1);
        return {
          ok: true,
          placedAtClock: bar.clock,
          pendingOrdersCount: res.session.pendingOrders.filter((o) => o.status === 'pending').length,
          postOpeningRiskPct: sv.postTradeOpeningRiskPct,
          note: 'Simulated order queued for next-minute fill (zero look-ahead).',
        };
      },
    };
    return () => {
      delete window.__OPTIONS_ARENA_API__;
    };
  }, []);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const siteUrl = new URL('./site.js', window.location.href).href;
    void import(/* @vite-ignore */ siteUrl)
      .then((mod) => mod.AssistantMount?.start?.())
      .catch((err) => {
        console.error('Open Agentic Web assistant failed to load:', err);
      });
  }, []);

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
    basketVersionRef.current += 1;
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
    basketVersionRef.current += 1;
    setLegs([]);
    setBatchCount(1);
  };

  const handleStartNew = (nextSettings: GameSettings) => {
    basketVersionRef.current += 1;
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

        {/* Open Agentic Web Standard Browser-Local Multi-Agent Runtime */}
        <section
          id="assistant"
          className="assistant rounded-2xl border border-slate-800 bg-[#111827] p-4"
          aria-labelledby="assistant-heading"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 id="assistant-heading" className="text-sm font-bold text-white">
                {lang === 'zh'
                  ? '开放智能体对话舱 · Open Agentic Web Runtime (BYOK)'
                  : 'Ask OptionsArena AI — Open Agentic Web Runtime (BYOK)'}
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {lang === 'zh'
                  ? '遵循 Worldwide Agentic Web MVP 规范：完全在浏览器本地运行多智能体网络，支持自有 API Key (Otari / OpenRouter / 兼容接口)，可查询盘口、运行压力测试、编排委托篮与推进模拟。'
                  : 'Conforms to the Worldwide Agentic Web MVP spec: runs a multi-agent JSON network in your browser with your own API key (Otari / OpenRouter / OpenAI-compatible). Query live Greeks, run Spot×IV stress tests, stage legs, and step playback.'}
              </p>
            </div>
            <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300 ring-1 ring-cyan-500/30">
              agent-manifest.json · bridge/
            </span>
          </div>
          <p className="assistant-note mt-1.5 text-[11px] text-slate-500">
            {lang === 'zh'
              ? '隐私说明：对话内容及页面当前模拟数据仅发送至你在下方设置中自选的 LLM 服务商；提交模拟委托等不可逆操作前会弹窗请你二次确认。'
              : 'Privacy notice: Messages and simulated session data are sent only to the LLM provider you configure below. Irreversible simulated order submissions always require your explicit confirmation dialog.'}
          </p>
          <p id="assistant-status" role="status" className="mt-1.5 text-[11px] text-cyan-300/90">
            Connecting the Open Agentic Web runtime… If this message stays, you can still use the trading terminal above directly.
          </p>
          <div id="agent-app" className="mt-2">
            <div data-ns-slot="header"></div>
            <div className="assistant-panels">
              <div data-ns-slot="chat"></div>
              <div data-ns-slot="agents"></div>
            </div>
            <div data-ns-slot="settings"></div>
          </div>
        </section>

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
