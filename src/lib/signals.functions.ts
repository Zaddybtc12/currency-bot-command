import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fetchCandles, getInstrument, sma, strategySignal, timeframeMs, type Candle } from "@/lib/market";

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

async function scan(symbol: typeof WATCHLIST[number]) {
  const instrument = getInstrument(symbol)!;
  // Yahoo Finance does not provide the XAUUSD=X ticker reliably (HTTP 404). Use its supported Gold futures candles for technical confirmation, while keeping the displayed quote and trade levels on the live XAU/USD spot feed.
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
  const tpDistance = 300 * instrument.pip;
  const decimals = instrument.decimals;
  const stopLoss = direction === "BUY" ? price - slDistance : direction === "SELL" ? price + slDistance : null;
  const takeProfit = direction === "BUY" ? price + tpDistance : direction === "SELL" ? price - tpDistance : null;
  return {
    symbol,
    label: symbol === "XAU/USD" ? "Gold · live XAU/USD spot" : symbol === "BTC/USD" ? "Bitcoin · BTC-USD" : symbol === "US100" ? "US100 · Nasdaq 100 index proxy" : "Major forex pair",
    direction,
    confidence,
    price: price.toFixed(decimals),
    stopLoss: stopLoss == null ? null : stopLoss.toFixed(decimals),
    takeProfit: takeProfit == null ? null : takeProfit.toFixed(decimals),
    reason,
    updatedAt: new Date(marketTime).toISOString(),
  };
}

export const scanLiveSignals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const results = await Promise.all(WATCHLIST.map(async (symbol) => {
      try { return await scan(symbol); }
      catch (error) {
        return {
          symbol, label: symbol === "XAU/USD" ? "Gold" : symbol === "BTC/USD" ? "Bitcoin · BTC-USD" : symbol === "US100" ? "US100 · Nasdaq 100 index proxy" : "Major forex pair",
          direction: "WAIT" as const, confidence: 0, price: "Unavailable",
          stopLoss: null, takeProfit: null,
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
