import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createPythMcpClient, findPythFeed, parsePythCandles, parsePythLatestPrice } from "@/lib/pyth";
import { evaluateBtcSignal } from "@/lib/pyth-btc-strategy";

const SIGNAL_PLAN_MONTHS: Record<string, number> = {
  "starter-signals": 1,
  "pro-signals": 4,
  "elite-vip-signals": 12,
};

function hasActiveSignalSubscription(orders: Array<{ product_id: string; created_at: string | null }>) {
  const now = Date.now();
  return orders.some((order) => {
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
    return expiry.getTime() > now;
  });
}

export const scanPythBtcSignal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: orders, error } = await context.supabase
      .from("orders")
      .select("product_id, created_at")
      .eq("user_id", context.userId)
      .eq("product_type", "signal")
      .eq("status", "approved");
    if (error) throw new Error("Could not verify your signal subscription.");
    if (!hasActiveSignalSubscription(orders ?? [])) {
      throw new Error("VIP signals are locked. Complete payment and wait for administrator approval.");
    }

    const apiKey = process.env["PYTH_PRO_API_KEY"];
    if (!apiKey) throw new Error("Pyth is not configured yet. Add PYTH_PRO_API_KEY to the server environment.");

    const client = await createPythMcpClient(apiKey);
    const catalog = await client.callTool("get_symbols", { query: "BTC/USD", limit: 50 });
    const feed = findPythFeed(catalog);
    const symbol = feed.symbol;
    const now = Math.floor(Date.now() / 1000);
    const [latestPayload, candles5Payload, candles15Payload] = await Promise.all([
      client.callTool("get_latest_price", {
        symbols: [symbol],
        channel: "real_time",
        properties: ["price", "bestBidPrice", "bestAskPrice", "confidence", "publisherCount", "feedUpdateTimestamp"],
      }),
      client.callTool("get_candlestick_data", {
        symbol,
        resolution: "5",
        from: now - 120 * 5 * 60,
        to: now,
        channel: "fixed_rate@200ms",
      }),
      client.callTool("get_candlestick_data", {
        symbol,
        resolution: "15",
        from: now - 120 * 15 * 60,
        to: now,
        channel: "fixed_rate@200ms",
      }),
    ]);

    const quote = parsePythLatestPrice(latestPayload);
    const candles5m = parsePythCandles(candles5Payload);
    const candles15m = parsePythCandles(candles15Payload);
    const signal = evaluateBtcSignal({
      candles5m: candles5m.candles,
      candles15m: candles15m.candles,
      price: quote.price,
      marketTime: quote.marketTime,
    });

    return {
      signal,
      feedSymbol: symbol,
      scannedAt: new Date().toISOString(),
      dataSource: "Pyth Pro MCP",
      mode: "signals_only" as const,
    };
  });
