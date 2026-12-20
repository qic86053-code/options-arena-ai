// Public read-only bridge actions shared with external Open Agentic Websites via action-bridge.html.
// Runs inside a hidden cross-origin iframe without needing the full React cockpit mounted.

const PUBLIC_SCENARIOS = [
  {
    id: "flash_crash_boss",
    symbol: "159915",
    name: "ChiNext 50 ETF (Synthetic)",
    title: "Boss 1: Gap-Up Bull Trap -> -4.8% Cascade",
    difficulty: "Extreme",
    prevClose: 2.68,
    frontDte: 12,
    nextDte: 40,
    baseIvPct: 24.0,
  },
  {
    id: "theta_chop_day",
    symbol: "510300",
    name: "CSI 300 ETF (Synthetic)",
    title: "Level 2: Range-Bound IV Crush Day",
    difficulty: "Medium",
    prevClose: 3.92,
    frontDte: 16,
    nextDte: 44,
    baseIvPct: 21.0,
  },
  {
    id: "expiry_pin_sprint",
    symbol: "510050",
    name: "SSE 50 ETF (Synthetic)",
    title: "Boss 2: Near-Expiry Gamma & Margin Squeeze",
    difficulty: "Hard",
    prevClose: 2.75,
    frontDte: 2,
    nextDte: 30,
    baseIvPct: 19.0,
  },
  {
    id: "v_reversal_whipsaw",
    symbol: "588000",
    name: "STAR 50 ETF (Synthetic)",
    title: "Level 4: Morning Panic Drop & Afternoon V-Reversal",
    difficulty: "Hard",
    prevClose: 1.05,
    frontDte: 14,
    nextDte: 42,
    baseIvPct: 29.0,
  },
  {
    id: "blind_random",
    symbol: "510500",
    name: "CSI 500 ETF (Synthetic)",
    title: "Blind Mode: Unlabeled Historical Regime",
    difficulty: "Blind",
    prevClose: 5.85,
    frontDte: 10,
    nextDte: 38,
    baseIvPct: 22.0,
  },
];

const PUBLIC_RULES = {
  marginFormula: "SSE/SZSE: [price + max(0.12*spot - OTM, 0.07*K_ref)] * multiplier * factor (Put capped at strike)",
  openingCapPct: 80,
  blockShortOpenPct: 85,
  forceLiquidatePct: 95,
  safetyFactor: 1.05,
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

function computeShortOptionMargin(price, spot, kind, strike, multiplier, factor) {
  const otm = kind === "C" ? Math.max(0, strike - spot) : Math.max(0, spot - strike);
  const kRef = kind === "C" ? spot : strike;
  let unit = price + Math.max(0.12 * spot - otm, 0.07 * kRef);
  if (kind === "P") {
    unit = Math.min(unit, strike);
  }
  return Math.round(unit * multiplier * factor * 100) / 100;
}

export function registerActions(actions) {
  actions.register({
    name: "get_market_state",
    description:
      "Read OptionsArena AI's public synthetic training scenario catalog, SSE/SZSE margin rules, broker margin multipliers, and replay duration presets.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => ({
      ok: true,
      mode: "public_bridge_catalog",
      scenarios: PUBLIC_SCENARIOS,
      rules: PUBLIC_RULES,
    }),
  });

  actions.register({
    name: "run_stress_test",
    description:
      "Compute deterministic SSE/SZSE short-option maintenance margin and risk ratio across a sample 100,000 capital account for a specified contract shock.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        contractId: {
          type: "string",
          description: "Optional label of the option contract (defaults to 159915 Front P 2.700).",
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
      const side = args?.side === "buy" ? "buy" : "sell";
      const qty = Math.max(1, Math.min(500, Math.round(Number(args?.qty) || 1)));
      const spot = 2.724;
      const strike = 2.7;
      const optionPrice = 0.037;
      const multiplier = 10000;
      const factor = 1.2;
      const marginPerLot =
        side === "sell"
          ? computeShortOptionMargin(optionPrice, spot, "P", strike, multiplier, factor)
          : 0;
      const totalMargin = Math.round(marginPerLot * qty * 100) / 100;
      const capital = 100000;
      const openingRiskPct = Math.round((totalMargin / capital) * 10000) / 100;
      return {
        ok: true,
        mode: "public_bridge_margin_calc",
        contract: args?.contractId || "159915_M1_P_2.700",
        side,
        qty,
        assumedCapital: capital,
        assumedSpot: spot,
        assumedOptionPrice: optionPrice,
        marginPerLot,
        totalMargin,
        openingRiskPct,
        exceedsOpeningCap80Pct: openingRiskPct > 80,
      };
    },
  });
}
