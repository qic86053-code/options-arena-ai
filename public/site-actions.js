// Registers OptionsArena AI's simulator operations with the Open Agentic Web browser runtime.
// Loaded via agent-manifest.json ("actions.module"). Only names listed in "actions.agentTools"
// become model tools, exposed to agents as website_<name>.

function getApi() {
  const api = typeof window !== "undefined" ? window.__OPTIONS_ARENA_API__ : null;
  if (!api) {
    return null;
  }
  return api;
}

export function registerActions(actions) {
  actions.register({
    name: "get_market_state",
    description:
      "Read the current OptionsArena AI simulated trading session: scenario details, clock (09:30-15:00), spot price, ATM IV%, SSE/SZSE margin rules (80% opening cap, 85% block, 95% liquidation, 1.05 safety factor), full front/next option chain with contractId, delta, IV and opening margin, current basket with version, open positions, pending orders, fills count, Behavioral Coach scorecard, and unsupported capabilities. Call this first before answering or staging orders.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => {
      const api = getApi();
      if (!api) return { ok: false, reason: "Trading terminal is still initializing." };
      return api.getState();
    },
  });

  actions.register({
    name: "run_stress_test",
    description:
      "Run the deterministic Risk Sentinel Spot×IV stress matrix (-5%/+8v, -3%/+4v, 0%/0v, +3%/0v, +5%/+2v) across open positions and the current basket, or optionally evaluate a hypothetical additional leg (contractId, side, qty) without modifying the basket.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        contractId: {
          type: "string",
          description: "Optional contractId from website_get_market_state to evaluate hypothetically.",
        },
        side: {
          type: "string",
          enum: ["buy", "sell"],
          description: "Side for the optional hypothetical leg.",
        },
        qty: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Contract lot quantity for the optional hypothetical leg.",
        },
      },
    },
    execute: (args) => {
      const api = getApi();
      if (!api) return { ok: false, reason: "Trading terminal is still initializing." };
      return api.runStressTest(args || {});
    },
  });

  actions.register({
    name: "stage_option_leg",
    description:
      "Stage a simulated option order leg into the visible Order Basket using a contractId from website_get_market_state. Updates the live basket version and triggers the Risk Sentinel stress test. Does not submit the order.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["contractId", "side", "qtyPerLot"],
      properties: {
        contractId: {
          type: "string",
          description: "Exact contractId from website_get_market_state.optionChain.",
        },
        side: {
          type: "string",
          enum: ["buy", "sell"],
          description: "Order side: buy or sell.",
        },
        qtyPerLot: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Number of contracts to stage for this leg.",
        },
      },
    },
    execute: (args) => {
      const api = getApi();
      if (!api) return { ok: false, reason: "Trading terminal is still initializing." };
      return api.stageOptionLeg(args);
    },
  });

  actions.register({
    name: "clear_basket",
    description: "Clear all staged legs from the visible Order Basket and return the new basket version.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => {
      const api = getApi();
      if (!api) return { ok: false, reason: "Trading terminal is still initializing." };
      return api.clearBasket();
    },
  });

  actions.register({
    name: "step_simulation",
    description:
      "Advance the simulated intraday trading clock forward by 1 to 10 minutes (zero look-ahead). Pending orders fill on the next minute bar with slippage and commission. Stops automatically at the 14:55 EOD decision gate or liquidation.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["minutes"],
      properties: {
        minutes: {
          type: "integer",
          minimum: 1,
          maximum: 10,
          description: "Number of trading minutes to advance (1-10).",
        },
      },
    },
    execute: (args) => {
      const api = getApi();
      if (!api) return { ok: false, reason: "Trading terminal is still initializing." };
      return api.stepSimulation(args);
    },
  });

  actions.register({
    name: "submit_order_basket",
    description:
      "Queue the entire currently staged Order Basket for simulated next-minute execution (zero look-ahead). First call website_get_market_state in the same turn to obtain the current basket.version. The browser asks the visitor to confirm before submitting. Refuses stale expectedVersion or orders exceeding the 80% opening risk cap or 85% live risk block.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["expectedVersion"],
      properties: {
        expectedVersion: {
          type: "integer",
          minimum: 0,
          description: "Current basket.version from website_get_market_state or stage_option_leg.",
        },
      },
    },
    execute: (args) => {
      const api = getApi();
      if (!api) return { ok: false, reason: "Trading terminal is still initializing." };
      return api.submitOrderBasket(args);
    },
  });
}
