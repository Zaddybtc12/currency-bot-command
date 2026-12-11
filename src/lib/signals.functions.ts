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

function signalLevels(
  symbol: typeof WATCHLIST[number],
  direction: SignalDirection,
  entry: number,
) {
  if (direction === "WAIT") return { stopLoss: null, takeProfit: null, takeProfit2: null };
  const pip = getInstrument(symbol)?.pip;
  if (!pip) return { stopLoss: null, takeProfit: null, takeProfit2: null };
  const side = direction === "BUY" ? 1 : -1;
  return {
    stopLoss: entry - side * 100 * pip,
    takeProfit: entry + side * 200 * pip,
    takeProfit2: entry + side * 400 * pip,
  };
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
  const fresh = Date.now() - marketTime <= 120_000 &&
    Date.now() - candlesTime <= timeframeMs("15m") * 3 &&
    Date.now() - hourlyTime <= timeframeMs("1h") * 3;
  let direction: SignalDirection = "WAIT";
  let confidence = 0;
  let reason = "Waiting for a confirmed 15m setup aligned with the 1h trend.";

  if (!fresh) {
    reason = "Gold spot quote or 15m/1h candles are stale; no new entry.";
  } else if (bars15.length < 60 || bars1h.length < 50 || !last || !range || momentum == null ||
    fast15 == null || slow15 == null || fast1h == null || slow1h == null) {
    reason = "Not enough closed 15m and 1h candles to validate a Gold setup.";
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
      confidence = 82;
      reason = "Confirmed 15m breakout retest with bullish 1h and 15m trend and RSI confirmation.";
    } else if (bearishTrend && retest === "sell" && momentum >= 32 && momentum <= 48) {
      direction = "SELL";
      confidence = 82;
      reason = "Confirmed 15m breakdown retest with bearish 1h and 15m trend and RSI confirmation.";
    } else {
      reason = "No valid Gold entry: waiting for aligned 1h/15m trend, breakout retest and RSI confirmation.";
    }
  }
  const levels = signalLevels("XAU/USD", direction, spotPrice);
  return {
    symbol: "XAU/USD" as const,
    label: "Gold · 15m setup / 1h confirmation",
    direction,
    confidence,
    price: spotPrice.toFixed(2),
    entry: direction === "WAIT" ? null : spotPrice.toFixed(2),
    stopLoss: levels.stopLoss == null ? null : levels.stopLoss.toFixed(2),
    takeProfit: levels.takeProfit == null ? null : levels.takeProfit.toFixed(2),
    takeProfit2: levels.takeProfit2 == null ? null : levels.takeProfit2.toFixed(2),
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
  const [fifteenMinute, hourly] = await Promise.all([
    fetchCandles(candleSymbol, "15m"),
    fetchCandles(candleSymbol, "1h"),
  ]);
  const now = Date.now();
  const bars15 = closedBars(fifteenMinute.candles, "15m", now);
  const bars1h = closedBars(hourly.candles, "1h", now);
  if (symbol === "XAU/USD") {
    const liveQuote = await fetchGoldSpotQuote();
    return goldSignal(bars15, bars1h, liveQuote.price, liveQuote.marketTime, fifteenMinute.marketTime, hourly.marketTime);
  }

  const instrument = getInstrument(symbol)!;
  const price = fifteenMinute.price;
  const marketTime = fifteenMinute.marketTime;
  const closes15 = bars15.map((c) => c.c);
  const closes1h = bars1h.map((c) => c.c);
  const fast15 = sma(closes15, 9), slow15 = sma(closes15, 21);
  const fast1h = sma(closes1h, 9), slow1h = sma(closes1h, 21);
  const breakout = strategySignal("breakout", bars15);
  const fresh = Number.isFinite(marketTime) && now - marketTime <= timeframeMs("15m") * 3 &&
    Number.isFinite(hourly.marketTime) && now - hourly.marketTime <= timeframeMs("1h") * 3;
  let direction: SignalDirection = "WAIT";
  let confidence = 0;
  let reason = fresh ? "Waiting for a confirmed 15m breakout aligned with the 1h trend." : "15m or 1h market feed is stale; no new entry.";
  if (fresh && bars15.length >= 22 && bars1h.length >= 22 &&
    fast15 != null && slow15 != null && fast1h != null && slow1h != null) {
    const bullish = fast15 > slow15 && fast1h > slow1h;
    const bearish = fast15 < slow15 && fast1h < slow1h;
    if (breakout === "buy" && bullish) {
      direction = "BUY";
      confidence = 78;
      reason = "15m 20-bar upside breakout confirmed by bullish 1h and 15m SMA(9/21) trends.";
    } else if (breakout === "sell" && bearish) {
      direction = "SELL";
      confidence = 78;
      reason = "15m 20-bar downside breakout confirmed by bearish 1h and 15m SMA(9/21) trends.";
    } else if (breakout) {
      reason = "15m breakout conflicts with the 1h/15m trend filter. Waiting for alignment.";
    }
  } else if (fresh) {
    reason = "Not enough closed 15m and 1h candles to validate a setup.";
  }
  const levels = signalLevels(symbol, direction, price);
  const decimals = instrument.decimals;
  return {
    symbol,
    label: symbol === "BTC/USD" ? "Bitcoin · 15m setup / 1h confirmation" : symbol === "US100" ? "US100 · 15m setup / 1h confirmation" : "Forex · 15m setup / 1h confirmation",
    direction,
    confidence,
    price: price.toFixed(decimals),
    entry: direction === "WAIT" ? null : price.toFixed(decimals),
    stopLoss: levels.stopLoss == null ? null : levels.stopLoss.toFixed(decimals),
    takeProfit: levels.takeProfit == null ? null : levels.takeProfit.toFixed(decimals),
    takeProfit2: levels.takeProfit2 == null ? null : levels.takeProfit2.toFixed(decimals),
    reason,
    updatedAt: new Date(marketTime).toISOString(),
  };
}

export const scanLiveSignals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const SIGNAL_PLAN_MONTHS: Record<string, number> = {
      "starter-signals": 1, "pro-signals": 4, "elite-vip-signals": 12,
    };
    const { data: approvedSignalOrders, error: accessError } = await context.supabase
      .from("orders").select("id, product_id, created_at")
      .eq("user_id", context.userId).eq("product_type", "signal").eq("status", "approved");
    if (accessError) throw new Error("Could not verify your signal subscription.");
    const now = new Date();
    const hasActiveSignalSubscription = (approvedSignalOrders ?? []).some((order: { product_id: string; created_at: string | null }) => {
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
          reason: error instanceof Error ? error.message : "Market data unavailable.", updatedAt: null,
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
