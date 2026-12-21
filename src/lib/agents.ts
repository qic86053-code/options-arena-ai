import { computeBlackScholes, computeShortOptionMargin, getBrokerMarginFactor } from './bsPricing';
import { buildOptionChainAtMinute } from './scenarios';
import { computeRiskMetrics, previewBasket } from './simEngine';
import {
  AgentTraceEvent,
  AiSettings,
  BasketLeg,
  BehavioralScorecard,
  EodAdvice,
  Language,
  SentinelVerdict,
  SessionState,
  StressScenarioRow,
} from './types';

function makeTrace(
  clock: string,
  agent: AgentTraceEvent['agent'],
  tool: string,
  inputs: Record<string, unknown>,
  outputs: Record<string, unknown>
): AgentTraceEvent {
  return {
    id: `tr_${Math.random().toString(36).slice(2, 10)}`,
    timestamp: new Date().toISOString().slice(11, 19),
    clock,
    agent,
    tool,
    inputs,
    outputs,
  };
}

function simulateSpotIvShock(
  session: SessionState,
  candidatePositions: SessionState['positions'],
  candidateCash: number,
  spotShockPct: number,
  ivShockAbs: number
): StressScenarioRow {
  const bar = session.scenario.intradayBars[session.currentIndex];
  const shockedSpot = Math.max(0.5, Math.round(bar.close * (1 + spotShockPct / 100) * 1000) / 1000);
  const currentQuotes = buildOptionChainAtMinute(
    session.scenario,
    session.currentIndex,
    session.settings.broker
  );
  const qMap = new Map(currentQuotes.map((q) => [q.contractId, q]));

  let longVal = 0;
  let shortLiab = 0;
  let liveMargin = 0;

  for (const pos of Object.values(candidatePositions)) {
    if (pos.netQty === 0) continue;
    const baseQ = qMap.get(pos.contractId);
    const baseIv = baseQ ? baseQ.iv : bar.ivBase;
    const shockedIv = Math.max(0.08, baseIv + ivShockAbs);
    const dte = baseQ ? baseQ.dte : pos.dte;
    const bs = computeBlackScholes(shockedSpot, pos.strike, dte, shockedIv, pos.kind);
    const absQty = Math.abs(pos.netQty);

    if (pos.netQty > 0) {
      longVal += bs.price * pos.multiplier * absQty;
    } else {
      shortLiab += bs.price * pos.multiplier * absQty;
      const factor = getBrokerMarginFactor(session.settings.broker, pos.kind, dte);
      liveMargin +=
        computeShortOptionMargin(bs.price, shockedSpot, pos.kind, pos.strike, pos.multiplier, factor) *
        absQty;
    }
  }

  const equity = Math.round((candidateCash + longVal - shortLiab) * 100) / 100;
  const denom = candidateCash - shortLiab;
  const riskPct =
    liveMargin === 0
      ? 0
      : denom <= 0
        ? 999
        : Math.round((liveMargin / denom) * 10000) / 100;

  const label = `${spotShockPct > 0 ? '+' : ''}${spotShockPct}% Spot${
    ivShockAbs > 0 ? ` / +${Math.round(ivShockAbs * 100)}v IV` : ''
  }`;

  return {
    label,
    spotShockPct,
    ivShockAbs,
    projectedEquity: equity,
    projectedPnl: Math.round((equity - session.settings.capital) * 100) / 100,
    projectedLiveRiskPct: riskPct,
    breachesLiquidation: riskPct >= session.settings.forceLiquidatePct,
  };
}

/**
 * Scales existing staged basket legs by batchCount before appending a hypothetical leg
 * so stress-testing an additional position never drops existing batch multipliers.
 */
export function composeHypotheticalStressLegs(
  existingLegs: BasketLeg[],
  existingBatchCount: number,
  extraLeg: BasketLeg
): BasketLeg[] {
  const safeBatch = Math.max(1, Math.round(existingBatchCount || 1));
  const scaledExisting = existingLegs.map((leg) => ({
    ...leg,
    qtyPerLot: Math.max(1, Math.round(leg.qtyPerLot * safeBatch)),
  }));
  return [...scaledExisting, { ...extraLeg }];
}

/**
 * Agent 1: Pre-Trade Risk Sentinel
 * Evaluates staged legs + runs spot/IV shock grid to flag liquidation cliffs before clicking Submit.
 */
export function runRiskSentinelAgent(
  session: SessionState,
  legs: BasketLeg[],
  batchCount: number,
  lang: Language
): SentinelVerdict {
  const isZh = lang === 'zh';
  const clock = session.scenario.intradayBars[session.currentIndex].clock;
  const quotes = buildOptionChainAtMinute(session.scenario, session.currentIndex, session.settings.broker);
  const qMap = new Map(quotes.map((q) => [q.contractId, q]));
  const preview = previewBasket(session, legs, batchCount, lang);

  // Construct simulated post-trade portfolio for shock testing
  const simPositions = { ...session.positions };
  let simCash = session.cash;
  const halfFriction = (session.settings.slippagePerLot + session.settings.commissionPerLot) / 2;

  for (const leg of legs) {
    const q = qMap.get(leg.contractId);
    if (!q) continue;
    const qty = Math.max(1, Math.round(leg.qtyPerLot * batchCount));
    const premium = q.price * q.multiplier * qty;
    simCash += leg.side === 'buy' ? -(premium + halfFriction * qty) : premium - halfFriction * qty;
    const signed = leg.side === 'buy' ? qty : -qty;
    const cur = simPositions[leg.contractId];
    if (!cur) {
      simPositions[leg.contractId] = {
        contractId: leg.contractId,
        expiry: leg.expiry,
        kind: leg.kind,
        strike: leg.strike,
        multiplier: q.multiplier,
        netQty: signed,
        avgEntryPrice: q.price,
        lastMarkPrice: q.price,
        prevClosePrice: q.prevClosePrice,
        dte: q.dte,
      };
    } else {
      const nextQty = cur.netQty + signed;
      if (nextQty === 0) delete simPositions[leg.contractId];
      else simPositions[leg.contractId] = { ...cur, netQty: nextQty };
    }
  }

  const shocks: Array<[number, number]> = [
    [-5, 0.08],
    [-3, 0.04],
    [0, 0],
    [3, 0],
    [5, 0.02],
  ];
  const stressRows = shocks.map(([s, iv]) =>
    simulateSpotIvShock(session, simPositions, simCash, s, iv)
  );
  const worstRow = stressRows.reduce((a, b) =>
    b.projectedLiveRiskPct > a.projectedLiveRiskPct ? b : a
  );

  let level: SentinelVerdict['level'] = 'SAFE';
  let headline = isZh ? '风控状态：安全可控' : 'Risk Status: Controlled';
  let summary = isZh
    ? `预计成交后开仓风险度 ${preview.postMetrics.openingRiskPct}%、实时风险度 ${preview.postMetrics.liveRiskPct}%，±5% 压力测试未触发强平。`
    : `Post-trade opening risk ${preview.postMetrics.openingRiskPct}% and live risk ${preview.postMetrics.liveRiskPct}%; portfolio survives ±5% spot/IV shocks.`;

  const hasOpenPositions = Object.values(simPositions).some((p) => p.netQty !== 0);

  if (legs.length === 0 && !hasOpenPositions) {
    level = 'SAFE';
    headline = isZh ? '哨兵待命：空仓无保证金敞口' : 'Sentinel Standby: Zero Open Exposure';
    summary = isZh
      ? '当前空仓且无预备委托。在左侧 T 型链点选 买(B) 或 卖(S) 后，将立即执行 ±5% 标的与波动率联合压测。'
      : 'Flat account with no staged legs. Pick B/S on the T-Quote chain to trigger live ±5% spot & IV margin stress testing.';
  } else if (
    (legs.length > 0 && !preview.valid) ||
    worstRow.breachesLiquidation ||
    preview.postMetrics.liveRiskPct >= 85
  ) {
    level = 'DANGER';
    headline = isZh ? '高危预警：可能触发拒单或强平悬崖' : 'DANGER: Cap Breach or Liquidation Cliff';
    summary =
      legs.length > 0 && preview.error
        ? preview.error
        : isZh
          ? `若标的出现 ${worstRow.label}，组合实时风险度将飙升至 ${worstRow.projectedLiveRiskPct}%，直接触发 ${session.settings.forceLiquidatePct}% 强平线！建议减半份数或买入保护腿。`
          : `Under ${worstRow.label}, live risk spikes to ${worstRow.projectedLiveRiskPct}%, breaching your ${session.settings.forceLiquidatePct}% forced-liquidation line. Cut size or add protective wings.`;
  } else if (
    preview.postMetrics.openingRiskPct >= 60 ||
    worstRow.projectedLiveRiskPct >= 75
  ) {
    level = 'CAUTION';
    headline = isZh ? '谨慎提示：保证金缓冲偏薄' : 'CAUTION: Thin Margin Buffer';
    summary = isZh
      ? `成交后开仓风险度 ${preview.postMetrics.openingRiskPct}%；极端情境（${worstRow.label}）下风险度将升至 ${worstRow.projectedLiveRiskPct}%，请预留加仓/补救空间。`
      : `Opening risk reaches ${preview.postMetrics.openingRiskPct}%, climbing to ${worstRow.projectedLiveRiskPct}% under ${worstRow.label}. Keep reserve margin for adjustments.`;
  }

  const trace: AgentTraceEvent[] = [
    makeTrace(
      clock,
      'Risk Sentinel',
      'computeBasketMarginImpact',
      { legs: legs.length, batchCount, broker: session.settings.broker },
      {
        valid: preview.valid,
        postOpeningRiskPct: preview.postMetrics.openingRiskPct,
        postLiveRiskPct: preview.postMetrics.liveRiskPct,
        netPremiumCashFlow: preview.netPremiumCashFlow,
      }
    ),
    makeTrace(
      clock,
      'Risk Sentinel',
      'simulateSpotIvShockGrid',
      { shocks: shocks.map(([s, iv]) => `${s}%/${Math.round(iv * 100)}v`) },
      {
        verdict: level,
        worstScenario: worstRow.label,
        worstLiveRiskPct: worstRow.projectedLiveRiskPct,
        breachesLiquidation: worstRow.breachesLiquidation,
      }
    ),
  ];

  return {
    level,
    headline,
    summary,
    postTradeOpeningRiskPct: preview.postMetrics.openingRiskPct,
    postTradeLiveRiskPct: preview.postMetrics.liveRiskPct,
    netPremiumCashFlow: preview.netPremiumCashFlow,
    stressRows,
    trace,
  };
}

/**
 * Agent 2: 14:55 EOD Strategist
 * Contrasts immediate close-all friction vs overnight gap survival.
 */
export function runEodStrategistAgent(session: SessionState, lang: Language): EodAdvice {
  const isZh = lang === 'zh';
  const clock = session.scenario.intradayBars[session.currentIndex].clock;
  const openPos = Object.values(session.positions).filter((p) => p.netQty !== 0);
  const totalLots = openPos.reduce((acc, p) => acc + Math.abs(p.netQty), 0);
  const estimatedCloseSlippage = Math.round(
    totalLots * ((session.settings.slippagePerLot + session.settings.commissionPerLot) / 2) * 100
  ) / 100;

  const downShock = simulateSpotIvShock(session, session.positions, session.cash, -3, 0.05);
  const upShock = simulateSpotIvShock(session, session.positions, session.cash, 3, 0.02);
  const worstRisk = Math.max(downShock.projectedLiveRiskPct, upShock.projectedLiveRiskPct);
  const hasShort = openPos.some((p) => p.netQty < 0);

  const recommendedAction: EodAdvice['recommendedAction'] =
    worstRisk >= 78 || hasShort ? 'close_all' : 'hold_overnight';

  const headline =
    recommendedAction === 'close_all'
      ? isZh
        ? '建议：14:55 全平离场（优先避开隔夜跳空悬崖）'
        : 'Recommendation: Close All Before 15:00 (Avoid Overnight Gap)'
      : isZh
        ? '建议：可保留隔夜（买方/低风险度占优）'
        : 'Recommendation: Holding Overnight Is Tolerable';

  const closeAllSummary = isZh
    ? `立即全部平仓预计新增摩擦成本约 ${estimatedCloseSlippage.toFixed(0)} 元（共 ${totalLots} 张），但可 100% 锁定当日净值、归零隔夜跳空强平风险。`
    : `Closing ${totalLots} contract(s) adds ~${estimatedCloseSlippage.toFixed(0)} in exit friction, completely eliminating overnight gap & morning illiquidity risk.`;

  const holdOvernightSummary = isZh
    ? `若隔夜低开或高开 ±3%（叠加波动率变化），组合最差实时风险度预计达 ${worstRisk}%（强平线 ${session.settings.forceLiquidatePct}%）。`
    : `Under a ±3% overnight gap, projected worst live risk reaches ${worstRisk}% vs your ${session.settings.forceLiquidatePct}% forced liquidation line.`;

  const trace: AgentTraceEvent[] = [
    makeTrace(
      clock,
      'EOD Strategist',
      'compareCloseVsOvernight',
      { totalLots, hasShort, gapScenarioPct: '±3%' },
      {
        estimatedCloseSlippage,
        overnightWorstRiskPct: worstRisk,
        recommendedAction,
      }
    ),
  ];

  return {
    recommendedAction,
    headline,
    closeAllSummary,
    holdOvernightSummary,
    estimatedCloseSlippage,
    overnightShockWorstRiskPct: worstRisk,
    trace,
  };
}

/**
 * Agent 3: Post-Session Behavioral Coach
 * Scores discipline, slippage efficiency, drawdown control, and decision tempo.
 */
export function runBehavioralCoachAgent(
  session: SessionState,
  lang: Language
): BehavioralScorecard {
  const isZh = lang === 'zh';
  const clock = session.scenario.intradayBars[session.currentIndex].clock;
  const quotes = buildOptionChainAtMinute(session.scenario, session.currentIndex, session.settings.broker);
  const liveSpot = session.scenario.intradayBars[session.currentIndex].close;
  const metrics = computeRiskMetrics(
    session.cash,
    session.positions,
    quotes,
    session.settings,
    session.scenario.prevClose,
    liveSpot
  );

  // Score calculations (0..100)
  let riskDiscipline = 95;
  if (session.status === 'liquidated') riskDiscipline = 28;
  else if (session.peakLiveRiskPct >= 85) riskDiscipline = 55;
  else if (session.peakLiveRiskPct >= 70) riskDiscipline = 76;

  const frictionPct = (session.totalFrictionCost / session.settings.capital) * 100;
  const slippageEfficiency = Math.max(35, Math.min(98, Math.round(96 - frictionPct * 12)));
  const drawdownControl = Math.max(25, Math.min(98, Math.round(98 - session.maxDrawdownPct * 1.4)));
  const decisionTempo = session.fills.length === 0 ? 60 : session.fills.length <= 12 ? 90 : 72;

  const avg = (riskDiscipline + slippageEfficiency + drawdownControl + decisionTempo) / 4;
  const overallGrade: BehavioralScorecard['overallGrade'] =
    avg >= 88 ? 'S' : avg >= 76 ? 'A' : avg >= 62 ? 'B' : 'C';

  // Find largest negative cash outflow or friction fill
  const worstFill = session.fills.reduce<typeof session.fills[0] | null>((acc, cur) => {
    if (!acc) return cur;
    return cur.cashFlow < acc.cashFlow ? cur : acc;
  }, null);

  const worstFillSummary = worstFill
    ? isZh
      ? `${worstFill.clock} ${worstFill.side === 'buy' ? '买入' : '卖出'} ${worstFill.qty} 张 ${worstFill.kind === 'C' ? '认购' : '认沽'}@${worstFill.fillPrice}（滑点+佣金 ${(worstFill.slippageCost + worstFill.commissionCost).toFixed(1)}）`
      : `${worstFill.clock} ${worstFill.side.toUpperCase()} ${worstFill.qty}x ${worstFill.kind}@${worstFill.strike} (${worstFill.fillPrice}, friction ${(worstFill.slippageCost + worstFill.commissionCost).toFixed(1)})`
    : null;

  const pnlSign = metrics.cumulativePnl >= 0 ? '+' : '';
  const headline = isZh
    ? `本局交易行为评级 ${overallGrade} · 净盈亏 ${pnlSign}${metrics.cumulativePnl.toLocaleString()}`
    : `Session Grade ${overallGrade} · Net PnL ${pnlSign}${metrics.cumulativePnl.toLocaleString()}`;

  const summary = isZh
    ? `共执行 ${session.fills.length} 笔成交，累计滑点与佣金摩擦 ${session.totalFrictionCost.toFixed(1)} 元，盘中最高实时风险度 ${session.peakLiveRiskPct.toFixed(1)}%，最大回撤 ${session.maxDrawdownPct.toFixed(1)}%。`
    : `Executed ${session.fills.length} fill(s) with ${session.totalFrictionCost.toFixed(1)} total friction, ${session.peakLiveRiskPct.toFixed(1)}% peak live risk, and ${session.maxDrawdownPct.toFixed(1)}% max drawdown.`;

  const highlights: string[] = [
    isZh
      ? `风险度峰值控制：${session.peakLiveRiskPct.toFixed(1)}%（安全红线 ${session.settings.forceLiquidatePct}%）`
      : `Peak Live Risk: ${session.peakLiveRiskPct.toFixed(1)}% (Liquidation ceiling ${session.settings.forceLiquidatePct}%)`,
    isZh
      ? `交易摩擦占比：占初始本金 ${frictionPct.toFixed(2)}%`
      : `Friction Drag: ${frictionPct.toFixed(2)}% of initial capital`,
  ];

  const coachingTakeaways: string[] = [];
  if (session.status === 'liquidated' || session.peakLiveRiskPct >= 85) {
    coachingTakeaways.push(
      isZh
        ? '卖方开仓前请优先观察 Sentinel 的 -5% 暴跌压力测试；当单边急跌叠加 IV 飙升时，必须提前减仓或挂买方保护腿。'
        : 'Check the Sentinel -5% shock test before selling puts/calls; rising IV during a selloff expands live margin exponentially.'
    );
  }
  if (frictionPct > 0.6 || session.fills.length > 12) {
    coachingTakeaways.push(
      isZh
        ? '本局换手偏高导致滑点+佣金吞噬明显，建议减少盘中情绪化追单，优先使用多腿组合单一次成交。'
        : 'High turnover dragged down net return via slippage/fees. Batch multi-leg entries cleanly instead of chasing minute ticks.'
    );
  }
  if (coachingTakeaways.length === 0) {
    coachingTakeaways.push(
      isZh
        ? '仓位与风控纪律保持得非常克制；下一局可尝试“经典关卡 1（高开诱多急跌）”或“近月 1.6 倍保证金关卡”挑战极限承压。'
        : 'Disciplined sizing and low friction drag. Next, stress-test your process on Boss 1 (Flash Crash) or Boss 2 (2 DTE Gamma Squeeze).'
    );
  }

  const trace: AgentTraceEvent[] = [
    makeTrace(
      clock,
      'Behavioral Coach',
      'auditSessionLedger',
      { fills: session.fills.length, status: session.status },
      {
        overallGrade,
        netPnl: metrics.cumulativePnl,
        peakLiveRiskPct: session.peakLiveRiskPct,
        maxDrawdownPct: session.maxDrawdownPct,
        totalFrictionCost: session.totalFrictionCost,
      }
    ),
  ];

  return {
    engine: 'instant',
    overallGrade,
    scores: {
      riskDiscipline,
      slippageEfficiency,
      drawdownControl,
      decisionTempo,
    },
    headline,
    summary,
    highlights,
    coachingTakeaways,
    worstFillSummary,
    trace,
  };
}

export async function enhanceCoachWithLLM(
  session: SessionState,
  baseCoach: BehavioralScorecard,
  aiSettings: AiSettings,
  lang: Language
): Promise<BehavioralScorecard> {
  if (!aiSettings.apiKey.trim()) {
    throw new Error(lang === 'zh' ? '请先在 AI 设置中输入 API Key。' : 'Please enter an API key in AI Settings.');
  }

  const clock = session.scenario.intradayBars[session.currentIndex].clock;
  const targetLang = lang === 'zh' ? 'Simplified Chinese (简体中文)' : 'English';
  const prompt = `You are a quantitative options risk coach reviewing a trader's blind simulation session.
Use strictly the verified numbers below. Never invent prices or fills, and never give buy/sell investment advice.
Respond in ${targetLang} as strict JSON with keys:
- "summary": string (2-3 crisp sentences diagnosing risk sizing, friction drag, and timing)
- "coachingTakeaways": string[] (3 concrete risk-discipline takeaways for their next session)

Session Stats:
Scenario: ${session.scenario.titleEn} (${session.scenario.difficulty})
Current Clock: ${clock} | Status: ${session.status} | Tail Decision: ${session.tailDecision}
Base Grade: ${baseCoach.overallGrade} | Scores: ${JSON.stringify(baseCoach.scores)}
Base Summary: ${baseCoach.summary}
Recent Fills (up to 8): ${JSON.stringify(session.fills.slice(0, 8))}`;

  let text = '';
  let providerLabel = '';

  if (aiSettings.provider === 'gemini') {
    const model = aiSettings.model.trim() || 'gemini-2.0-flash';
    providerLabel = `Gemini (${model})`;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(aiSettings.apiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const json = await res.json();
    text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else {
    const endpoint =
      aiSettings.provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : aiSettings.provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : aiSettings.customEndpoint.trim();
    if (!endpoint) throw new Error('Missing custom endpoint URL');
    const model =
      aiSettings.model.trim() ||
      (aiSettings.provider === 'openrouter' ? 'openai/gpt-4o-mini' : 'gpt-4o-mini');
    providerLabel = `${aiSettings.provider.toUpperCase()} (${model})`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiSettings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const json = await res.json();
    text = json?.choices?.[0]?.message?.content || '';
  }

  const parsed = JSON.parse(
    text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim()
  );

  return {
    ...baseCoach,
    engine: 'llm',
    providerLabel,
    summary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : baseCoach.summary,
    coachingTakeaways:
      Array.isArray(parsed.coachingTakeaways) && parsed.coachingTakeaways.length > 0
        ? parsed.coachingTakeaways.map(String)
        : baseCoach.coachingTakeaways,
    trace: [
      ...baseCoach.trace,
      makeTrace(clock, 'Behavioral Coach', 'enhanceCoachWithLLM', { providerLabel }, { status: 'ok' }),
    ],
  };
}
