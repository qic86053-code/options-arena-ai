export type Language = 'en' | 'zh';
export type OptionKind = 'C' | 'P';
export type ExpiryBucket = 'front' | 'next';
export type OrderSide = 'buy' | 'sell';
export type OrderAction = 'open' | 'close';
export type BrokerId = 'guojin' | 'galaxy';
export type PlaybackSpeed = 20 | 30 | 60 | 120 | 240;

export interface DailyBar {
  label: string;
  realDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  ivOpen: number;
  ivHigh: number;
  ivLow: number;
  ivClose: number;
}

export interface IntradayBar {
  index: number;
  clock: string;
  open: number;
  high: number;
  low: number;
  close: number;
  ivBase: number;
}

export interface ScenarioSpec {
  id: string;
  seed: number;
  symbol: string;
  symbolNameEn: string;
  symbolNameZh: string;
  realDateLabel: string;
  prevClose: number;
  titleEn: string;
  titleZh: string;
  tagEn: string;
  tagZh: string;
  difficulty: 'Medium' | 'Hard' | 'Extreme' | 'Blind';
  descriptionEn: string;
  descriptionZh: string;
  frontDte: number;
  nextDte: number;
  multiplier: number;
  dailyLookback: DailyBar[];
  intradayBars: IntradayBar[];
}

export interface OptionQuote {
  contractId: string;
  symbol: string;
  expiry: ExpiryBucket;
  dte: number;
  kind: OptionKind;
  strike: number;
  multiplier: number;
  price: number;
  prevClosePrice: number;
  changePct: number;
  iv: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  volume: number;
  openMarginPerLot: number;
  liveMarginPerLot: number;
}

export interface BasketLeg {
  id: string;
  contractId: string;
  expiry: ExpiryBucket;
  kind: OptionKind;
  strike: number;
  side: OrderSide;
  action: OrderAction;
  qtyPerLot: number;
}

export interface PendingOrder {
  id: string;
  placedAtIndex: number;
  placedAtClock: string;
  legs: BasketLeg[];
  batchCount: number;
  status: 'pending' | 'filled' | 'cancelled';
  note?: string;
}

export interface Position {
  contractId: string;
  expiry: ExpiryBucket;
  kind: OptionKind;
  strike: number;
  multiplier: number;
  netQty: number; // >0 long, <0 short
  avgEntryPrice: number;
  lastMarkPrice: number;
  prevClosePrice: number;
  dte: number;
}

export interface FillRecord {
  id: string;
  index: number;
  clock: string;
  contractId: string;
  kind: OptionKind;
  strike: number;
  expiry: ExpiryBucket;
  side: OrderSide;
  action: OrderAction;
  qty: number;
  fillPrice: number;
  slippageCost: number;
  commissionCost: number;
  cashFlow: number;
  note: string;
}

export interface EventLogItem {
  id: string;
  clock: string;
  kind: 'info' | 'fill' | 'risk' | 'tail' | 'agent';
  title: string;
  detail: string;
}

export interface EquityPoint {
  index: number;
  clock: string;
  equity: number;
  liveRiskPct: number;
}

export interface RiskMetrics {
  cash: number;
  longValue: number;
  shortLiability: number;
  netEquity: number;
  cumulativePnl: number;
  openingMarginUsed: number;
  liveMarginUsed: number;
  reservedMargin: number;
  availableMargin: number;
  openingRiskPct: number;
  liveRiskPct: number;
  marginDenom: number;
  netDelta: number;
  netGamma: number;
  netTheta: number;
  netVega: number;
}

export interface GameSettings {
  scenarioId: string;
  capital: number;
  broker: BrokerId;
  slippagePerLot: number; // round-trip CNY/USD per contract
  commissionPerLot: number; // round-trip per contract
  lossLimitPct: number;
  forceLiquidatePct: number;
  safetyFactor: number;
  hideDates: boolean;
  dayMinutes: PlaybackSpeed;
}

export interface SessionState {
  id: string;
  scenario: ScenarioSpec;
  settings: GameSettings;
  currentIndex: number; // 0..239
  status: 'active' | 'paused_1455' | 'liquidated' | 'loss_stopped' | 'completed';
  playing: boolean;
  tailDecision: 'pending' | 'closed_all' | 'held_overnight' | 'skipped_flat';
  cash: number;
  totalFrictionCost: number;
  peakLiveRiskPct: number;
  peakEquity: number;
  maxDrawdownPct: number;
  positions: Record<string, Position>;
  pendingOrders: PendingOrder[];
  fills: FillRecord[];
  events: EventLogItem[];
  curve: EquityPoint[];
  agentTrace: AgentTraceEvent[];
}

export interface AgentTraceEvent {
  id: string;
  timestamp: string;
  clock: string;
  agent: 'Risk Sentinel' | 'EOD Strategist' | 'Behavioral Coach';
  tool: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
}

export interface StressScenarioRow {
  label: string;
  spotShockPct: number;
  ivShockAbs: number;
  projectedEquity: number;
  projectedPnl: number;
  projectedLiveRiskPct: number;
  breachesLiquidation: boolean;
}

export interface SentinelVerdict {
  level: 'SAFE' | 'CAUTION' | 'DANGER';
  headline: string;
  summary: string;
  postTradeOpeningRiskPct: number;
  postTradeLiveRiskPct: number;
  netPremiumCashFlow: number;
  stressRows: StressScenarioRow[];
  trace: AgentTraceEvent[];
}

export interface EodAdvice {
  recommendedAction: 'close_all' | 'hold_overnight';
  headline: string;
  closeAllSummary: string;
  holdOvernightSummary: string;
  estimatedCloseSlippage: number;
  overnightShockWorstRiskPct: number;
  trace: AgentTraceEvent[];
}

export interface BehavioralScorecard {
  engine: 'instant' | 'llm';
  providerLabel?: string;
  overallGrade: 'S' | 'A' | 'B' | 'C';
  scores: {
    riskDiscipline: number;
    slippageEfficiency: number;
    drawdownControl: number;
    decisionTempo: number;
  };
  headline: string;
  summary: string;
  highlights: string[];
  coachingTakeaways: string[];
  worstFillSummary: string | null;
  trace: AgentTraceEvent[];
}

export type AiProvider = 'gemini' | 'openai' | 'openrouter' | 'custom';

export interface AiSettings {
  mode: 'instant' | 'llm';
  provider: AiProvider;
  apiKey: string;
  model: string;
  customEndpoint: string;
}
