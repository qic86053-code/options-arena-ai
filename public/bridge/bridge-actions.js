// Public read-only bridge actions shared with external Open Agentic Websites via action-bridge.html.
// Runs inside a hidden cross-origin iframe without needing the full React cockpit mounted.
// Uses the exact same deterministic Black-Scholes, SSE/SZSE margin, scenario minute-0 pricing,
// and Spot×IV shock math as the main OptionsArena AI cockpit (src/lib/*).

const DEFAULT_CAPITAL = 100000;
const DEFAULT_BROKER = "guojin";
const DEFAULT_SCENARIO_ID = "flash_crash_boss";
const SLIPPAGE_PER_LOT = 7;
const COMMISSION_PER_LOT = 2;
const OPENING_CAP_PCT = 80;
const BLOCK_SHORT_OPEN_PCT = 85;
const FORCE_LIQUIDATE_PCT = 95;
const SAFETY_FACTOR = 1.05;

const PUBLIC_SCENARIOS = [
  {
    id: "flash_crash_boss",
    seed: 20261204,
    symbol: "159915",
    name: "ChiNext 50 ETF (Synthetic)",
    title: "Boss 1: Gap-Up Bull Trap -> -4.8% Cascade",
    difficulty: "Extreme",
    profile: "flash_crash",
    prevClose: 2.68,
    frontDte: 12,
    nextDte: 40,
    baseIvPct: 24.0,
    multiplier: 10000,
  },
  {
    id: "theta_chop_day",
    seed: 20261118,
    symbol: "510300",
    name: "CSI 300 ETF (Synthetic)",
    title: "Level 2: Range-Bound IV Crush Day",
    difficulty: "Medium",
    profile: "range_crush",
    prevClose: 3.92,
    frontDte: 16,
    nextDte: 44,
    baseIvPct: 21.0,
    multiplier: 10000,
  },
  {
    id: "expiry_pin_sprint",
    seed: 20261028,
    symbol: "510050",
    name: "SSE 50 ETF (Synthetic)",
    title: "Boss 2: Near-Expiry Gamma & Margin Squeeze",
    difficulty: "Hard",
    profile: "expiry_sprint",
    prevClose: 2.75,
    frontDte: 2,
    nextDte: 30,
    baseIvPct: 19.0,
    multiplier: 10000,
  },
  {
    id: "v_reversal_whipsaw",
    seed: 20261105,
    symbol: "588000",
    name: "STAR 50 ETF (Synthetic)",
    title: "Level 4: Morning Panic Drop & Afternoon V-Reversal",
    difficulty: "Hard",
    profile: "v_reversal",
    prevClose: 1.05,
    frontDte: 14,
    nextDte: 42,
    baseIvPct: 29.0,
    multiplier: 10000,
  },
  {
    id: "blind_random",
    seed: 20261209,
    symbol: "510500",
    name: "CSI 500 ETF (Synthetic)",
    title: "Blind Mode: Unlabeled Historical Regime",
    difficulty: "Blind",
    profile: "mystery",
    prevClose: 5.85,
    frontDte: 10,
    nextDte: 38,
    baseIvPct: 22.0,
    multiplier: 10000,
  },
];

const PUBLIC_RULES = {
  marginFormula:
    "SSE/SZSE: [price + max(0.12*spot - OTM, 0.07*K_ref)] * multiplier * factor (Put capped at strike)",
  openingCapPct: OPENING_CAP_PCT,
  blockShortOpenPct: BLOCK_SHORT_OPEN_PCT,
  forceLiquidatePct: FORCE_LIQUIDATE_PCT,
  safetyFactor: SAFETY_FACTOR,
  slippagePerLot: SLIPPAGE_PER_LOT,
  commissionPerLot: COMMISSION_PER_LOT,
  replayPresetsMinutes: [20, 30, 60, 120, 240],
  brokerFactors: {
    guojin: { normal: 1.2, callNearExpiry: 1.3, putNearExpiry: 1.6 },
    galaxy: { normal: 1.2, e3ToE7: 1.3, e0ToE2: 1.4 },
  },
  unsupported: [
    "live brokerage execution or real money orders",
    "real-time exchange market data feeds",
    "financial or investment advice",
  ],
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalCdf(x) {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

function normalPdf(x) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function computeBlackScholes(spot, strike, dteDays, iv, kind, rate = 0.02) {
  const T = Math.max(dteDays, 0.25) / 365;
  const sigma = Math.max(iv, 0.03);
  const sqrtT = Math.sqrt(T);
  const sigSqrtT = sigma * sqrtT;

  const d1 = (Math.log(spot / strike) + (rate + 0.5 * sigma * sigma) * T) / sigSqrtT;
  const d2 = d1 - sigSqrtT;
  const df = Math.exp(-rate * T);

  const nd1 = normalCdf(d1);
  const nd2 = normalCdf(d2);
  const pdfD1 = normalPdf(d1);

  const price =
    kind === "C"
      ? Math.max(0.0005, spot * nd1 - strike * df * nd2)
      : Math.max(0.0005, strike * df * normalCdf(-d2) - spot * normalCdf(-d1));

  const delta = kind === "C" ? nd1 : nd1 - 1;
  const gamma = pdfD1 / (spot * sigSqrtT);
  const thetaAnnual =
    kind === "C"
      ? -(spot * pdfD1 * sigma) / (2 * sqrtT) - rate * strike * df * nd2
      : -(spot * pdfD1 * sigma) / (2 * sqrtT) + rate * strike * df * normalCdf(-d2);
  const theta = thetaAnnual / 365;
  const vega = (spot * pdfD1 * sqrtT) / 100;

  return {
    price: Math.round(price * 10000) / 10000,
    delta: Math.round(delta * 1000) / 1000,
    gamma: Math.round(gamma * 1000) / 1000,
    theta: Math.round(theta * 10000) / 10000,
    vega: Math.round(vega * 10000) / 10000,
  };
}

function getBrokerMarginFactor(broker, kind, dte) {
  if (broker === "guojin") {
    if (dte <= 5) return kind === "P" ? 1.6 : 1.3;
    return 1.2;
  }
  if (dte <= 2) return 1.4;
  if (dte <= 7) return 1.3;
  return 1.2;
}

function computeShortOptionMargin(price, spot, kind, strike, multiplier, factor) {
  const otm = kind === "C" ? Math.max(strike - spot, 0) : Math.max(spot - strike, 0);
  const baseFloor = 0.07 * (kind === "C" ? spot : strike);
  let unitMargin = price + Math.max(0.12 * spot - otm, baseFloor);
  if (kind === "P") {
    unitMargin = Math.min(unitMargin, strike);
  }
  return Math.round(unitMargin * multiplier * factor * 100) / 100;
}

function getStrikeGrid(prevClose) {
  const step = prevClose >= 4.5 ? 0.1 : prevClose >= 2.0 ? 0.05 : 0.025;
  const center = Math.round(prevClose / step) * step;
  const strikes = [];
  for (let k = -4; k <= 4; k += 1) {
    strikes.push(Math.round((center + k * step) * 1000) / 1000);
  }
  return strikes;
}

function buildMinuteZeroBar(scenario) {
  const rng = mulberry32(scenario.seed);
  const ivRng = mulberry32(scenario.seed + 777);
  const baseIv = scenario.baseIvPct / 100;

  let price = scenario.prevClose;
  if (scenario.profile === "flash_crash") price = scenario.prevClose * 1.016;
  if (scenario.profile === "v_reversal") price = scenario.prevClose * 0.992;
  if (scenario.profile === "expiry_sprint") price = scenario.prevClose * 1.003;

  let liveIv =
    scenario.profile === "flash_crash"
      ? baseIv + 0.006
      : scenario.profile === "v_reversal"
        ? baseIv + 0.008
        : baseIv + 0.004;

  const open = Math.round(price * 1000) / 1000;
  let drift = 0;
  let volScale = 0.0014;
  let targetIv = baseIv;

  if (scenario.profile === "flash_crash") {
    drift = 0.00025;
    targetIv = baseIv + 0.006;
  } else if (scenario.profile === "range_crush") {
    const meanReversion = (scenario.prevClose - price) / scenario.prevClose;
    drift = meanReversion * 0.03;
    volScale = 0.0009;
    targetIv = baseIv + 0.006;
  } else if (scenario.profile === "expiry_sprint") {
    drift = 0.00018;
    volScale = 0.0016;
    targetIv = baseIv;
  } else if (scenario.profile === "v_reversal") {
    drift = -0.00036;
    volScale = 0.0019;
    targetIv = baseIv + 0.008;
  } else {
    drift = 0;
    volScale = 0.0017;
    targetIv = baseIv + 0.004;
  }

  const shock = (rng() - 0.5) * 2 * volScale;
  const close = Math.max(1.2, Math.round(open * (1 + drift + shock) * 1000) / 1000);
  const wickUp = rng() * open * 0.0012;
  const wickDn = rng() * open * 0.0012;
  const high = Math.round((Math.max(open, close) + wickUp) * 1000) / 1000;
  const low = Math.round((Math.min(open, close) - wickDn) * 1000) / 1000;

  const barRet = (close - open) / open;
  const barRange = (high - low) / open;
  const leverage = barRet < 0 ? -barRet * 1.4 : -barRet * 0.7;
  const jitter = (ivRng() - 0.5) * 0.0045;
  liveIv = Math.max(
    0.1,
    Math.min(0.75, liveIv + (targetIv - liveIv) * 0.2 + leverage + barRange * 0.45 + jitter)
  );

  return {
    clock: "09:30",
    open,
    high,
    low,
    close,
    ivBase: Math.round(liveIv * 10000) / 10000,
  };
}

function buildMinuteZeroOptionChain(scenario, broker = DEFAULT_BROKER) {
  const bar = buildMinuteZeroBar(scenario);
  const spot = bar.close;
  const prevSpot = scenario.prevClose;
  const strikes = getStrikeGrid(prevSpot);
  const quotes = [];

  const expiries = [
    { bucket: "front", dte: scenario.frontDte },
    { bucket: "next", dte: scenario.nextDte },
  ];

  for (const { bucket, dte } of expiries) {
    const termIvAdj = bucket === "next" ? -0.015 : 0;
    const brokerCallFactor = getBrokerMarginFactor(broker, "C", dte);
    const brokerPutFactor = getBrokerMarginFactor(broker, "P", dte);

    for (const strike of strikes) {
      const moneyness = (strike - spot) / spot;
      const smile = 0.28 * moneyness * moneyness + (moneyness < 0 ? Math.abs(moneyness) * 0.18 : 0);
      const iv = Math.max(0.1, Math.round((bar.ivBase + termIvAdj + smile) * 1000) / 1000);

      const prevMoneyness = (strike - prevSpot) / prevSpot;
      const prevSmile =
        0.28 * prevMoneyness * prevMoneyness + (prevMoneyness < 0 ? Math.abs(prevMoneyness) * 0.18 : 0);
      const prevIv = Math.max(0.1, bar.ivBase + termIvAdj + prevSmile);

      for (const kind of ["C", "P"]) {
        const bs = computeBlackScholes(spot, strike, dte, iv, kind);
        const prevBs = computeBlackScholes(prevSpot, strike, dte, prevIv, kind);
        const factor = kind === "C" ? brokerCallFactor : brokerPutFactor;

        const openMarginPerLot = computeShortOptionMargin(
          prevBs.price,
          prevSpot,
          kind,
          strike,
          scenario.multiplier,
          factor
        );
        const liveMarginPerLot = computeShortOptionMargin(
          bs.price,
          spot,
          kind,
          strike,
          scenario.multiplier,
          factor
        );

        quotes.push({
          scenarioId: scenario.id,
          contractId: `${scenario.symbol}_${bucket}_${kind}_${strike}`,
          expiry: bucket,
          dte,
          kind,
          strike,
          multiplier: scenario.multiplier,
          price: bs.price,
          prevClosePrice: prevBs.price,
          iv,
          delta: bs.delta,
          openMarginPerLot,
          liveMarginPerLot,
          spot,
          prevSpot,
          factor,
        });
      }
    }
  }

  return quotes;
}

const ALL_MINUTE_ZERO_CHAINS = new Map();
const CONTRACT_LOOKUP = new Map();
for (const scenario of PUBLIC_SCENARIOS) {
  const chain = buildMinuteZeroOptionChain(scenario, DEFAULT_BROKER);
  ALL_MINUTE_ZERO_CHAINS.set(scenario.id, chain);
  for (const quote of chain) {
    CONTRACT_LOOKUP.set(quote.contractId, quote);
  }
}

function getPublicScenarioList() {
  return PUBLIC_SCENARIOS.map(({ seed, profile, multiplier, ...pub }) => pub);
}

export function registerActions(actions) {
  actions.register({
    name: "get_market_state",
    description:
      "Read OptionsArena AI's public synthetic training scenario catalog, SSE/SZSE margin rules, broker margin multipliers, replay duration presets, and the default 09:30 option chain with exact contractIds.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => {
      const sampleChain = (ALL_MINUTE_ZERO_CHAINS.get(DEFAULT_SCENARIO_ID) || []).map((q) => ({
        contractId: q.contractId,
        expiry: q.expiry,
        dte: q.dte,
        kind: q.kind,
        strike: q.strike,
        price: q.price,
        prevClosePrice: q.prevClosePrice,
        iv: q.iv,
        delta: q.delta,
        openMarginPerLot: q.openMarginPerLot,
        liveMarginPerLot: q.liveMarginPerLot,
      }));
      return {
        ok: true,
        mode: "public_bridge_catalog",
        defaultScenarioId: DEFAULT_SCENARIO_ID,
        defaultClock: "09:30",
        defaultCapital: DEFAULT_CAPITAL,
        defaultBroker: DEFAULT_BROKER,
        scenarios: getPublicScenarioList(),
        rules: PUBLIC_RULES,
        sampleOptionChain: sampleChain,
      };
    },
  });

  actions.register({
    name: "run_stress_test",
    description:
      "Compute deterministic SSE/SZSE opening margin, live maintenance margin, risk ratios, and 5-row Spot×IV shock matrix matching the main OptionsArena AI cockpit at 09:30 for a supported synthetic contractId (capital 100,000, broker guojin).",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        contractId: {
          type: "string",
          description:
            "Supported 09:30 contractId from get_market_state.sampleOptionChain (defaults to 159915_front_P_2.7 when omitted).",
        },
        side: {
          type: "string",
          enum: ["buy", "sell"],
          description: "Position side (buy or sell).",
        },
        qty: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Number of contracts (defaults to 1).",
        },
      },
    },
    execute: (args) => {
      const requestedRaw =
        typeof args?.contractId === "string" ? args.contractId.trim() : "";
      const contractId = requestedRaw || "159915_front_P_2.7";
      const quote = CONTRACT_LOOKUP.get(contractId);
      if (!quote) {
        return {
          ok: false,
          reason: `Unsupported or unknown contractId: ${contractId}. Call get_market_state to list supported 09:30 contracts.`,
        };
      }

      const side = args?.side === "buy" ? "buy" : "sell";
      const qty = Math.max(1, Math.min(500, Math.round(Number(args?.qty) || 1)));
      const capital = DEFAULT_CAPITAL;
      const halfFriction = (SLIPPAGE_PER_LOT + COMMISSION_PER_LOT) / 2;
      const frictionCost = Math.round(halfFriction * qty * 100) / 100;
      const premium = quote.price * quote.multiplier * qty;
      const netPremiumCashFlow =
        Math.round((side === "buy" ? -premium : premium) * 100) / 100;
      const nextCash = capital + netPremiumCashFlow - frictionCost;

      const longValue = side === "buy" ? premium : 0;
      const shortLiability = side === "sell" ? premium : 0;
      const openingMarginUsed =
        side === "sell" ? Math.round(quote.openMarginPerLot * qty * 100) / 100 : 0;
      const liveMarginUsed =
        side === "sell" ? Math.round(quote.liveMarginPerLot * qty * 100) / 100 : 0;

      const marginDenom = Math.max(nextCash - shortLiability, 0);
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

      const exceedsOpeningCap80Pct = side === "sell" && openingRiskPct > OPENING_CAP_PCT;

      const shocks = [
        [-5, 0.08],
        [-3, 0.04],
        [0, 0],
        [3, 0],
        [5, 0.02],
      ];
      const stressRows = shocks.map(([spotShockPct, ivShockAbs]) => {
        const shockedSpot =
          Math.max(0.5, Math.round(quote.spot * (1 + spotShockPct / 100) * 1000) / 1000);
        const shockedIv = Math.max(0.08, quote.iv + ivShockAbs);
        const bs = computeBlackScholes(
          shockedSpot,
          quote.strike,
          quote.dte,
          shockedIv,
          quote.kind
        );
        const shockedLong = side === "buy" ? bs.price * quote.multiplier * qty : 0;
        const shockedShort = side === "sell" ? bs.price * quote.multiplier * qty : 0;
        const shockedLiveMargin =
          side === "sell"
            ? computeShortOptionMargin(
                bs.price,
                shockedSpot,
                quote.kind,
                quote.strike,
                quote.multiplier,
                quote.factor
              ) * qty
            : 0;
        const projectedEquity =
          Math.round((nextCash + shockedLong - shockedShort) * 100) / 100;
        const denom = nextCash - shockedShort;
        const projectedLiveRiskPct =
          shockedLiveMargin === 0
            ? 0
            : denom <= 0
              ? 999
              : Math.round((shockedLiveMargin / denom) * 10000) / 100;
        const label = `${spotShockPct > 0 ? "+" : ""}${spotShockPct}% Spot${
          ivShockAbs > 0 ? ` / +${Math.round(ivShockAbs * 100)}v IV` : ""
        }`;
        return {
          label,
          spotShockPct,
          ivShockAbs,
          projectedEquity,
          projectedPnl: Math.round((projectedEquity - capital) * 100) / 100,
          projectedLiveRiskPct,
          breachesLiquidation: projectedLiveRiskPct >= FORCE_LIQUIDATE_PCT,
        };
      });

      const worstRow = stressRows.reduce((a, b) =>
        b.projectedLiveRiskPct > a.projectedLiveRiskPct ? b : a
      );
      let level = "SAFE";
      if (
        exceedsOpeningCap80Pct ||
        worstRow.breachesLiquidation ||
        liveRiskPct >= BLOCK_SHORT_OPEN_PCT
      ) {
        level = "DANGER";
      } else if (openingRiskPct >= 60 || worstRow.projectedLiveRiskPct >= 75) {
        level = "CAUTION";
      }

      return {
        ok: true,
        mode: "public_bridge_margin_calc",
        scenarioId: quote.scenarioId,
        clock: "09:30",
        contract: quote.contractId,
        kind: quote.kind,
        strike: quote.strike,
        dte: quote.dte,
        side,
        qty,
        assumedCapital: capital,
        assumedBroker: DEFAULT_BROKER,
        assumedPrevSpot: quote.prevSpot,
        assumedSpot: quote.spot,
        assumedPrevOptionPrice: quote.prevClosePrice,
        assumedOptionPrice: quote.price,
        assumedIv: quote.iv,
        frictionCost,
        netPremiumCashFlow,
        netEquity: Math.round((nextCash + longValue - shortLiability) * 100) / 100,
        openMarginPerLot: quote.openMarginPerLot,
        liveMarginPerLot: quote.liveMarginPerLot,
        marginPerLot: quote.openMarginPerLot,
        totalOpeningMargin: openingMarginUsed,
        totalLiveMargin: liveMarginUsed,
        totalMargin: openingMarginUsed,
        openingRiskPct,
        liveRiskPct,
        exceedsOpeningCap80Pct,
        level,
        stressRows,
      };
    },
  });
}
