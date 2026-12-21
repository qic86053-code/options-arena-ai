import { describe, expect, it } from 'vitest';
import {
  composeHypotheticalStressLegs,
  runBehavioralCoachAgent,
  runEodStrategistAgent,
  runRiskSentinelAgent,
} from '../agents';
import { computeShortOptionMargin } from '../bsPricing';
import { buildOptionChainAtMinute, SCENARIOS } from '../scenarios';
import {
  createSession,
  getBarIntervalMs,
  previewBasket,
  resolveTailDecision,
  stepMinute,
  submitBasket,
} from '../simEngine';
import { BasketLeg } from '../types';

describe('OptionsArena AI simulation & multi-agent engine', () => {
  it('computes exact SSE/SZSE short option margin including put strike cap and broker factor', () => {
    // Call OTM: spot=2.70, strike=2.80 => otm=0.10 => max(0.12*2.70 - 0.10, 0.07*2.70) = max(0.224, 0.189) = 0.224
    const callMargin = computeShortOptionMargin(0.05, 2.7, 'C', 2.8, 10000, 1.2);
    expect(callMargin).toBeCloseTo((0.05 + 0.224) * 10000 * 1.2, 2);

    // Put deep ITM cap check: price=2.90, spot=1.0, strike=2.5 => unit margin capped at strike=2.5
    const putCapped = computeShortOptionMargin(2.9, 1.0, 'P', 2.5, 10000, 1.6);
    expect(putCapped).toBeCloseTo(2.5 * 10000 * 1.6, 2);
  });

  it('queues orders and fills strictly on the next minute with friction and 80% opening cap', () => {
    const sess0 = createSession({ scenarioId: 'theta_chop_day', capital: 100000 });
    const chain0 = buildOptionChainAtMinute(sess0.scenario, 0, sess0.settings.broker);
    const atmPut = chain0.find((q) => q.kind === 'P' && q.expiry === 'front' && Math.abs(q.strike - 3.9) < 0.06)!;

    const leg: BasketLeg = {
      id: 'leg1',
      contractId: atmPut.contractId,
      expiry: atmPut.expiry,
      kind: atmPut.kind,
      strike: atmPut.strike,
      side: 'sell',
      action: 'open',
      qtyPerLot: 2,
    };

    // Submit 1 batch (2 lots) -> should be pending at index 0, NOT filled yet
    const queued = submitBasket(sess0, [leg], 1, 'en');
    expect(queued.error).toBeUndefined();
    expect(queued.session.fills.length).toBe(0);
    expect(queued.session.pendingOrders.length).toBe(1);

    // Step 1 minute -> fills at index 1
    const afterStep = stepMinute(queued.session, 'en');
    expect(afterStep.currentIndex).toBe(1);
    expect(afterStep.fills.length).toBe(1);
    expect(afterStep.positions[atmPut.contractId]?.netQty).toBe(-2);
    expect(afterStep.totalFrictionCost).toBeGreaterThan(0);

    // Huge batch (50 lots) should be rejected by the 80% opening risk cap
    const huge = previewBasket(sess0, [leg], 50, 'en');
    expect(huge.valid).toBe(false);
    expect(huge.postMetrics.openingRiskPct).toBeGreaterThan(80);
  });

  it('pauses at 14:55 when holding positions and skips 14:55 pause when flat', () => {
    // Flat session runs straight through 14:55 (index 235)
    let flatSess = createSession({ scenarioId: 'theta_chop_day' });
    for (let i = 0; i < 236; i += 1) {
      flatSess = stepMinute(flatSess, 'en');
    }
    expect(flatSess.tailDecision).toBe('skipped_flat');
    expect(flatSess.status).toBe('active');

    // Session with an open position pauses at 14:55
    let posSess = createSession({ scenarioId: 'theta_chop_day' });
    const chain = buildOptionChainAtMinute(posSess.scenario, 0, posSess.settings.broker);
    const atmCall = chain.find((q) => q.kind === 'C' && q.expiry === 'front')!;
    posSess = submitBasket(
      posSess,
      [
        {
          id: 'l1',
          contractId: atmCall.contractId,
          expiry: atmCall.expiry,
          kind: atmCall.kind,
          strike: atmCall.strike,
          side: 'buy',
          action: 'open',
          qtyPerLot: 1,
        },
      ],
      1,
      'en'
    ).session;
    for (let i = 0; i < 236; i += 1) {
      posSess = stepMinute(posSess, 'en');
      if (posSess.status === 'paused_1455') break;
    }
    expect(posSess.status).toBe('paused_1455');
    expect(posSess.scenario.intradayBars[posSess.currentIndex].clock).toBe('14:55');

    const eodAdvice = runEodStrategistAgent(posSess, 'en');
    expect(eodAdvice.trace.length).toBeGreaterThan(0);

    const resumed = resolveTailDecision(posSess, 'held_overnight', 'en');
    expect(resumed.status).toBe('active');
    expect(resumed.tailDecision).toBe('held_overnight');
  });

  it('triggers Risk Sentinel liquidation warnings and Behavioral Coach scorecard with traces', () => {
    let sess = createSession({ scenarioId: 'flash_crash_boss', capital: 100000 });
    const chain = buildOptionChainAtMinute(sess.scenario, 0, sess.settings.broker);
    const atmPut = chain.find((q) => q.kind === 'P' && q.expiry === 'front' && q.strike >= 2.65)!;

    const leg: BasketLeg = {
      id: 'put1',
      contractId: atmPut.contractId,
      expiry: atmPut.expiry,
      kind: atmPut.kind,
      strike: atmPut.strike,
      side: 'sell',
      action: 'open',
      qtyPerLot: 18,
    };

    const verdict = runRiskSentinelAgent(sess, [leg], 1, 'en');
    expect(verdict.stressRows.length).toBe(5);
    expect(verdict.trace.length).toBe(2);
    expect(['CAUTION', 'DANGER']).toContain(verdict.level);

    // Queue 6 lots (under opening cap, steps cleanly through intraday crash)
    sess = submitBasket(sess, [{ ...leg, qtyPerLot: 6 }], 1, 'en').session;
    for (let i = 0; i < 120; i += 1) {
      sess = stepMinute(sess, 'en');
      if (sess.status !== 'active') break;
    }

    const coach = runBehavioralCoachAgent(sess, 'en');
    expect(['S', 'A', 'B', 'C']).toContain(coach.overallGrade);
    expect(coach.trace.length).toBeGreaterThan(0);
    expect(coach.coachingTakeaways.length).toBeGreaterThan(0);
  });

  it('compresses 240 trading minutes across 20m/30m/1h/2h/4h replay presets', () => {
    expect(createSession().settings.dayMinutes).toBe(20);
    expect(getBarIntervalMs(20)).toBe(5000);
    expect(getBarIntervalMs(30)).toBe(7500);
    expect(getBarIntervalMs(60)).toBe(15000);
    expect(getBarIntervalMs(120)).toBe(30000);
    expect(getBarIntervalMs(240)).toBe(60000);

    const sampleBar = createSession().scenario.dailyLookback[0];
    expect(sampleBar.ivLow).toBeLessThanOrEqual(sampleBar.ivOpen);
    expect(sampleBar.ivLow).toBeLessThanOrEqual(sampleBar.ivClose);
    expect(sampleBar.ivHigh).toBeGreaterThanOrEqual(sampleBar.ivOpen);
    expect(sampleBar.ivHigh).toBeGreaterThanOrEqual(sampleBar.ivClose);
  });

  it('produces realistic minute-by-minute IV fluctuations starting at 09:30 across all scenarios', () => {
    for (const scenario of SCENARIOS) {
      const first30Ivs = scenario.intradayBars.slice(0, 30).map((b) => b.ivBase);
      const minIv = Math.min(...first30Ivs);
      const maxIv = Math.max(...first30Ivs);
      expect(maxIv - minIv).toBeGreaterThanOrEqual(0.005);
      expect(new Set(first30Ivs).size).toBeGreaterThanOrEqual(15);

      for (const bar of scenario.intradayBars) {
        expect(bar.ivBase).toBeGreaterThanOrEqual(0.1);
        expect(bar.ivBase).toBeLessThanOrEqual(0.75);
      }
    }
  });

  it('keeps public bridge stress-test math identical to main cockpit and rejects unknown contracts', async () => {
    // @ts-expect-error bridge-actions.js is a plain ESM module served from public/bridge/
    const bridgeMod = await import('../../../public/bridge/bridge-actions.js');
    const handlers = new Map<string, { execute: (args?: Record<string, unknown>) => Record<string, unknown> }>();
    bridgeMod.registerActions({
      register: (def: { name: string; execute: (args?: Record<string, unknown>) => Record<string, unknown> }) => {
        handlers.set(def.name, def);
      },
    });

    const catalog = handlers.get('get_market_state')!.execute();
    expect(catalog.ok).toBe(true);
    expect(Array.isArray(catalog.sampleOptionChain)).toBe(true);

    const runBridge = handlers.get('run_stress_test')!.execute;
    const sess = createSession({ scenarioId: 'flash_crash_boss', capital: 100000, broker: 'guojin' });
    const chain = buildOptionChainAtMinute(sess.scenario, 0, 'guojin');

    // 1. 18 short front-month 2.700 puts -> exact parity with main engine (82.02% / 73.47% / 115.83%)
    const put270 = chain.find((q) => q.contractId === '159915_front_P_2.7')!;
    const mainPut18 = runRiskSentinelAgent(
      sess,
      [
        {
          id: 'p18',
          contractId: put270.contractId,
          expiry: put270.expiry,
          kind: put270.kind,
          strike: put270.strike,
          side: 'sell',
          action: 'open',
          qtyPerLot: 18,
        },
      ],
      1,
      'en'
    );
    const bridgePut18 = runBridge({ contractId: '159915_front_P_2.7', side: 'sell', qty: 18 });
    expect(bridgePut18.ok).toBe(true);
    expect(bridgePut18.openingRiskPct).toBe(82.02);
    expect(bridgePut18.exceedsOpeningCap80Pct).toBe(true);
    expect(bridgePut18.openingRiskPct).toBe(mainPut18.postTradeOpeningRiskPct);
    expect(bridgePut18.liveRiskPct).toBe(mainPut18.postTradeLiveRiskPct);
    expect(bridgePut18.level).toBe(mainPut18.level);
    const bPut18Rows = bridgePut18.stressRows as Array<{ projectedLiveRiskPct: number; breachesLiquidation: boolean }>;
    expect(bPut18Rows[0].projectedLiveRiskPct).toBe(115.83);
    expect(bPut18Rows[0].breachesLiquidation).toBe(true);
    expect(bPut18Rows).toEqual(mainPut18.stressRows);

    // 2. 9 short front-month 2.700 puts -> 40.99% / 52.4%
    const mainPut9 = runRiskSentinelAgent(
      sess,
      [
        {
          id: 'p9',
          contractId: put270.contractId,
          expiry: put270.expiry,
          kind: put270.kind,
          strike: put270.strike,
          side: 'sell',
          action: 'open',
          qtyPerLot: 9,
        },
      ],
      1,
      'en'
    );
    const bridgePut9 = runBridge({ contractId: '159915_front_P_2.7', side: 'sell', qty: 9 });
    expect(bridgePut9.ok).toBe(true);
    expect(bridgePut9.openingRiskPct).toBe(40.99);
    expect(bridgePut9.exceedsOpeningCap80Pct).toBe(false);
    expect(bridgePut9.openingRiskPct).toBe(mainPut9.postTradeOpeningRiskPct);
    const bPut9Rows = bridgePut9.stressRows as Array<{ projectedLiveRiskPct: number }>;
    expect(bPut9Rows[0].projectedLiveRiskPct).toBe(52.42);
    expect(bPut9Rows).toEqual(mainPut9.stressRows);

    // 3. Call contract (159915_front_C_2.8) resolves distinctively and matches main engine
    const call280 = chain.find((q) => q.contractId === '159915_front_C_2.8')!;
    const mainCall18 = runRiskSentinelAgent(
      sess,
      [
        {
          id: 'c18',
          contractId: call280.contractId,
          expiry: call280.expiry,
          kind: call280.kind,
          strike: call280.strike,
          side: 'sell',
          action: 'open',
          qtyPerLot: 18,
        },
      ],
      1,
      'en'
    );
    const bridgeCall18 = runBridge({ contractId: '159915_front_C_2.8', side: 'sell', qty: 18 });
    expect(bridgeCall18.ok).toBe(true);
    expect(bridgeCall18.openingRiskPct).toBe(mainCall18.postTradeOpeningRiskPct);
    expect(bridgeCall18.liveRiskPct).toBe(mainCall18.postTradeLiveRiskPct);
    expect(bridgeCall18.openingRiskPct).not.toBe(bridgePut18.openingRiskPct);
    expect(bridgeCall18.stressRows).toEqual(mainCall18.stressRows);

    // 4. Unknown contract must be rejected explicitly
    const unknown = runBridge({ contractId: 'UNKNOWN_CONTRACT_999', side: 'sell', qty: 10 });
    expect(unknown.ok).toBe(false);
    expect(String(unknown.reason || '')).toContain('UNKNOWN_CONTRACT_999');
  });

  it('preserves existing basket batchCount when appending a hypothetical stress-test leg', () => {
    const sess = createSession({ scenarioId: 'flash_crash_boss', capital: 100000, broker: 'guojin' });
    const chain = buildOptionChainAtMinute(sess.scenario, 0, 'guojin');
    const put270 = chain.find((q) => q.contractId === '159915_front_P_2.7')!;

    const existingLegs: BasketLeg[] = [
      {
        id: 'existing1',
        contractId: put270.contractId,
        expiry: put270.expiry,
        kind: put270.kind,
        strike: put270.strike,
        side: 'sell',
        action: 'open',
        qtyPerLot: 1,
      },
    ];
    const extraLeg: BasketLeg = {
      id: 'hypo1',
      contractId: put270.contractId,
      expiry: put270.expiry,
      kind: put270.kind,
      strike: put270.strike,
      side: 'sell',
      action: 'open',
      qtyPerLot: 1,
    };

    const combined = composeHypotheticalStressLegs(existingLegs, 3, extraLeg);
    // Original basket must stay unmutated
    expect(existingLegs[0].qtyPerLot).toBe(1);
    expect(combined.length).toBe(2);
    expect(combined[0].qtyPerLot).toBe(3);
    expect(combined[1].qtyPerLot).toBe(1);

    const combinedVerdict = runRiskSentinelAgent(sess, combined, 1, 'en');
    const directFour = runRiskSentinelAgent(
      sess,
      [{ ...extraLeg, qtyPerLot: 4 }],
      1,
      'en'
    );
    const directTwo = runRiskSentinelAgent(
      sess,
      [{ ...extraLeg, qtyPerLot: 2 }],
      1,
      'en'
    );

    expect(combinedVerdict.postTradeOpeningRiskPct).toBe(directFour.postTradeOpeningRiskPct);
    expect(combinedVerdict.postTradeOpeningRiskPct).toBeGreaterThan(
      directTwo.postTradeOpeningRiskPct
    );
  });
});
