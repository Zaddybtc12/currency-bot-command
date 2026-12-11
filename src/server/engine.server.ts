// Paper-trading execution engine. Server-only: uses the service client to write trades/logs.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  checkExit, fetchCandles, getInstrument, goldScalpSignal, levels, pipValue, timeframeMs, tradePnl,
} from "@/lib/market";

type Admin = SupabaseClient<Database>;
type Bot = Database["public"]["Tables"]["bots"]["Row"];

async function log(db: Admin, bot: Bot, level: "info" | "warn" | "error" | "trade", message: string) {
  await db.from("bot_logs").insert({ bot_id: bot.id, user_id: bot.user_id, level, message });
}
async function notify(db: Admin, userId: string, title: string, body: string) {
  await db.from("notifications").insert({ user_id: userId, title, body, link: "/bots" });
}

/** One engine pass for a bot: manage open trades (SL/TP), enforce risk limits, open new trades on signals. */
export async function tickBot(db: Admin, bot: Bot): Promise<void> {
  // Claim this tick with a compare-and-swap on last_tick_at. This prevents
  // the dashboard poller and scheduled worker from executing the same bot
  // concurrently and opening/closing duplicate paper trades.
  const claimedAt = new Date().toISOString();
  let claim = db.from("bots").update({ last_tick_at: claimedAt })
    .eq("id", bot.id).eq("status", "running");
  claim = bot.last_tick_at
    ? claim.eq("last_tick_at", bot.last_tick_at)
    : claim.is("last_tick_at", null);
  const { data: claimed, error: claimError } = await claim.select("id").maybeSingle();
  if (claimError) throw claimError;
  if (!claimed) return;

  const inst = getInstrument(bot.symbol);
  if (!inst) {
    await log(db, bot, "error", `Unknown instrument ${bot.symbol}`);
    await db.from("bots").update({ status: "stopped", last_error: "Unknown instrument" }).eq("id", bot.id);
    return;
  }
  if (bot.symbol !== "XAU/USD") {
    const reason = "Gold-only scalping mode: this bot is paused because it is not configured for XAU/USD.";
    await db.from("bots").update({ status: "paused", last_error: reason }).eq("id", bot.id);
    await log(db, bot, "warn", reason);
    return;
  }
  try {
    const [oneMinute, fiveMinute, fifteenMinute] = await Promise.all([
      fetchCandles(inst.yahoo, "1m"),
      fetchCandles(inst.yahoo, "5m"),
      fetchCandles(inst.yahoo, "15m"),
    ]);
    const price = oneMinute.price;
    const now = Date.now();
    const closed1m = oneMinute.candles.filter((k) => k.t + timeframeMs("1m") <= now);
    const closed5m = fiveMinute.candles.filter((k) => k.t + timeframeMs("5m") <= now);
    const closed15m = fifteenMinute.candles.filter((k) => k.t + timeframeMs("15m") <= now);
    const age1m = closed1m.length ? now - (closed1m.at(-1)!.t + timeframeMs("1m")) : Infinity;
    const age5m = closed5m.length ? now - (closed5m.at(-1)!.t + timeframeMs("5m")) : Infinity;
    const age15m = closed15m.length ? now - (closed15m.at(-1)!.t + timeframeMs("15m")) : Infinity;
    const stale = age1m > 5 * 60_000 || age5m > 20 * 60_000 || age15m > 45 * 60_000 ||
      !Number.isFinite(price) || price <= 0;

    // 1) Manage open trades
    const { data: open } = await db.from("trades").select("*").eq("bot_id", bot.id).eq("status", "open");
    let balance = Number(bot.paper_balance);
    for (const t of open ?? []) {
      const after = candles.filter((k) => k.t >= new Date(t.opened_at).getTime());
      const side = t.side as "buy" | "sell";
      const exit = checkExit(side, Number(t.stop_loss), Number(t.take_profit), after);
      if (exit) {
        const pnl = tradePnl(side, Number(t.entry_price), exit.price, Number(t.lot_size), inst);
        const { data: closedTrade, error: closeError } = await db.from("trades").update({
          status: "closed", exit_price: exit.price, pnl, close_reason: exit.reason, closed_at: new Date(exit.t).toISOString(),
        }).eq("id", t.id).eq("status", "open").select("id").maybeSingle();
        if (closeError) throw closeError;
        // A competing tick or manual close may have closed this trade first.
        if (!closedTrade) continue;
        balance += pnl;
        const msg = `Closed ${side.toUpperCase()} ${bot.symbol} at ${exit.price.toFixed(inst.decimals)} (${exit.reason === "stop_loss" ? "stop loss" : "take profit"}) · paper P/L ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}`;
        await log(db, bot, "trade", msg);
        await notify(db, bot.user_id, `${bot.name}: trade closed`, msg);
      }
    }

    // 2) Daily loss limit
    const since = new Date(); since.setUTCHours(0, 0, 0, 0);
    const { data: today } = await db.from("trades").select("pnl").eq("bot_id", bot.id).eq("status", "closed").gte("closed_at", since.toISOString());
    const dayPnl = (today ?? []).reduce((s, r) => s + Number(r.pnl ?? 0), 0);
    const patch: Database["public"]["Tables"]["bots"]["Update"] = { last_tick_at: new Date().toISOString(), last_error: null, paper_balance: balance };
    if (dayPnl <= -Number(bot.max_daily_loss)) {
      patch.status = "paused";
      await db.from("bots").update(patch).eq("id", bot.id);
      const msg = `Daily loss limit reached (${dayPnl.toFixed(2)}). Bot paused.`;
      await log(db, bot, "warn", msg);
      await notify(db, bot.user_id, `${bot.name} paused`, msg);
      return;
    }

    // 3) New entries
    if (stale) {
      patch.last_error = `Gold market feed is stale/incomplete — waiting for fresh 1m, 5m and 15m candles (ages: ${Math.round(age1m / 60000)}m / ${Math.round(age5m / 60000)}m / ${Math.round(age15m / 60000)}m).`;
    } else {
      const closed = closed1m;
      const last = closed.at(-1);
      const signal = goldScalpSignal(closed1m, closed5m, closed15m);
      if (!signal) {
        patch.last_error = "Unified Gold strategy is waiting: 5m/15m trend, 1m pullback/reclaim, RSI, candle strength and breakout must align. No forced entries.";
      }
      if (signal && last) {
        const { count: sameBar, error: sameBarError } = await db.from("trades").select("id", { count: "exact", head: true })
          .eq("bot_id", bot.id).gte("opened_at", new Date(last.t + tfMs).toISOString());
        if (sameBarError) throw sameBarError;
        const { data: currentlyOpen, error: openReadError } = await db.from("trades").select("lot_size, entry_price, stop_loss")
          .eq("bot_id", bot.id).eq("status", "open");
        if (openReadError) throw openReadError;
        const maxPositions = Math.max(5, Math.min(8, Number(bot.max_open_trades) || 8));
        const freeSlots = maxPositions - (currentlyOpen ?? []).length;
        if (!sameBar && freeSlots < 5) {
          patch.last_error = "Waiting for at least 5 free position slots before opening the next Gold batch.";
        }
        if (!sameBar && freeSlots >= 5) {
          const slPips = Number(bot.stop_loss_pips);
          const tpPips = Number(bot.take_profit_pips);
          const perLotPipValue = pipValue(inst, price);
          const existingRisk = (currentlyOpen ?? []).reduce((sum, trade) =>
            sum + (Math.abs(Number(trade.entry_price) - Number(trade.stop_loss)) / inst.pip) * perLotPipValue * Number(trade.lot_size), 0);
          const batchRiskBudget = Math.max(0, balance * 0.01 - existingRisk);
          const rawLots = batchRiskBudget / (freeSlots * slPips * perLotPipValue);
          const automaticLots = Math.floor(rawLots * 100 + 1e-9) / 100;
          if (!(automaticLots >= 0.01) || !Number.isFinite(automaticLots)) {
            patch.last_error = "Gold batch skipped: account balance is too small to open 5–8 positions at the 1% combined risk cap with the current stop loss.";
          } else {
            const lv = levels(signal, price, slPips, tpPips, inst);
            const batch = Array.from({ length: freeSlots }, () => ({
              bot_id: bot.id, user_id: bot.user_id, symbol: "XAU/USD", side: signal,
              lot_size: automaticLots, entry_price: price, stop_loss: lv.stopLoss,
              take_profit: lv.takeProfit, mode: "paper",
            }));
            const { data: opened, error: batchError } = await db.from("trades").insert(batch).select("id");
            if (batchError) throw batchError;
            const msg = `Opened ${opened?.length ?? freeSlots} simultaneous ${signal.toUpperCase()} XAU/USD scalps at ${price.toFixed(inst.decimals)} · automatic size ${automaticLots.toFixed(2)} lots each · combined batch risk capped at 1% of paper balance · SL ${lv.stopLoss.toFixed(inst.decimals)} · TP ${lv.takeProfit.toFixed(inst.decimals)} (paper)`;
            await log(db, bot, "trade", msg);
            await notify(db, bot.user_id, `${bot.name}: Gold scalp batch opened`, msg);
          }
        }
      }
    }
    await db.from("bots").update(patch).eq("id", bot.id);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Engine error";
    await db.from("bots").update({ last_error: message, last_tick_at: new Date().toISOString() }).eq("id", bot.id);
    await log(db, bot, "error", message);
  }
}

/** Tick every running bot whose last tick is older than its minimum interval. */
export async function tickBots(db: Admin, bots: Bot[]) {
  const due = bots.filter((b) => b.status === "running" && (!b.last_tick_at || Date.now() - new Date(b.last_tick_at).getTime() > 20_000));
  for (const b of due) await tickBot(db, b);
  return due.length;
}
