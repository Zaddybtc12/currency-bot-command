import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fetchCandles, getInstrument, sma, rsi, strategySignal, timeframeMs, type Candle } from "@/lib/market";

const WATCHLIST = ["XAU/USD", "BTC/USD", "EUR/USD", "GBP/USD", "USD/JPY", "AUD/USD", "USD/CAD", "EUR/GBP", "US100"] as const;
type SignalDirection = "BUY" | "SELL" | "WAIT";

async function fetchGoldSpotQuote(): Promise<{ price: number; marketTime: number }> {
  const response = await fetch("https://api.gold-api.com/price/XAU", { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Gold live spot quote unavailable (" + response.status + ").");
  const data = (await response.json()) as { symbol?: string; price?: number; updatedAt?: string };
  const price = Number(data.price);
  const marketTime = Date.parse(data.updatedAt ?? "");
  if (data.symbol !== "XAU" || !Number.isFinite(price) || price <= 0 || !Number.isFinite(marketTime)) {
    throw new Error("Gold live spot feed returned an invalid quote.");
  }
  if (Date.now() - marketTime > 120_000 || marketTime > Date.now() + 60_000) {
    throw new Error("Gold live spot quote is stale. Waiting for a fresh price.");
  }
  return { price, marketTime };
}

function atr(candles: Candle[], period = 14) {
  const recent = candles.slice(-period - 1);
  if (recent.length < period + 1) return null;
  const ranges = recent.slice(1).map((c, i) => Math.max(c.h - c.l, Math.abs(c.h - recent[i]!.c), Math.abs(c.l - recent[i]!.c)));
  return ranges.reduce((sum, value) => sum + value, 0) / ranges.length;
}

function closedBars(candles: Candle[], tf: string, now: number) {
  const interval = timeframeMs(tf);
  return candles.filter((c) => c.t + interval <= now);
}

function goldSignal(
  bars15: Candle[],
  bars1h: Candle[],
  spotPrice: number,
  marketTime: number,
  candlesTime: number,
  hourlyTime: number,
) {
  const closes15 = bars15.map((c) => c.c);
  const closes1h = bars1h.map((c) => c.c);
  const fast15 = sma(closes15, 20), slow15 = sma(closes15, 50);
  const fast1h = sma(closes1h, 20), slow1h = sma(closes1h, 50);
  const momentum = rsi(closes15, 14);
  const range = atr(bars15);
  const last = bars15.at(-1);
  const now = Date.now();
  const fresh = now - marketTime <= 120_000 && now - candlesTime <= timeframeMs("15m") * 3 && now - hourlyTime <= timeframeMs("1h") * 3;
  let direction: SignalDirection = "WAIT";
  let score = 0;
  let reason = "No confirmed Gold retest. Waiting for a closed 15-minute candle.";

  if (!fresh) {
    reason = "Gold spot quote or technical candles are stale; no new entry.";
  } else if (bars15.length < 60 || bars1h.length < 50 || !last || !range || !momentum ||
    fast15 == null || slow15 == null || fast1h == null || slow1h == null) {
    reason = "Not enough confirmed 15-minute and 1-hour data to validate a Gold setup.";
  } else {
    const bullishTrend = fast15 > slow15 && fast1h > slow1h;
    const bearishTrend = fast15 < slow15 && fast1h < slow1h;
    const volatilityPct = range / last.c;
    let retest: "buy" | "sell" | null = null;
    const end = bars15.length - 1;
    const firstBreakout = Math.max(20, end - 6);
    for (let i = firstBreakout; i < end; i++) {
      const previous = bars15.slice(i - 20, i);
      const resistance = Math.max(...previous.map((bar) => bar.h));
      const support = Math.min(...previous.map((bar) => bar.l));
      const breakoutBar = bars15[i]!;
      const latest = bars15[end]!;
      if (breakoutBar.c > resistance + range * 0.05 &&
        latest.l <= resistance + range * 0.25 &&
        latest.c > resistance && latest.c > latest.o) retest = "buy";
      if (breakoutBar.c < support - range * 0.05 &&
        latest.h >= support - range * 0.25 &&
        latest.c < support && latest.c < latest.o) retest = "sell";
    }
    if (volatilityPct < 0.0004 || volatilityPct > 0.012) {
      reason = "Gold volatility is outside the strategy's safe filter. Waiting.";
    } else if (bullishTrend && retest === "buy" && momentum >= 52 && momentum <= 68) {
      direction = "BUY";
      score = 82;
      reason = "Confirmed bullish 1H/15m trend, 20-bar breakout retest, bullish close and RSI momentum. Setup score 82/100; this is not a win-rate estimate.";
    } else if (bearishTrend && retest === "sell" && momentum >= 32 && momentum <= 48) {
      direction = "SELL";
      score = 82;
      reason = "Confirmed bearish 1H/15m trend, 20-bar breakdown retest, bearish close and RSI momentum. Setup score 82/100; this is not a win-rate estimate.";
    } else if (retest && !(bullishTrend || bearishTrend)) {
      reason = "A breakout retest appeared, but the 1H and 15m trends are not aligned. No entry.";
    } else {
      reason = "No valid Gold entry: waiting for aligned 1H/15m trend, breakout retest and RSI confirmation.";
    }
  }

  const riskDistance = range == null ? null : Math.max(range * 1.5, 3);
  const stopLoss = direction === "BUY" && riskDistance != null ? spotPrice - riskDistance :
    direction === "SELL" && riskDistance != null ? spotPrice + riskDistance : null;
  const takeProfit = direction === "BUY" && riskDistance != null ? spotPrice + riskDistance * 3 :
    direction === "SELL" && riskDistance != null ? spotPrice - riskDistance * 3 : null;
  const takeProfit2 = direction === "BUY" && riskDistance != null ? spotPrice + riskDistance * 5 :
    direction === "SELL" && riskDistance != null ? spotPrice - riskDistance * 5 : null;
  return {
    symbol: "XAU/USD" as const,
    label: "Gold · spot quote with 1H/15m confirmation",
    direction,
    confidence: score,
    price: spotPrice.toFixed(2),
    entry: direction === "WAIT" ? null : spotPrice.toFixed(2),
    stopLoss: stopLoss == null ? null : stopLoss.toFixed(2),
    takeProfit: takeProfit == null ? null : takeProfit.toFixed(2),
    takeProfit2: takeProfit2 == null ? null : takeProfit2.toFixed(2),
    reason,
    updatedAt: new Date(marketTime).toISOString(),
  };
}

async function scan(symbol: typeof WATCHLIST[number]) {
  const instrument = getInstrument(symbol)!;
  // Yahoo Finance does not provide the XAUUSD=X ticker reliably (HTTP 404). Use its supported Gold futures candles for technical confirmation, while keeping the displayed quote and trade levels on the live XAU/USD spot feed.
  const candleSymbol = symbol === "XAU/USD" ? "GC=F" : instrument.yahoo;
  if (symbol === "XAU/USD") {
    const [fifteenMinute, hourly, liveQuote] = await Promise.all([
      fetchCandles(candleSymbol, "15m"),
      fetchCandles(candleSymbol, "1h"),
      fetchGoldSpotQuote(),
    ]);
    const now = Date.now();
    const bars15 = closedBars(fifteenMinute.candles, "15m", now);
    const bars1h = closedBars(hourly.candles, "1h", now);
    return goldSignal(bars15, bars1h, liveQuote.price, liveQuote.marketTime, fifteenMinute.marketTime, hourly.marketTime);
  }
  const { candles, price: candlePrice, marketTime: candleTime } = await fetchCandles(candleSymbol, "15m");
  const price = candlePrice;
  const marketTime = candleTime;
  const interval = timeframeMs("15m");
  const now = Date.now();
  const candlesFresh = Number.isFinite(candleTime) && now - candleTime <= interval * 3;
  const quoteFresh = Number.isFinite(marketTime) && now - marketTime <= (symbol === "XAU/USD" ? 120_000 : interval * 3);
  const fresh = candlesFresh && quoteFresh;
  const closed = candles.filter((c) => c.t + interval <= now);
  const last = closed.at(-1);
  const closes = closed.map((c) => c.c);
  const fastAverage = sma(closes, 9);
  const slowAverage = sma(closes, 21);
  const trend = fastAverage == null || slowAverage == null ? null : fastAverage > slowAverage ? "buy" : fastAverage < slowAverage ? "sell" : null;
  const breakout = strategySignal("breakout", closed);
  let direction: SignalDirection = "WAIT";
  let confidence = 0;
  let reason = fresh ? "No confirmed setup. Waiting for a closed-candle confirmation." : "Market feed is stale or closed; no new entry.";
  const range = atr(closed);
  if (fresh && last && range && trend && trend === breakout) {
    direction = trend === "buy" ? "BUY" : "SELL";
    confidence = 78;
    reason = "15m SMA(9/21) trend and 20-bar breakout agree on the last closed candle.";
  } else if (fresh && last && trend && breakout && trend !== breakout) {
    reason = "The trend and breakout rules disagree. Waiting for alignment.";
  }
  // Fixed requested signal levels. Pip size is instrument-specific.
  const slDistance = 100 * instrument.pip;
  const tp1Distance = 300 * instrument.pip;
  const tp2Distance = 500 * instrument.pip;
  const decimals = instrument.decimals;
  const stopLoss = direction === "BUY" ? price - slDistance : direction === "SELL" ? price + slDistance : null;
  const takeProfit = direction === "BUY" ? price + tp1Distance : direction === "SELL" ? price - tp1Distance : null;
  const takeProfit2 = direction === "BUY" ? price + tp2Distance : direction === "SELL" ? price - tp2Distance : null;
  return {
    symbol,
    label: symbol === "XAU/USD" ? "Gold · live XAU/USD spot" : symbol === "BTC/USD" ? "Bitcoin · BTC-USD" : symbol === "US100" ? "US100 · Nasdaq 100 index proxy" : "Major forex pair",
    direction,
    confidence,
    price: price.toFixed(decimals),
    entry: direction === "WAIT" ? null : price.toFixed(decimals),
    stopLoss: stopLoss == null ? null : stopLoss.toFixed(decimals),
    takeProfit: takeProfit == null ? null : takeProfit.toFixed(decimals),
    takeProfit2: takeProfit2 == null ? null : takeProfit2.toFixed(decimals),
    reason,
    updatedAt: new Date(marketTime).toISOString(),
  };
}

// The live orders table may not yet have the expires_at migration applied.
    // Until then, enforce each signal plan's term from the order timestamp without
    // querying a column that does not exist. Unknown plans fail closed.
    const SIGNAL_PLAN_MONTHS: Record<string, number> = {
      "starter-signals": 1,
      "pro-signals": 4,
      "elite-vip-signals": 12,
    };
    const { data: approvedSignalOrders, error: accessError } = await context.supabase
      .from("orders")
      .select("id, product_id, created_at")
      .eq("user_id", context.userId)
      .eq("product_type", "signal")
      .eq("status", "approved");
    if (accessError) throw new Error("Could not verify your signal subscription.");
    const now = new Date();
    const hasActiveSignalSubscription = (approvedSignalOrders ?? []).some((order) => {
      const months = SIGNAL_PLAN_MONTHS[order.product_id];
      if (!months || !order.created_at) return false;
      const start = new Date(order.created_at);
      if (Number.isNaN(start.getTime())) return false;
      const expiry = new Date(start);
      const originalDay = expiry.getUTCDate();
      expiry.setUTCDate(1);
      expiry.setUTCMonth(expiry.getUTCMonth() + months);
      const lastDay = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth() + 1, 0)).getUTCDate();
      expiry.setUTCDate(Math.min(originalDay, lastDay));
      return expiry > now;
    });
    if (!hasActiveSignalSubscription) throw new Error("VIP signals are locked. Complete payment and wait for administrator approval.");
    const results = await Promise.all(WATCHLIST.map(async (symbol) => {
      try { return await scan(symbol); }
      catch (error) {
        return {
          symbol, label: symbol === "XAU/USD" ? "Gold" : symbol === "BTC/USD" ? "Bitcoin · BTC-USD" : symbol === "US100" ? "US100 · Nasdaq 100 index proxy" : "Major forex pair",
          direction: "WAIT" as const, confidence: 0, price: "Unavailable", entry: null,
          stopLoss: null, takeProfit: null, takeProfit2: null,
          reason: error instanceof Error ? error.message : "Market data unavailable.",
          updatedAt: null,
        };
      }
    }));
    return { signals: results, scannedAt: new Date().toISOString() };
  });

export const getLiveChartData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { symbol: string }) => d)
  .handler(async ({ data }) => {
    if (!data || typeof data.symbol !== "string" || !WATCHLIST.includes(data.symbol as typeof WATCHLIST[number])) {
      throw new Error("Select a supported chart market.");
    }
    const symbol = data.symbol as typeof WATCHLIST[number];
    const instrument = getInstrument(symbol)!;
    const candleSymbol = symbol === "XAU/USD" ? "GC=F" : instrument.yahoo;
    const { candles, price: candlePrice, marketTime: candleTime } = await fetchCandles(candleSymbol, "15m");
    const liveQuote = symbol === "XAU/USD" ? await fetchGoldSpotQuote() : null;
    const price = liveQuote?.price ?? candlePrice;
    const marketTime = liveQuote?.marketTime ?? candleTime;
    const interval = timeframeMs("15m");
    const now = Date.now();
    const candlesFresh = Number.isFinite(candleTime) && now - candleTime <= interval * 3;
    const quoteFresh = Number.isFinite(marketTime) && now - marketTime <= (symbol === "XAU/USD" ? 120_000 : interval * 3);
    const fresh = candlesFresh && quoteFresh;
    const closed = candles.filter((c) => c.t + interval <= now);
    const closes = closed.map((c) => c.c);
    const fastAverage = sma(closes, 9);
    const slowAverage = sma(closes, 21);
    const trend = fastAverage == null || slowAverage == null ? null : fastAverage > slowAverage ? "buy" : fastAverage < slowAverage ? "sell" : null;
    const breakout = strategySignal("breakout", closed);
    const active = fresh && trend != null && trend === breakout;
    const direction = active ? (trend === "buy" ? "BUY" : "SELL") : "WAIT";
    const entry = active ? price : null;
    const stopLoss = active ? price + (direction === "BUY" ? -1 : 1) * 100 * instrument.pip : null;
    const takeProfit = active ? price + (direction === "BUY" ? 1 : -1) * 300 * instrument.pip : null;
    return {
      symbol,
      candles: candles.slice(-80),
      price,
      direction,
      entry,
      stopLoss,
      takeProfit,
      confidence: active ? 78 : 0,
      reason: !fresh ? "Market feed is stale or closed; waiting for fresh data." : active ? "15m SMA(9/21) trend and 20-bar breakout agree on the last closed candle." : "No confirmed setup. Waiting for a closed-candle confirmation.",
      marketTime: new Date(marketTime).toISOString(),
      pip: instrument.pip,
      decimals: instrument.decimals,
    };
  });
