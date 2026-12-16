import { BrokerId, OptionKind } from './types';

/** Abramowitz & Stegun normal CDF approximation (error < 7.5e-8). */
export function normalCdf(x: number): number {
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

export function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export interface BsGreeks {
  price: number;
  delta: number;
  gamma: number;
  theta: number; // per calendar day
  vega: number; // per +1% (0.01) IV move
}

export function computeBlackScholes(
  spot: number,
  strike: number,
  dteDays: number,
  iv: number,
  kind: OptionKind,
  rate = 0.02
): BsGreeks {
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
    kind === 'C'
      ? Math.max(0.0005, spot * nd1 - strike * df * nd2)
      : Math.max(0.0005, strike * df * normalCdf(-d2) - spot * normalCdf(-d1));

  const delta = kind === 'C' ? nd1 : nd1 - 1;
  const gamma = pdfD1 / (spot * sigSqrtT);
  const thetaAnnual =
    kind === 'C'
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

export function getBrokerMarginFactor(broker: BrokerId, kind: OptionKind, dte: number): number {
  if (broker === 'guojin') {
    if (dte <= 5) return kind === 'P' ? 1.6 : 1.3;
    return 1.2;
  }
  // galaxy
  if (dte <= 2) return 1.4;
  if (dte <= 7) return 1.3;
  return 1.2;
}

/**
 * Exact SSE/SZSE exchange short-option margin formula:
 * margin = (price + max(0.12 * spot - otm, 0.07 * (kind === 'C' ? spot : strike))) * multiplier * factor
 * Put margin per unit is capped at strike.
 */
export function computeShortOptionMargin(
  price: number,
  spot: number,
  kind: OptionKind,
  strike: number,
  multiplier: number,
  factor: number
): number {
  const otm = kind === 'C' ? Math.max(strike - spot, 0) : Math.max(spot - strike, 0);
  const baseFloor = 0.07 * (kind === 'C' ? spot : strike);
  let unitMargin = price + Math.max(0.12 * spot - otm, baseFloor);
  if (kind === 'P') {
    unitMargin = Math.min(unitMargin, strike);
  }
  return Math.round(unitMargin * multiplier * factor * 100) / 100;
}
