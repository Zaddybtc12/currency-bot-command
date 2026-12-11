// Market data + strategy math for the paper-trading engine. Pure functions are unit-tested.
export interface Instrument { symbol: string; yahoo: string; pip: number; pipValuePerLot: number; decimals: number }

export const INSTRUMENTS: Instrument[] = [
  { symbol: "BTC/USD", yahoo: "BTC-USD", pip: 1, pipValuePerLot: 1, decimals: 2 },
  { symbol: "EUR/USD", yahoo: "EURUSD=X", pip: 0.0001, pipValuePerLot: 10, decimals: 5 },
  { symbol: "GBP/USD", yahoo: "GBPUSD=X", pip: 0.0001, pipValuePerLot: 10, decimals: 5 },
  { symbol: "AUD/USD", yahoo: "AUDUSD=X", pip: 0.0001, pipValuePerLot: 10, decimals: 5 },
  { symbol: "NZD/USD", yahoo: "NZDUSD=X", pip: 0.0001, pipValuePerLot: 10, decimals: 5 },
  { symbol: "USD/JPY", yahoo: "USDJPY=X", pip: 0.01, pipValuePerLot: 0, decimals: 3 },
  { symbol: "USD/CHF", yahoo: "USDCHF=X", pip: 0.0001, pipValuePerLot: 0, decimals: 5 },
  { symbol: "USD/CAD", yahoo: "USDCAD=X", pip: 0.0001, pipValuePerLot: 0, decimals: 5 },
  { symbol: "EUR/GBP", yahoo: "EURGBP=X", pip: 0.0001, pipValuePerLot: 0, decimals: 5 },
  { symbol: "XAU/USD", yahoo: "GC=F", pip: 0.1, pipValuePerLot: 10, decimals: 2 },
  { symbol: "XAG/USD", yahoo: "SI=F", pip: 0.01, pipValuePerLot: 50, decimals: 3 },
  { symbol: "US30", yahoo: "^DJI", pip: 1, pipValuePerLot: 1, decimals: 1 },
  { symbol: "NAS100", yahoo: "^NDX", pip: 1, pipValuePerLot: 1, decimals: 1 },
  { symbol: "US100", yahoo: "^NDX", pip: 1, pipValuePerLot: 1, decimals: 1 },
];
export const DXY_YAHOO = "DX-Y.NYB";
export const getInstrument = (s: string) => INSTRUMENTS.find((i) => i.symbol === s);

// Bot plan limits taken from the original plan descriptions.
export const PLAN_RULES: Record<string, { rank: number; maxBots: number; symbols: string[] }> = {
  "starter-bot": { rank: 1, maxBots: 1, symbols: ["XAU/USD", "EUR/USD"] },
  "pro-bot": { rank: 2, maxBots: 3, symbols: ["EUR/USD", "GBP/USD", "AUD/USD", "NZD/USD", "USD/JPY", "USD/CHF", "USD/CAD", "XAU/USD"] },
  "elite-bot": { rank: 3, maxBots: 5, symbols: INSTRUMENTS.map((i) => i.symbol) },
};
export function bestPlan(approvedProductIds: string[]): string | null {
  let best: string | null = null;
  for (const id of approvedProductIds) {
    const r = PLAN_RULES[id];
    if (r && (!best || r.rank > (PLAN_RULES[best]?.rank ?? 0))) best = id;
  }
  return best;
}

export const STRATEGIES = {
  gold_confluence: { label: "Unified Gold Confluence", description: "One strategy combining multi-timeframe trend, EMA pullback/reclaim, RSI momentum, candle strength, volatility and breakout confirmation." },
} as const;
export type StrategyId = keyof typeof STRATEGIES;

export interface Candle { t: number; o: number; h: number; l: number; c: number }

export function sma(values: number[], period: number, end = values.length): number | null {
  if (end < period) return null;
  let s = 0;
  for (let i = end - period; i < end; i++) s += values[i]!;
  return s / period;
}
export function rsi(values: number[], period = 14, end = values.length): number | null {
  if (end <= period) return null;
  let gain = 0, loss = 0;
  for (let i = end - period; i < end; i++) {
    const d = values[i]! - values[i - 1]!;
    if (d > 0) gain += d; else loss -= d;
  }
  if (gain === 0 && loss === 0) return 50;
  if (loss === 0) return 100;
  if (gain === 0) return 0;
  const rs = gain / period / (loss / period);
  return 100 - 100 / (1 + rs);
}

/** Signal computed on closed candles only (the last element must be the latest closed candle). */
export function strategySignal(strategy: StrategyId, candles: Candle[]): "buy" | "sell" | null {
  const c = candles.map((x) => x.c);
  const n = c.length;
  if (strategy === "sma_cross") {
    const f1 = sma(c, 9, n), s1 = sma(c, 21, n), f0 = sma(c, 9, n - 1), s0 = sma(c, 21, n - 1);
    if (f1 == null || s1 == null || f0 == null || s0 == null) return null;
    if (f0 <= s0 && f1 > s1) return "buy";
    if (f0 >= s0 && f1 < s1) return "sell";
    return null;
  }
  if (strategy === "rsi_reversion") {
    const r1 = rsi(c, 14, n), r0 = rsi(c, 14, n - 1);
    if (r1 == null || r0 == null) return null;
    if (r0 < 30 && r1 >= 30) return "buy";
    if (r0 > 70 && r1 <= 70) return "sell";
    return null;
  }
  if (n < 22) return null;
  const prev = candles.slice(n - 21, n - 1);
  const hi = Math.max(...prev.map((x) => x.h)), lo = Math.min(...prev.map((x) => x.l));
  if (c[n - 1]! > hi) return "buy";
  if (c[n - 1]! < lo) return "sell";
  return null;
}

/**
 * Unified Gold confluence strategy.
 * Combines 15m/5m trend alignment, 1m EMA-style SMA pullback/reclaim,
 * RSI momentum, candle-body strength and a recent micro-breakout.
 * Uses closed candles only; no setup is forced when filters disagree.
 */
export function goldScalpSignal(
  candles1m: Candle[],
  candles5m: Candle[],
  candles15m: Candle[],
): "buy" | "sell" | null {
  if (candles1m.length < 30 || candles5m.length < 25 || candles15m.length < 25) return null;

  const c1 = candles1m.map((c) => c.c);
  const c5 = candles5m.map((c) => c.c);
  const c15 = candles15m.map((c) => c.c);
  const fast1 = sma(c1, 5), slow1 = sma(c1, 13);
  const fast5 = sma(c5, 9), slow5 = sma(c5, 21);
  const fast15 = sma(c15, 9), slow15 = sma(c15, 21);
  const momentum = rsi(c1, 14);
  if ([fast1, slow1, fast5, slow5, fast15, slow15, momentum].some((v) => v == null)) return null;

  const last = candles1m.at(-1)!;
  const previous = candles1m.at(-2)!;
  const priorRange = candles1m.slice(-7, -1);
  const recentHigh = Math.max(...priorRange.map((c) => c.h));
  const recentLow = Math.min(...priorRange.map((c) => c.l));
  const trueRanges = candles1m.slice(-15).slice(1).map((c, i, a) => {
    const prev = candles1m.slice(-15)[i]!;
    return Math.max(c.h - c.l, Math.abs(c.h - prev.c), Math.abs(c.l - prev.c));
  });
  const atr = trueRanges.length ? trueRanges.reduce((sum, x) => sum + x, 0) / trueRanges.length : 0;
  if (!(atr > 0)) return null;

  const bullishTrend = fast5! > slow5! && fast15! > slow15!;
  const bearishTrend = fast5! < slow5! && fast15! < slow15!;
  const bullishPullback = previous.l <= fast1! * 1.0005 || previous.c <= fast1!;
  const bearishPullback = previous.h >= fast1! * 0.9995 || previous.c >= fast1!;
  const bullishReclaim = last.c > fast1! && last.c > last.o && last.c > previous.c;
  const bearishReclaim = last.c < fast1! && last.c < last.o && last.c < previous.c;
  const strongCandle = Math.abs(last.c - last.o) >= atr * 0.20;
  const bullishBreak = last.c > recentHigh || (last.c > previous.h && last.c > fast1!);
  const bearishBreak = last.c < recentLow || (last.c < previous.l && last.c < fast1!);
  const volatility = atr / last.c;
  if (volatility < 0.00005 || volatility > 0.006) return null;

  if (bullishTrend && bullishPullback && bullishReclaim && strongCandle &&
      bullishBreak && momentum! >= 51 && momentum! <= 70) return "buy";
  if (bearishTrend && bearishPullback && bearishReclaim && strongCandle &&
      bearishBreak && momentum! >= 30 && momentum! <= 49) return "sell";
  return null;
}

/** USD pip value per 1.00 lot. USD-quoted pairs use the fixed value; USD-base pairs convert at the current price. */
export function pipValue(inst: Instrument, price: number): number {
  if (inst.pipValuePerLot > 0) return inst.pipValuePerLot;
  if (inst.symbol.startsWith("USD/")) return (100000 * inst.pip) / price;
  return 10; // cross pairs: approximate
}

export function levels(side: "buy" | "sell", entry: number, slPips: number, tpPips: number, inst: Instrument) {
  const d = side === "buy" ? 1 : -1;
  return { stopLoss: entry - d * slPips * inst.pip, takeProfit: entry + d * tpPips * inst.pip };
}

export function tradePnl(side: "buy" | "sell", entry: number, exit: number, lot: number, inst: Instrument): number {
  const pips = ((exit - entry) / inst.pip) * (side === "buy" ? 1 : -1);
  return Math.round(pips * pipValue(inst, exit) * lot * 100) / 100;
}

/** Checks candles after the trade opened. If SL and TP are both touched in one candle, SL wins (conservative). */
export function checkExit(
  side: "buy" | "sell", sl: number, tp: number, candles: Candle[],
): { price: number; reason: "stop_loss" | "take_profit"; t: number } | null {
  for (const k of candles) {
    const hitSl = side === "buy" ? k.l <= sl : k.h >= sl;
    const hitTp = side === "buy" ? k.h >= tp : k.l <= tp;
    if (hitSl) return { price: sl, reason: "stop_loss", t: k.t };
    if (hitTp) return { price: tp, reason: "take_profit", t: k.t };
  }
  return null;
}

export function lotSize(balance: number, riskPct: number, slPips: number, pipVal: number) {
  const risk = (balance * riskPct) / 100;
  if (!(risk > 0) || !(slPips > 0) || !(pipVal > 0)) return null;
  const lots = risk / (slPips * pipVal);
  return { risk, lots };
}

const TF: Record<string, { interval: string; range: string; ms: number }> = {
  "1m": { interval: "1m", range: "1d", ms: 60_000 },
  "5m": { interval: "5m", range: "5d", ms: 300_000 },
  "15m": { interval: "15m", range: "5d", ms: 900_000 },
  "1h": { interval: "60m", range: "1mo", ms: 3_600_000 },
};
export const timeframeMs = (tf: string) => TF[tf]?.ms ?? 300_000;

/** Live candles from Yahoo Finance's public chart endpoint (server-side only). */
export async function fetchCandles(yahoo: string, tf: string): Promise<{ candles: Candle[]; price: number; marketTime: number }> {
  const cfg = TF[tf] ?? TF["5m"]!;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo)}?interval=${cfg.interval}&range=${cfg.range}`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`Market data request failed (${res.status})`);
  const json = (await res.json()) as {
    chart: { result?: Array<{ meta: { regularMarketPrice: number; regularMarketTime: number }; timestamp?: number[]; indicators: { quote: Array<{ open: (number | null)[]; high: (number | null)[]; low: (number | null)[]; close: (number | null)[] }> } }>; error?: { description?: string } | null };
  };
  const r = json.chart.result?.[0];
  if (!r) throw new Error(json.chart.error?.description ?? "No market data");
  const q = r.indicators.quote[0]!;
  const candles: Candle[] = [];
  (r.timestamp ?? []).forEach((ts, i) => {
    const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
    if (o != null && h != null && l != null && c != null) candles.push({ t: ts * 1000, o, h, l, c });
  });
  return { candles, price: r.meta.regularMarketPrice, marketTime: r.meta.regularMarketTime * 1000 };
}

export async function fetchQuote(yahoo: string) {
  const { price, marketTime, candles } = await fetchCandles(yahoo, "5m");
  const dayStart = candles.find((k) => k.t >= marketTime - 86_400_000);
  return { price, marketTime, changePct: dayStart ? ((price - dayStart.o) / dayStart.o) * 100 : 0 };
}
