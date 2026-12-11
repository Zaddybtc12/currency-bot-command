// Paper-trading execution engine. Server-only: uses the service client to write trades/logs.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  checkExit, fetchCandles, getInstrument, levels, strategySignal, timeframeMs, tradePnl, type StrategyId,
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
  try {
    const { candles, price, marketTime } = await fetchCandles(inst.yahoo, bot.timeframe);
    const tfMs = timeframeMs(bot.timeframe);
    const now = Date.now();
    const stale = now - marketTime > Math.max(tfMs * 3, 15 * 60_000);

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
      patch.last_error = "Market closed or data delayed — no new trades";
    } else {
      const closed = candles.filter((k) => k.t + tfMs <= now);
      const last = closed.at(-1);
      const openCount = (open ?? []).length - 0;
      const { count: stillOpen } = await db.from("trades").select("id", { count: "exact", head: true }).eq("bot_id", bot.id).eq("status", "open");
      const signal = strategySignal(bot.strategy as StrategyId, closed);
      if (signal && last && (stillOpen ?? openCount) < bot.max_open_trades) {
        const { count: sameBar } = await db.from("trades").select("id", { count: "exact", head: true })
          .eq("bot_id", bot.id).gte("opened_at", new Date(last.t + tfMs).toISOString());
        if (!sameBar) {
          const lv = levels(signal, price, Number(bot.stop_loss_pips), Number(bot.take_profit_pips), inst);
          await db.from("trades").insert({
            bot_id: bot.id, user_id: bot.user_id, symbol: bot.symbol, side: signal, lot_size: bot.lot_size,
            entry_price: price, stop_loss: lv.stopLoss, take_profit: lv.takeProfit, mode: "paper",
          });
          const msg = `Opened ${signal.toUpperCase()} ${bot.symbol} ${Number(bot.lot_size).toFixed(2)} lots at ${price.toFixed(inst.decimals)} · SL ${lv.stopLoss.toFixed(inst.decimals)} · TP ${lv.takeProfit.toFixed(inst.decimals)} (paper)`;
          await log(db, bot, "trade", msg);
          await notify(db, bot.user_id, `${bot.name}: trade opened`, msg);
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
