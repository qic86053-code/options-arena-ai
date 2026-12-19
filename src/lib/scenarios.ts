import { computeBlackScholes, getBrokerMarginFactor, computeShortOptionMargin } from './bsPricing';
import {
  BrokerId,
  DailyBar,
  ExpiryBucket,
  IntradayBar,
  OptionKind,
  OptionQuote,
  ScenarioSpec,
} from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard 240 intraday minute clocks: 09:30–11:29 (120m) + 13:00–14:59/15:00 (120m). */
export const TRADING_CLOCKS: string[] = (() => {
  const clocks: string[] = [];
  for (let m = 9 * 60 + 30; m < 11 * 60 + 30; m += 1) {
    clocks.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  for (let m = 13 * 60; m < 15 * 60; m += 1) {
    clocks.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return clocks;
})();

function buildDailyLookback(seed: number, endClose: number, endIv: number, count = 30): DailyBar[] {
  const rng = mulberry32(seed + 101);
  const closes: number[] = [endClose];
  const ivs: number[] = [endIv];
  for (let i = 1; i < count; i += 1) {
    const ret = (rng() - 0.5) * 0.022;
    closes.unshift(Math.max(1.5, Math.round((closes[0] / (1 + ret)) * 1000) / 1000));
    const ivStep = (rng() - 0.5) * 0.025;
    const prevIv = Math.max(0.12, Math.min(0.65, ivs[0] - ivStep + (endIv - ivs[0]) * 0.08));
    ivs.unshift(Math.round(prevIv * 1000) / 1000);
  }

  const baseDate = new Date('2025-10-01T00:00:00Z');
  return closes.map((close, idx) => {
    const prev = idx > 0 ? closes[idx - 1] : close * 0.996;
    const open = Math.round((prev + (rng() - 0.5) * 0.015) * 1000) / 1000;
    const spread = 0.012 + rng() * 0.024;
    const high = Math.round((Math.max(open, close) + spread) * 1000) / 1000;
    const low = Math.round((Math.min(open, close) - spread) * 1000) / 1000;

    const ivClose = ivs[idx];
    const prevIv = idx > 0 ? ivs[idx - 1] : ivClose;
    const ivOpen = Math.max(0.11, Math.round((prevIv + (rng() - 0.5) * 0.012) * 1000) / 1000);
    const ivSpread = 0.008 + rng() * 0.018;
    const ivHigh = Math.min(0.75, Math.round((Math.max(ivOpen, ivClose) + ivSpread) * 1000) / 1000);
    const ivLow = Math.max(0.09, Math.round((Math.min(ivOpen, ivClose) - ivSpread) * 1000) / 1000);

    const d = new Date(baseDate.getTime() + idx * 86400000);
    return {
      label: `D-${count - idx}`,
      realDate: d.toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
      ivOpen,
      ivHigh,
      ivLow,
      ivClose,
    };
  });
}

function buildIntradayPath(
  seed: number,
  prevClose: number,
  baseIv: number,
  profile: 'flash_crash' | 'range_crush' | 'expiry_sprint' | 'v_reversal' | 'mystery'
): IntradayBar[] {
  const rng = mulberry32(seed);
  const ivRng = mulberry32(seed + 777);
  const bars: IntradayBar[] = [];

  let price = prevClose;
  if (profile === 'flash_crash') price = prevClose * 1.016; // gap-up bull trap
  if (profile === 'v_reversal') price = prevClose * 0.992;
  if (profile === 'expiry_sprint') price = prevClose * 1.003;

  let liveIv =
    profile === 'flash_crash'
      ? baseIv + 0.006
      : profile === 'v_reversal'
        ? baseIv + 0.008
        : baseIv + 0.004;

  for (let i = 0; i < 240; i += 1) {
    const open = Math.round(price * 1000) / 1000;
    let drift = 0;
    let volScale = 0.0014;
    let targetIv = baseIv;

    if (profile === 'flash_crash') {
      if (i < 35) {
        drift = 0.00025; // early bull trap drift up
        targetIv = baseIv + 0.006 - (i / 35) * 0.018;
      } else if (i < 130) {
        drift = -0.00058; // steep cascade selloff
        volScale = 0.0024;
        targetIv = baseIv - 0.012 + ((i - 35) / 95) * 0.145;
      } else {
        drift = -0.0001;
        volScale = 0.0019;
        targetIv = baseIv + 0.128 - ((i - 130) / 110) * 0.015;
      }
    } else if (profile === 'range_crush') {
      const meanReversion = (prevClose - price) / prevClose;
      drift = meanReversion * 0.03;
      volScale = 0.0009;
      targetIv = baseIv + 0.006 - (i / 240) * 0.048;
    } else if (profile === 'expiry_sprint') {
      if (i < 110) {
        drift = 0.00018;
        volScale = 0.0016;
        targetIv = baseIv + 0.006 * Math.sin(i / 12) - (i / 110) * 0.008;
      } else if (i < 170) {
        drift = -0.00035;
        volScale = 0.0021;
        targetIv = baseIv - 0.008 + ((i - 110) / 60) * 0.058;
      } else {
        drift = 0.00022;
        volScale = 0.0018;
        targetIv = baseIv + 0.05 - ((i - 170) / 70) * 0.032;
      }
    } else if (profile === 'v_reversal') {
      if (i < 105) {
        drift = -0.00036;
        volScale = 0.0019;
        targetIv = baseIv + 0.008 + (i / 105) * 0.082;
      } else {
        drift = 0.00039;
        volScale = 0.002;
        targetIv = baseIv + 0.09 - ((i - 105) / 135) * 0.068;
      }
    } else {
      const wave = Math.sin(i / 28) * 0.00022;
      drift = wave;
      volScale = 0.0017;
      targetIv = baseIv + 0.004 + Math.max(-0.015, -wave * 115);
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

    price = close;
    bars.push({
      index: i,
      clock: TRADING_CLOCKS[i],
      open,
      high,
      low,
      close,
      ivBase: Math.round(liveIv * 10000) / 10000,
    });
  }

  return bars;
}

export const SCENARIOS: ScenarioSpec[] = [
  {
    id: 'flash_crash_boss',
    seed: 20261204,
    symbol: '159915',
    symbolNameEn: 'ChiNext 50 ETF (Synthetic)',
    symbolNameZh: '创业板 ETF（仿真演练）',
    realDateLabel: 'Boss Level · Crash Trap',
    prevClose: 2.68,
    titleEn: 'Boss 1: Gap-Up Bull Trap -> -4.8% Cascade',
    titleZh: '经典关卡 1：高开诱多后单边急跌',
    tagEn: 'Short-Put Stress Test',
    tagZh: '卖沽抗暴击测试',
    difficulty: 'Extreme',
    descriptionEn:
      'Opens +1.6% higher tempting aggressive put selling before reversing into a sharp intraday cascade with surging IV.',
    descriptionZh:
      '早盘高开 +1.6% 诱发卖方加仓，随后单边急跌并伴随隐含波动率飙升，考验卖方风控与止损执行力。',
    frontDte: 12,
    nextDte: 40,
    multiplier: 10000,
    dailyLookback: buildDailyLookback(20261204, 2.68, 0.24),
    intradayBars: buildIntradayPath(20261204, 2.68, 0.24, 'flash_crash'),
  },
  {
    id: 'theta_chop_day',
    seed: 20261118,
    symbol: '510300',
    symbolNameEn: 'CSI 300 ETF (Synthetic)',
    symbolNameZh: '沪深300 ETF（仿真演练）',
    realDateLabel: 'Range · IV Crush',
    prevClose: 3.92,
    titleEn: 'Level 2: Range-Bound IV Crush Day',
    titleZh: '经典关卡 2：窄幅震荡与波动率回落',
    tagEn: 'Theta Decay Harvest',
    tagZh: '双卖收时间价值',
    difficulty: 'Medium',
    descriptionEn:
      'Mean-reverting sideways tape where implied volatility cools down through the afternoon—ideal for disciplined strangles.',
    descriptionZh:
      '全天围绕昨收窄幅拉锯、隐波逐步回落，适合练习双卖跨式与动态控仓。',
    frontDte: 16,
    nextDte: 44,
    multiplier: 10000,
    dailyLookback: buildDailyLookback(20261118, 3.92, 0.21),
    intradayBars: buildIntradayPath(20261118, 3.92, 0.21, 'range_crush'),
  },
  {
    id: 'expiry_pin_sprint',
    seed: 20261028,
    symbol: '510050',
    symbolNameEn: 'SSE 50 ETF (Synthetic)',
    symbolNameZh: '上证50 ETF（仿真演练）',
    realDateLabel: 'Expiry · 2 DTE',
    prevClose: 2.75,
    titleEn: 'Boss 2: Near-Expiry Gamma & Margin Squeeze',
    titleZh: '经典关卡 3：近到期日 Gamma 放大与高保证金',
    tagEn: 'Broker Factor 1.6x',
    tagZh: '近月 1.6 倍系数压力',
    difficulty: 'Hard',
    descriptionEn:
      'Only 2 DTE remaining on the front month: broker short-put margin multipliers jump and ATM options swing rapidly on tiny spot moves.',
    descriptionZh:
      '当月仅剩 2 个交易日，券商近到期卖方系数跳升且平值 Gamma 极高，轻微波动即可放大风险度。',
    frontDte: 2,
    nextDte: 30,
    multiplier: 10000,
    dailyLookback: buildDailyLookback(20261028, 2.75, 0.19),
    intradayBars: buildIntradayPath(20261028, 2.75, 0.19, 'expiry_sprint'),
  },
  {
    id: 'v_reversal_whipsaw',
    seed: 20261105,
    symbol: '588000',
    symbolNameEn: 'STAR 50 ETF (Synthetic)',
    symbolNameZh: '科创50 ETF（仿真演练）',
    realDateLabel: 'Whipsaw · V-Shape',
    prevClose: 1.05,
    titleEn: 'Level 4: Morning Panic Drop & Afternoon V-Reversal',
    titleZh: '经典关卡 4：早盘急杀与午后深 V 反转',
    tagEn: 'Whipsaw Discipline',
    tagZh: '防左右打脸考验',
    difficulty: 'Hard',
    descriptionEn:
      'Sharp morning dump triggers panic put-buying or call-selling right before a relentless afternoon V-shaped squeeze.',
    descriptionZh:
      '早盘急杀后午后快速 V 型拉起，考验追单止损节奏与方向切换时的滑点控制。',
    frontDte: 14,
    nextDte: 42,
    multiplier: 10000,
    dailyLookback: buildDailyLookback(20261105, 1.05, 0.29),
    intradayBars: buildIntradayPath(20261105, 1.05, 0.29, 'v_reversal'),
  },
  {
    id: 'blind_random',
    seed: 20261209,
    symbol: '510500',
    symbolNameEn: 'CSI 500 ETF (Synthetic)',
    symbolNameZh: '中证500 ETF（仿真演练）',
    realDateLabel: 'Blind Mystery',
    prevClose: 5.85,
    titleEn: 'Blind Mode: Unlabeled Historical Regime',
    titleZh: '盲练模式：未知行情推演',
    tagEn: 'Pure Price Action',
    tagZh: '隐藏标签盲测',
    difficulty: 'Blind',
    descriptionEn:
      'No scenario hints—read the 30-day backdrop and live 1-minute tape as each minute unfolds.',
    descriptionZh:
      '无任何剧本提示，仅凭 30 日 K 线背景与逐分钟揭晓的盘面自主判断。',
    frontDte: 10,
    nextDte: 38,
    multiplier: 10000,
    dailyLookback: buildDailyLookback(20261209, 5.85, 0.22),
    intradayBars: buildIntradayPath(20261209, 5.85, 0.22, 'mystery'),
  },
];

export function getScenarioById(id: string): ScenarioSpec {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

export function getStrikeGrid(prevClose: number): number[] {
  const step = prevClose >= 4.5 ? 0.1 : prevClose >= 2.0 ? 0.05 : 0.025;
  const center = Math.round(prevClose / step) * step;
  const strikes: number[] = [];
  for (let k = -4; k <= 4; k += 1) {
    strikes.push(Math.round((center + k * step) * 1000) / 1000);
  }
  return strikes;
}

export function buildOptionChainAtMinute(
  scenario: ScenarioSpec,
  minuteIndex: number,
  broker: BrokerId
): OptionQuote[] {
  const clampedIdx = Math.max(0, Math.min(239, minuteIndex));
  const bar = scenario.intradayBars[clampedIdx];
  const spot = bar.close;
  const prevSpot = scenario.prevClose;
  const strikes = getStrikeGrid(prevSpot);
  const quotes: OptionQuote[] = [];

  const expiries: { bucket: ExpiryBucket; dte: number }[] = [
    { bucket: 'front', dte: scenario.frontDte },
    { bucket: 'next', dte: scenario.nextDte },
  ];

  for (const { bucket, dte } of expiries) {
    const termIvAdj = bucket === 'next' ? -0.015 : 0;
    const brokerCallFactor = getBrokerMarginFactor(broker, 'C', dte);
    const brokerPutFactor = getBrokerMarginFactor(broker, 'P', dte);

    for (const strike of strikes) {
      const moneyness = (strike - spot) / spot;
      const smile = 0.28 * moneyness * moneyness + (moneyness < 0 ? Math.abs(moneyness) * 0.18 : 0);
      const iv = Math.max(0.1, Math.round((bar.ivBase + termIvAdj + smile) * 1000) / 1000);

      const prevMoneyness = (strike - prevSpot) / prevSpot;
      const prevSmile =
        0.28 * prevMoneyness * prevMoneyness + (prevMoneyness < 0 ? Math.abs(prevMoneyness) * 0.18 : 0);
      const prevIv = Math.max(0.1, scenario.intradayBars[0].ivBase + termIvAdj + prevSmile);

      for (const kind of ['C', 'P'] as OptionKind[]) {
        const bs = computeBlackScholes(spot, strike, dte, iv, kind);
        const prevBs = computeBlackScholes(prevSpot, strike, dte, prevIv, kind);
        const factor = kind === 'C' ? brokerCallFactor : brokerPutFactor;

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
        const changePct =
          prevBs.price > 0
            ? Math.round(((bs.price - prevBs.price) / prevBs.price) * 1000) / 10
            : 0;

        // Realistic intraday option liquidity metric for UI display
        const distPenalty = Math.exp(-Math.abs(moneyness) * 14);
        const volume = Math.max(12, Math.round(140 * distPenalty + ((clampedIdx + strike * 100) % 45)));

        quotes.push({
          contractId: `${scenario.symbol}_${bucket}_${kind}_${strike}`,
          symbol: scenario.symbol,
          expiry: bucket,
          dte,
          kind,
          strike,
          multiplier: scenario.multiplier,
          price: bs.price,
          prevClosePrice: prevBs.price,
          changePct,
          iv,
          delta: bs.delta,
          gamma: bs.gamma,
          theta: bs.theta,
          vega: bs.vega,
          volume,
          openMarginPerLot,
          liveMarginPerLot,
        });
      }
    }
  }

  return quotes;
}
