export interface BtcCandle { t: number; o: number; h: number; l: number; c: number }
export type BtcDirection = "BUY" | "SELL" | "WAIT";

export interface BtcSignal {
  symbol: "BTC/USD";
  direction: BtcDirection;
  confidence: number;
  price: number;
  entry: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  riskReward: number | null;
  reason: string;
  updatedAt: string;
  validUntil: string | null;
  source: "Pyth Pro";
}

export function movingAverage(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const sample = values.slice(-period);
  return sample.reduce((sum, value) => sum + value, 0) / period;
}

export function calculateRsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i]! - values[i - 1]!;
    if (change > 0) gains += change;
    else losses -= change;
  }
  if (gains === 0 && losses === 0) return 50;
  if (losses === 0) return 100;
  if (gains === 0) return 0;
  const relativeStrength = gains / losses;
  return 100 - 100 / (1 + relativeStrength);
}

export function calculateAtr(candles: BtcCandle[], period = 14): number | null {
  if (candles.length < period + 1) return null;
  const sample = candles.slice(-(period + 1));
  const ranges = sample.slice(1).map((candle, index) => Math.max(
    candle.h - candle.l,
    Math.abs(candle.h - sample[index]!.c),
    Math.abs(candle.l - sample[index]!.c),
  ));
  return ranges.reduce((sum, range) => sum + range, 0) / ranges.length;
}

function waitSignal(price: number, marketTime: number, reason: string): BtcSignal {
  return {
    symbol: "BTC/USD",
    direction: "WAIT",
    confidence: 0,
    price,
    entry: null,
    stopLoss: null,
    takeProfit: null,
    riskReward: null,
    reason,
    updatedAt: new Date(marketTime).toISOString(),
    validUntil: null,
    source: "Pyth Pro",
  };
}

export function evaluateBtcSignal(input: {
  candles5m: BtcCandle[];
  candles15m: BtcCandle[];
  price: number;
  marketTime: number;
  now?: number;
}): BtcSignal {
  const now = input.now ?? Date.now();
  const { candles5m, candles15m, price, marketTime } = input;
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(marketTime) ||
      now - marketTime > 60_000 || marketTime > now + 30_000) {
    return waitSignal(Number.isFinite(price) && price > 0 ? price : 0, marketTime || now, "Pyth BTC quote is stale or invalid. No signal is issued.");
  }

  const closed5m = candles5m.filter((candle) => candle.t + 5 * 60_000 <= now);
  const closed15m = candles15m.filter((candle) => candle.t + 15 * 60_000 <= now);
  const last5 = closed5m.at(-1);
  const last15 = closed15m.at(-1);
  if (closed5m.length < 55 || closed15m.length < 55 || !last5 || !last15) {
    return waitSignal(price, marketTime, "Waiting for at least 55 closed candles on both 5m and 15m.");
  }
  if (now - (last5.t + 5 * 60_000) > 10 * 60_000 ||
      now - (last15.t + 15 * 60_000) > 30 * 60_000) {
    return waitSignal(price, marketTime, "The latest closed Pyth candle is stale. Waiting for fresh market data.");
  }

  const closes5 = closed5m.map((candle) => candle.c);
  const closes15 = closed15m.map((candle) => candle.c);
  const sma9 = movingAverage(closes5, 9);
  const sma21 = movingAverage(closes5, 21);
  const sma20_15 = movingAverage(closes15, 20);
  const sma50_15 = movingAverage(closes15, 50);
  const momentum = calculateRsi(closes5, 14);
  const atr = calculateAtr(closed5m, 14);
  if ([sma9, sma21, sma20_15, sma50_15, momentum, atr].some((value) => value === null) || !atr) {
    return waitSignal(price, marketTime, "Insufficient candle history to calculate the BTC strategy.");
  }

  const previous = closed5m.at(-2)!;
  const recent = closed5m.slice(-5, -1);
  const priorHigh = Math.max(...closed5m.slice(-13, -1).map((candle) => candle.h));
  const priorLow = Math.min(...closed5m.slice(-13, -1).map((candle) => candle.l));
  const bullishBias = sma20_15! > sma50_15! && last15.c > sma20_15!;
  const bearishBias = sma20_15! < sma50_15! && last15.c < sma20_15!;
  const bullishPullback = recent.some((candle) => candle.l <= sma9! * 1.001);
  const bearishPullback = recent.some((candle) => candle.h >= sma9! * 0.999);
  const bullishTrigger = last5.c > previous.h && last5.c > last5.o &&
    last5.c > sma9! && sma9! > sma21! && last5.c > priorHigh;
  const bearishTrigger = last5.c < previous.l && last5.c < last5.o &&
    last5.c < sma9! && sma9! < sma21! && last5.c < priorLow;
  const candleBody = Math.abs(last5.c - last5.o);
  const strongCandle = candleBody >= atr! * 0.2;
  const volatilityPct = atr! / price;

  if (volatilityPct < 0.00008 || volatilityPct > 0.012) {
    return waitSignal(price, marketTime, "BTC volatility is outside the strategy filter. Waiting for safer conditions.");
  }

  const buy = bullishBias && bullishPullback && bullishTrigger && strongCandle &&
    momentum! >= 52 && momentum! <= 72;
  const sell = bearishBias && bearishPullback && bearishTrigger && strongCandle &&
    momentum! >= 28 && momentum! <= 48;
  if (!buy && !sell) {
    const reason = !bullishBias && !bearishBias
      ? "15m trend is not clear. Waiting for a confirmed directional bias."
      : bullishBias || bearishBias
        ? "15m bias found, but the 5m pullback, breakout and momentum have not aligned."
        : "No confirmed BTC setup. Waiting for closed-candle confirmation.";
    return waitSignal(price, marketTime, reason);
  }

  const direction = buy ? "BUY" : "SELL";
  const entry = price;
  const risk = Math.max(atr! * 1.5, entry * 0.0008);
  const stopLoss = buy ? entry - risk : entry + risk;
  const takeProfit = buy ? entry + risk * 2 : entry - risk * 2;
  const confidence = 30 + 20 + 15 + 20 + 15;
  return {
    symbol: "BTC/USD",
    direction,
    confidence,
    price,
    entry,
    stopLoss,
    takeProfit,
    riskReward: 2,
    reason: buy
      ? "15m bullish trend aligned with a 5m pullback, bullish breakout and RSI momentum."
      : "15m bearish trend aligned with a 5m pullback, bearish breakdown and RSI momentum.",
    updatedAt: new Date(marketTime).toISOString(),
    validUntil: new Date(now + 20 * 60_000).toISOString(),
    source: "Pyth Pro",
  };
}
