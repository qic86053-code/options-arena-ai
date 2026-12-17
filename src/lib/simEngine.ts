import { computeShortOptionMargin, getBrokerMarginFactor } from './bsPricing';
import { buildOptionChainAtMinute, getScenarioById } from './scenarios';
import {
  BasketLeg,
  FillRecord,
  GameSettings,
  Language,
  OptionQuote,
  PendingOrder,
  PlaybackSpeed,
  Position,
  RiskMetrics,
  SessionState,
} from './types';

export const DEFAULT_SETTINGS: GameSettings = {
  scenarioId: 'flash_crash_boss',
  capital: 100000,
  broker: 'guojin',
  slippagePerLot: 7,
  commissionPerLot: 2,
  lossLimitPct: 50,
  forceLiquidatePct: 95,
  safetyFactor: 1.05,
  hideDates: true,
  dayMinutes: 20,
};

export function getBarIntervalMs(dayMinutes: PlaybackSpeed): number {
  return Math.round((dayMinutes * 60 * 1000) / 240);
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function getQuoteMap(quotes: OptionQuote[]): Map<string, OptionQuote> {
  return new Map(quotes.map((q) => [q.contractId, q]));
}

export function computeRiskMetrics(
  cash: number,
  positions: Record<string, Position>,
  quotes: OptionQuote[],
  settings: GameSettings,
  prevSpot: number,
  liveSpot: number
): RiskMetrics {
  const qMap = getQuoteMap(quotes);

  let longValue = 0;
  let shortLiability = 0;
  let openingMarginUsed = 0;
  let liveMarginUsed = 0;
  let netDelta = 0;
  let netGamma = 0;
  let netTheta = 0;
  let netVega = 0;

  for (const pos of Object.values(positions)) {
    if (pos.netQty === 0) continue;
    const quote = qMap.get(pos.contractId);
    const markPrice = quote ? quote.price : pos.lastMarkPrice;
    const prevPrice = quote ? quote.prevClosePrice : pos.prevClosePrice;
    const dte = quote ? quote.dte : pos.dte;
    const absQty = Math.abs(pos.netQty);

    if (pos.netQty > 0) {
      longValue += markPrice * pos.multiplier * absQty;
    } else {
      shortLiability += markPrice * pos.multiplier * absQty;
      const factor = getBrokerMarginFactor(settings.broker, pos.kind, dte);
      const openUnitMargin = quote
        ? quote.openMarginPerLot
        : computeShortOptionMargin(prevPrice, prevSpot, pos.kind, pos.strike, pos.multiplier, factor);
      const liveUnitMargin = quote
        ? quote.liveMarginPerLot
        : computeShortOptionMargin(markPrice, liveSpot, pos.kind, pos.strike, pos.multiplier, factor);
      openingMarginUsed += openUnitMargin * absQty;
      liveMarginUsed += liveUnitMargin * absQty;
    }

    if (quote) {
      netDelta += quote.delta * pos.netQty * pos.multiplier;
      netGamma += quote.gamma * pos.netQty * pos.multiplier;
      netTheta += quote.theta * pos.netQty * pos.multiplier;
      netVega += quote.vega * pos.netQty * pos.multiplier;
    }
  }

  const netEquity = cash + longValue - shortLiability;
  const cumulativePnl = netEquity - settings.capital;
  // Margin account denominator: equity excluding long option value (cash - shortLiability)
  const marginDenom = Math.max(cash - shortLiability, 0);
  const openingRiskPct =
    openingMarginUsed === 0
      ? 0
      : marginDenom <= 0
        ? 999
        : Math.round((openingMarginUsed / marginDenom) * 10000) / 100;
  const liveRiskPct =
    liveMarginUsed === 0
      ? 0
      : marginDenom <= 0
        ? 999
        : Math.round((liveMarginUsed / marginDenom) * 10000) / 100;

  const reservedMargin = openingMarginUsed * settings.safetyFactor;
  const availableMargin = Math.max(0, Math.round((marginDenom - reservedMargin) * 100) / 100);

  return {
    cash: Math.round(cash * 100) / 100,
    longValue: Math.round(longValue * 100) / 100,
    shortLiability: Math.round(shortLiability * 100) / 100,
    netEquity: Math.round(netEquity * 100) / 100,
    cumulativePnl: Math.round(cumulativePnl * 100) / 100,
    openingMarginUsed: Math.round(openingMarginUsed * 100) / 100,
    liveMarginUsed: Math.round(liveMarginUsed * 100) / 100,
    reservedMargin: Math.round(reservedMargin * 100) / 100,
    availableMargin,
    openingRiskPct,
    liveRiskPct,
    marginDenom: Math.round(marginDenom * 100) / 100,
    netDelta: Math.round(netDelta * 100) / 100,
    netGamma: Math.round(netGamma * 100) / 100,
    netTheta: Math.round(netTheta * 100) / 100,
    netVega: Math.round(netVega * 100) / 100,
  };
}

export function createSession(partialSettings?: Partial<GameSettings>, lang: Language = 'en'): SessionState {
  const settings: GameSettings = { ...DEFAULT_SETTINGS, ...partialSettings };
  const scenario = getScenarioById(settings.scenarioId);
  const quotes = buildOptionChainAtMinute(scenario, 0, settings.broker);
  const metrics = computeRiskMetrics(
    settings.capital,
    {},
    quotes,
    settings,
    scenario.prevClose,
    scenario.intradayBars[0].close
  );

  return {
    id: makeId('sess'),
    scenario,
    settings,
    currentIndex: 0,
    status: 'active',
    playing: false,
    tailDecision: 'pending',
    cash: settings.capital,
    totalFrictionCost: 0,
    peakLiveRiskPct: 0,
    peakEquity: settings.capital,
    maxDrawdownPct: 0,
    positions: {},
    pendingOrders: [],
    fills: [],
    events: [
      {
        id: makeId('evt'),
        clock: '09:30',
        kind: 'info',
        title: lang === 'zh' ? '开局就绪' : 'Session Started',
        detail:
          lang === 'zh'
            ? `初始资金 ${settings.capital.toLocaleString()}，按下一分钟收盘价撮合，严守 80% 开仓与 ${settings.forceLiquidatePct}% 强平风控。`
            : `Starting equity ${settings.capital.toLocaleString()}. Orders fill on next minute close; 80% opening cap & ${settings.forceLiquidatePct}% forced liquidation active.`,
      },
    ],
    curve: [{ index: 0, clock: '09:30', equity: metrics.netEquity, liveRiskPct: 0 }],
    agentTrace: [],
  };
}

export interface BasketPreview {
  valid: boolean;
  error?: string;
  netPremiumCashFlow: number;
  frictionCost: number;
  postMetrics: RiskMetrics;
}

function applyLegsDryRun(
  cash: number,
  positions: Record<string, Position>,
  legs: BasketLeg[],
  batchCount: number,
  quotes: OptionQuote[],
  settings: GameSettings
): { nextCash: number; nextPositions: Record<string, Position>; frictionCost: number; netPremiumCashFlow: number } {
  const qMap = getQuoteMap(quotes);
  const nextPositions: Record<string, Position> = {};
  for (const [k, v] of Object.entries(positions)) {
    nextPositions[k] = { ...v };
  }

  let nextCash = cash;
  let frictionCost = 0;
  let netPremiumCashFlow = 0;
  const halfSlip = settings.slippagePerLot / 2;
  const halfComm = settings.commissionPerLot / 2;

  for (const leg of legs) {
    const qty = Math.max(1, Math.round(leg.qtyPerLot * batchCount));
    const q = qMap.get(leg.contractId);
    if (!q) continue;

    const premium = q.price * q.multiplier * qty;
    const legFriction = (halfSlip + halfComm) * qty;
    frictionCost += legFriction;

    if (leg.side === 'buy') {
      netPremiumCashFlow -= premium;
      nextCash -= premium + legFriction;
    } else {
      netPremiumCashFlow += premium;
      nextCash += premium - legFriction;
    }

    const signedQty = leg.side === 'buy' ? qty : -qty;
    const existing = nextPositions[leg.contractId];
    if (!existing) {
      nextPositions[leg.contractId] = {
        contractId: leg.contractId,
        expiry: leg.expiry,
        kind: leg.kind,
        strike: leg.strike,
        multiplier: q.multiplier,
        netQty: signedQty,
        avgEntryPrice: q.price,
        lastMarkPrice: q.price,
        prevClosePrice: q.prevClosePrice,
        dte: q.dte,
      };
    } else {
      const updatedQty = existing.netQty + signedQty;
      if (updatedQty === 0) {
        delete nextPositions[leg.contractId];
      } else {
        existing.netQty = updatedQty;
        existing.lastMarkPrice = q.price;
      }
    }
  }

  return { nextCash, nextPositions, frictionCost, netPremiumCashFlow };
}

export function previewBasket(
  session: SessionState,
  legs: BasketLeg[],
  batchCount: number,
  lang: Language = 'en'
): BasketPreview {
  const quotes = buildOptionChainAtMinute(
    session.scenario,
    session.currentIndex,
    session.settings.broker
  );
  const liveSpot = session.scenario.intradayBars[session.currentIndex].close;
  const currentMetrics = computeRiskMetrics(
    session.cash,
    session.positions,
    quotes,
    session.settings,
    session.scenario.prevClose,
    liveSpot
  );

  if (legs.length === 0) {
    return {
      valid: false,
      netPremiumCashFlow: 0,
      frictionCost: 0,
      postMetrics: currentMetrics,
    };
  }

  const hasShortOpen = legs.some((l) => l.side === 'sell' && l.action === 'open');
  if (hasShortOpen && currentMetrics.liveRiskPct >= 85) {
    return {
      valid: false,
      error:
        lang === 'zh'
          ? '实时风险度已达 85%，禁止新开卖方仓位。'
          : 'Live risk ratio >= 85%: new short opens are blocked.',
      netPremiumCashFlow: 0,
      frictionCost: 0,
      postMetrics: currentMetrics,
    };
  }

  const sim = applyLegsDryRun(
    session.cash,
    session.positions,
    legs,
    batchCount,
    quotes,
    session.settings
  );
  const postMetrics = computeRiskMetrics(
    sim.nextCash,
    sim.nextPositions,
    quotes,
    session.settings,
    session.scenario.prevClose,
    liveSpot
  );

  if (hasShortOpen && postMetrics.openingRiskPct > 80) {
    return {
      valid: false,
      error:
        lang === 'zh'
          ? `预计开仓风险度 ${postMetrics.openingRiskPct}% 超过 80% 上限。`
          : `Projected opening risk ${postMetrics.openingRiskPct}% exceeds the 80% cap.`,
      netPremiumCashFlow: Math.round(sim.netPremiumCashFlow * 100) / 100,
      frictionCost: Math.round(sim.frictionCost * 100) / 100,
      postMetrics,
    };
  }

  if (postMetrics.netEquity <= 0 || sim.nextCash < -postMetrics.shortLiability - 1) {
    return {
      valid: false,
      error:
        lang === 'zh'
          ? '资金不足以支付权利金或满足保证金预留。'
          : 'Insufficient available cash/margin for this order.',
      netPremiumCashFlow: Math.round(sim.netPremiumCashFlow * 100) / 100,
      frictionCost: Math.round(sim.frictionCost * 100) / 100,
      postMetrics,
    };
  }

  return {
    valid: true,
    netPremiumCashFlow: Math.round(sim.netPremiumCashFlow * 100) / 100,
    frictionCost: Math.round(sim.frictionCost * 100) / 100,
    postMetrics,
  };
}

export function submitBasket(
  session: SessionState,
  legs: BasketLeg[],
  batchCount: number,
  lang: Language = 'en'
): { session: SessionState; error?: string } {
  if (session.status !== 'active') {
    return {
      session,
      error:
        lang === 'zh'
          ? '当前回放已暂停或结束，无法提交新委托。'
          : 'Session is paused or finished; cannot stage new orders.',
    };
  }

  const check = previewBasket(session, legs, batchCount, lang);
  if (!check.valid) {
    return { session, error: check.error || 'Invalid order' };
  }

  const clock = session.scenario.intradayBars[session.currentIndex].clock;
  const order: PendingOrder = {
    id: makeId('ord'),
    placedAtIndex: session.currentIndex,
    placedAtClock: clock,
    legs: legs.map((l) => ({ ...l })),
    batchCount,
    status: 'pending',
  };

  return {
    session: {
      ...session,
      pendingOrders: [...session.pendingOrders, order],
      events: [
        {
          id: makeId('evt'),
          clock,
          kind: 'info',
          title: lang === 'zh' ? '提交挂单' : 'Order Queued',
          detail:
            lang === 'zh'
              ? `已委托 ${legs.length} 条腿（×${batchCount} 份），将在下一分钟收盘尝试成交。`
              : `Queued ${legs.length} leg(s) × ${batchCount}; eligible to fill on next minute close.`,
        },
        ...session.events,
      ],
    },
  };
}

function executeFillAtMinute(
  cash: number,
  positions: Record<string, Position>,
  totalFrictionCost: number,
  fills: FillRecord[],
  legs: BasketLeg[],
  batchCount: number,
  quotes: OptionQuote[],
  minuteIndex: number,
  clock: string,
  settings: GameSettings,
  note: string
): { cash: number; positions: Record<string, Position>; totalFrictionCost: number; fills: FillRecord[] } {
  const qMap = getQuoteMap(quotes);
  const nextPositions: Record<string, Position> = {};
  for (const [k, v] of Object.entries(positions)) {
    nextPositions[k] = { ...v };
  }
  let nextCash = cash;
  let nextFriction = totalFrictionCost;
  const newFills = [...fills];
  const halfSlip = settings.slippagePerLot / 2;
  const halfComm = settings.commissionPerLot / 2;

  for (const leg of legs) {
    const q = qMap.get(leg.contractId);
    if (!q) continue;
    const qty = Math.max(1, Math.round(leg.qtyPerLot * batchCount));
    const premium = q.price * q.multiplier * qty;
    const slip = halfSlip * qty;
    const comm = halfComm * qty;
    const legFriction = slip + comm;
    nextFriction += legFriction;

    const cashFlow = leg.side === 'buy' ? -(premium + legFriction) : premium - legFriction;
    nextCash += cashFlow;

    const signedQty = leg.side === 'buy' ? qty : -qty;
    const existing = nextPositions[leg.contractId];
    if (!existing) {
      nextPositions[leg.contractId] = {
        contractId: leg.contractId,
        expiry: leg.expiry,
        kind: leg.kind,
        strike: leg.strike,
        multiplier: q.multiplier,
        netQty: signedQty,
        avgEntryPrice: q.price,
        lastMarkPrice: q.price,
        prevClosePrice: q.prevClosePrice,
        dte: q.dte,
      };
    } else {
      const updatedQty = existing.netQty + signedQty;
      if (updatedQty === 0) {
        delete nextPositions[leg.contractId];
      } else {
        existing.netQty = updatedQty;
        existing.lastMarkPrice = q.price;
      }
    }

    newFills.unshift({
      id: makeId('fill'),
      index: minuteIndex,
      clock,
      contractId: leg.contractId,
      kind: leg.kind,
      strike: leg.strike,
      expiry: leg.expiry,
      side: leg.side,
      action: leg.action,
      qty,
      fillPrice: q.price,
      slippageCost: slip,
      commissionCost: comm,
      cashFlow: Math.round(cashFlow * 100) / 100,
      note,
    });
  }

  return {
    cash: Math.round(nextCash * 100) / 100,
    positions: nextPositions,
    totalFrictionCost: Math.round(nextFriction * 100) / 100,
    fills: newFills,
  };
}

function buildCloseAllLegs(positions: Record<string, Position>): BasketLeg[] {
  return Object.values(positions)
    .filter((p) => p.netQty !== 0)
    .map((p) => ({
      id: makeId('close'),
      contractId: p.contractId,
      expiry: p.expiry,
      kind: p.kind,
      strike: p.strike,
      side: p.netQty > 0 ? 'sell' : 'buy',
      action: 'close',
      qtyPerLot: Math.abs(p.netQty),
    }));
}

export function queueCloseAll(session: SessionState, lang: Language = 'en'): SessionState {
  const legs = buildCloseAllLegs(session.positions);
  if (legs.length === 0) return session;
  const clock = session.scenario.intradayBars[session.currentIndex].clock;
  const order: PendingOrder = {
    id: makeId('ord'),
    placedAtIndex: session.currentIndex,
    placedAtClock: clock,
    legs,
    batchCount: 1,
    status: 'pending',
    note: lang === 'zh' ? '全平委托' : 'Close All',
  };
  return {
    ...session,
    pendingOrders: [...session.pendingOrders, order],
    events: [
      {
        id: makeId('evt'),
        clock,
        kind: 'info',
        title: lang === 'zh' ? '提交全部平仓' : 'Close-All Queued',
        detail:
          lang === 'zh'
            ? `共 ${legs.length} 条持仓腿，将于下一分钟收盘尝试平仓。`
            : `${legs.length} position leg(s) queued to close on next minute.`,
      },
      ...session.events,
    ],
  };
}

export function cancelPendingOrders(session: SessionState, lang: Language = 'en'): SessionState {
  const hasPending = session.pendingOrders.some((o) => o.status === 'pending');
  if (!hasPending) return session;
  const clock = session.scenario.intradayBars[session.currentIndex].clock;
  return {
    ...session,
    pendingOrders: session.pendingOrders.map((o) =>
      o.status === 'pending' ? { ...o, status: 'cancelled' } : o
    ),
    events: [
      {
        id: makeId('evt'),
        clock,
        kind: 'info',
        title: lang === 'zh' ? '已撤未成交委托' : 'Cancelled Pending Orders',
        detail: lang === 'zh' ? '所有待成交挂单已撤销。' : 'All pending orders cancelled.',
      },
      ...session.events,
    ],
  };
}

export function resolveTailDecision(
  session: SessionState,
  decision: 'closed_all' | 'held_overnight',
  lang: Language = 'en'
): SessionState {
  if (session.status !== 'paused_1455') return session;
  const clock = session.scenario.intradayBars[session.currentIndex].clock;

  if (decision === 'closed_all') {
    const closeLegs = buildCloseAllLegs(session.positions);
    let next = queueCloseAll({ ...session, status: 'active', tailDecision: 'closed_all' }, lang);
    if (closeLegs.length > 0) {
      next = {
        ...next,
        events: [
          {
            id: makeId('evt'),
            clock,
            kind: 'tail',
            title: lang === 'zh' ? '14:55 决策：全平离场' : '14:55 Decision: Close All',
            detail:
              lang === 'zh'
                ? '已选择尾盘全部平仓，下一分钟起尝试逐一成交。'
                : 'Selected EOD close-all; closing orders will fill on next minute.',
          },
          ...next.events,
        ],
      };
    }
    return next;
  }

  return {
    ...session,
    status: 'active',
    tailDecision: 'held_overnight',
    events: [
      {
        id: makeId('evt'),
        clock,
        kind: 'tail',
        title: lang === 'zh' ? '14:55 决策：保留隔夜' : '14:55 Decision: Hold Overnight',
        detail:
          lang === 'zh'
            ? '已选择保留现有持仓至收盘。'
            : 'Selected holding current positions into the close.',
      },
      ...session.events,
    ],
  };
}

export function stepMinute(session: SessionState, lang: Language = 'en'): SessionState {
  if (session.status !== 'active') return { ...session, playing: false };
  if (session.currentIndex >= 239) {
    return { ...session, status: 'completed', playing: false };
  }

  const nextIdx = session.currentIndex + 1;
  const nextBar = session.scenario.intradayBars[nextIdx];
  const nextClock = nextBar.clock;
  const quotes = buildOptionChainAtMinute(session.scenario, nextIdx, session.settings.broker);
  const qMap = getQuoteMap(quotes);

  let cash = session.cash;
  let totalFrictionCost = session.totalFrictionCost;
  let fills = session.fills;
  let positions: Record<string, Position> = {};
  for (const [k, v] of Object.entries(session.positions)) {
    const q = qMap.get(k);
    positions[k] = q ? { ...v, lastMarkPrice: q.price } : { ...v };
  }

  const events = [...session.events];
  const updatedOrders: PendingOrder[] = [];

  // 1. Fill pending orders placed BEFORE nextIdx (no look-ahead)
  for (const ord of session.pendingOrders) {
    if (ord.status === 'pending' && ord.placedAtIndex < nextIdx) {
      const res = executeFillAtMinute(
        cash,
        positions,
        totalFrictionCost,
        fills,
        ord.legs,
        ord.batchCount,
        quotes,
        nextIdx,
        nextClock,
        session.settings,
        ord.note || (lang === 'zh' ? '分钟收盘撮合' : 'Next-minute fill')
      );
      cash = res.cash;
      positions = res.positions;
      totalFrictionCost = res.totalFrictionCost;
      fills = res.fills;
      updatedOrders.push({ ...ord, status: 'filled' });
      events.unshift({
        id: makeId('evt'),
        clock: nextClock,
        kind: 'fill',
        title: lang === 'zh' ? '委托成交' : 'Order Filled',
        detail:
          lang === 'zh'
            ? `委托 ${ord.legs.length} 条腿已在 ${nextClock} 收盘价成交。`
            : `${ord.legs.length} leg(s) filled at ${nextClock} close.`,
      });
    } else {
      updatedOrders.push(ord);
    }
  }

  // 2. Recompute live metrics and check forced liquidation / loss limit
  let metrics = computeRiskMetrics(
    cash,
    positions,
    quotes,
    session.settings,
    session.scenario.prevClose,
    nextBar.close
  );

  let status: SessionState['status'] = session.status;
  let playing = session.playing;
  let tailDecision = session.tailDecision;

  if (metrics.liveRiskPct >= session.settings.forceLiquidatePct && Object.keys(positions).length > 0) {
    const closeLegs = buildCloseAllLegs(positions);
    const liqRes = executeFillAtMinute(
      cash,
      positions,
      totalFrictionCost,
      fills,
      closeLegs,
      1,
      quotes,
      nextIdx,
      nextClock,
      session.settings,
      lang === 'zh' ? '风控强平' : 'Forced Liquidation'
    );
    cash = liqRes.cash;
    positions = liqRes.positions;
    totalFrictionCost = liqRes.totalFrictionCost;
    fills = liqRes.fills;
    metrics = computeRiskMetrics(
      cash,
      positions,
      quotes,
      session.settings,
      session.scenario.prevClose,
      nextBar.close
    );
    status = 'liquidated';
    playing = false;
    events.unshift({
      id: makeId('evt'),
      clock: nextClock,
      kind: 'risk',
      title: lang === 'zh' ? '触发 95% 风险度强平' : 'Forced Liquidation Triggered',
      detail:
        lang === 'zh'
          ? `实时风险度突破 ${session.settings.forceLiquidatePct}% 阈值，系统已强制全平所有持仓。`
          : `Live risk breached ${session.settings.forceLiquidatePct}% limit; all positions forcibly closed.`,
    });
  } else {
    const drawdownFromInitialPct =
      ((session.settings.capital - metrics.netEquity) / session.settings.capital) * 100;
    if (drawdownFromInitialPct >= session.settings.lossLimitPct) {
      if (Object.keys(positions).length > 0) {
        const closeLegs = buildCloseAllLegs(positions);
        const stopRes = executeFillAtMinute(
          cash,
          positions,
          totalFrictionCost,
          fills,
          closeLegs,
          1,
          quotes,
          nextIdx,
          nextClock,
          session.settings,
          lang === 'zh' ? '本金止损平仓' : 'Loss Limit Close'
        );
        cash = stopRes.cash;
        positions = stopRes.positions;
        totalFrictionCost = stopRes.totalFrictionCost;
        fills = stopRes.fills;
        metrics = computeRiskMetrics(
          cash,
          positions,
          quotes,
          session.settings,
          session.scenario.prevClose,
          nextBar.close
        );
      }
      status = 'loss_stopped';
      playing = false;
      events.unshift({
        id: makeId('evt'),
        clock: nextClock,
        kind: 'risk',
        title: lang === 'zh' ? '触发本金亏损止损线' : 'Capital Loss Limit Reached',
        detail:
          lang === 'zh'
            ? `净资产较初始本金回撤达到 ${session.settings.lossLimitPct}%，本局结束。`
            : `Equity fell by >= ${session.settings.lossLimitPct}% of initial capital; session halted.`,
      });
    }
  }

  // 3. 14:55 EOD Decision Pause (only if active and holding positions)
  if (status === 'active' && nextClock === '14:55' && tailDecision === 'pending') {
    if (Object.keys(positions).length === 0) {
      tailDecision = 'skipped_flat';
      // Cancel any resting orders when flat at 14:55
      for (const o of updatedOrders) {
        if (o.status === 'pending') o.status = 'cancelled';
      }
    } else {
      status = 'paused_1455';
      playing = false;
      events.unshift({
        id: makeId('evt'),
        clock: nextClock,
        kind: 'tail',
        title: lang === 'zh' ? '14:55 尾盘决策暂停' : '14:55 EOD Decision Pause',
        detail:
          lang === 'zh'
            ? '距离收盘仅剩 5 分钟，请选择全平离场或保留持仓隔夜。'
            : '5 minutes to close: choose to Close All or Hold Overnight.',
      });
    }
  }

  if (status === 'active' && nextIdx >= 239) {
    status = 'completed';
    playing = false;
    events.unshift({
      id: makeId('evt'),
      clock: nextClock,
      kind: 'info',
      title: lang === 'zh' ? '全天收盘结算' : 'Market Close Reached',
      detail:
        lang === 'zh'
          ? `收盘净资产 ${metrics.netEquity.toLocaleString()}，点击“结束并生成 AI 教练复盘”查看行为评分。`
          : `Session closed at ${metrics.netEquity.toLocaleString()} equity. Open Coach tab for full AI review.`,
    });
  }

  const peakLiveRiskPct = Math.max(session.peakLiveRiskPct, metrics.liveRiskPct);
  const peakEquity = Math.max(session.peakEquity, metrics.netEquity);
  const ddPct = peakEquity > 0 ? Math.round(((peakEquity - metrics.netEquity) / peakEquity) * 10000) / 100 : 0;
  const maxDrawdownPct = Math.max(session.maxDrawdownPct, ddPct);

  return {
    ...session,
    currentIndex: nextIdx,
    status,
    playing,
    tailDecision,
    cash,
    totalFrictionCost,
    peakLiveRiskPct,
    peakEquity,
    maxDrawdownPct,
    positions,
    pendingOrders: updatedOrders,
    fills,
    events: events.slice(0, 80),
    curve: [...session.curve, { index: nextIdx, clock: nextClock, equity: metrics.netEquity, liveRiskPct: metrics.liveRiskPct }],
  };
}

export function exportFillsCsv(session: SessionState): string {
  const header = 'clock,contract,kind,strike,expiry,side,action,qty,fill_price,slippage,commission,cash_flow,note';
  const rows = session.fills
    .slice()
    .reverse()
    .map(
      (f) =>
        `${f.clock},${f.contractId},${f.kind},${f.strike},${f.expiry},${f.side},${f.action},${f.qty},${f.fillPrice},${f.slippageCost},${f.commissionCost},${f.cashFlow},"${f.note}"`
    );
  return [header, ...rows].join('\n');
}
