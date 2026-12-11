import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PLAN_RULES, STRATEGIES, bestPlan, fetchQuote, getInstrument, DXY_YAHOO, INSTRUMENTS } from "@/lib/market";

const BOT_PLAN_MONTHS: Record<string, number> = { "starter-bot": 1, "pro-bot": 4, "elite-bot": 12 };

function botPlanExpiry(order: { product_id: string; created_at: string | null }) {
  const months = BOT_PLAN_MONTHS[order.product_id];
  const startValue = order.created_at;
  if (!months || !startValue) return null;
  const expiry = new Date(startValue);
  if (Number.isNaN(expiry.getTime())) return null;
  const day = expiry.getUTCDate();
  expiry.setUTCDate(1);
  expiry.setUTCMonth(expiry.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth() + 1, 0)).getUTCDate();
  expiry.setUTCDate(Math.min(day, lastDay));
  return expiry;
}

async function planFor(supabase: { from: Function } & any, userId: string) {
  const { data, error } = await supabase.from("orders")
    .select("product_id, created_at")
    .eq("user_id", userId).eq("product_type", "bot").eq("status", "approved");
  if (error) throw new Error(`Could not verify your bot plan: ${error.message}`);
  const now = Date.now();
  const active = (data ?? []).filter((order: { product_id: string; created_at: string | null }) => {
    const expiry = botPlanExpiry(order);
    return !!expiry && expiry.getTime() > now;
  });
  return bestPlan(active.map((order: { product_id: string }) => order.product_id));
}

export interface BotInput {
  name: string; strategy: string; symbol: string; timeframe: string; lot_size: number;
  stop_loss_pips: number; take_profit_pips: number; max_open_trades: number; max_daily_loss: number;
}

export function validateBotInput(d: BotInput, plan: string | null): string | null {
  if (!plan) return "You need an approved bot plan to create a bot.";
  const rules = PLAN_RULES[plan]!;
  if (typeof d.name !== "string" || !d.name.trim() || d.name.trim().length > 60) return "Enter a bot name (max 60 characters).";
  if (typeof d.strategy !== "string" || !Object.hasOwn(STRATEGIES, d.strategy)) return "Choose a strategy.";
  if (d.symbol !== "XAU/USD" || !getInstrument(d.symbol) || !rules.symbols.includes(d.symbol)) return "This bot is configured for Gold (XAU/USD) only.";
  if (d.timeframe !== "1m") return "Gold scalping bots must use the 1-minute timeframe.";
  if (!Number.isFinite(d.lot_size) || d.lot_size < 0.01 || d.lot_size > 10) return "Lot size must be between 0.01 and 10.";
  if (!Number.isFinite(d.stop_loss_pips) || d.stop_loss_pips <= 0 || d.stop_loss_pips > 100000 || !Number.isFinite(d.take_profit_pips) || d.take_profit_pips <= 0 || d.take_profit_pips > 100000) return "Stop loss and take profit must be between 0 and 100,000 pips.";
  if (!Number.isInteger(d.max_open_trades) || d.max_open_trades < 5 || d.max_open_trades > 8) return "Gold scalping bots must use 5–8 simultaneous positions.";
  if (!Number.isFinite(d.max_daily_loss) || d.max_daily_loss <= 0 || d.max_daily_loss > 1000000) return "Maximum daily loss must be greater than 0 and no more than 1,000,000.";
  return null;
}

export const getBotPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const plan = await planFor(context.supabase, context.userId);
    return { plan, rules: plan ? PLAN_RULES[plan]! : null };
  });

export const createBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: BotInput) => d)
  .handler(async ({ data, context }) => {
    const plan = await planFor(context.supabase, context.userId);
    const err = validateBotInput(data, plan);
    if (err) throw new Error(err);
    const { count, error: countError } = await context.supabase.from("bots").select("id", { count: "exact", head: true }).eq("user_id", context.userId).or("last_error.is.null,last_error.neq.BOT_DELETED_ARCHIVE");
    if (countError) throw new Error(`Could not verify your bot limit: ${countError.message}`);
    if ((count ?? 0) >= PLAN_RULES[plan!]!.maxBots) throw new Error(`Your plan allows ${PLAN_RULES[plan!]!.maxBots} bot(s).`);
    // The live database still has its legacy strategy CHECK constraint. Store its
    // supported "breakout" enum value; the paper engine itself always runs the
    // Gold confluence strategy for XAU/USD and does not branch on this column.
    const { error } = await context.supabase.from("bots").insert({ ...data, strategy: "breakout", name: data.name.trim(), plan_id: plan!, user_id: context.userId, status: "stopped", mode: "paper", paper_balance: 20 });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

type Action = "start" | "stop" | "pause" | "resume" | "delete";
export const controlBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { botId: string; action: Action }) => d)
  .handler(async ({ data, context }) => {
    if (!data || typeof data.botId !== "string" || !["start", "stop", "pause", "resume", "delete"].includes(data.action)) {
      throw new Error("Invalid bot action.");
    }
    const { data: bot, error: botError } = await context.supabase.from("bots").select("*").eq("id", data.botId).eq("user_id", context.userId).maybeSingle();
    if (botError) throw new Error(botError.message);
    if (!bot) throw new Error("Bot not found");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const log = (message: string) => supabaseAdmin.from("bot_logs").insert({ bot_id: bot.id, user_id: bot.user_id, level: "info", message });
    if (data.action === "delete") {
      if (bot.status === "running") throw new Error("Stop the bot before removing it.");
      const { count: openCount, error: openError } = await supabaseAdmin
        .from("trades").select("id", { count: "exact", head: true })
        .eq("bot_id", bot.id).eq("status", "open");
      if (openError) throw new Error(openError.message);
      if ((openCount ?? 0) > 0) throw new Error("This bot still has open trades. Stop the bot first to close them, then remove it.");
      // Soft-delete the bot so its trade history and activity logs remain available.
      const { error: archiveError } = await supabaseAdmin.from("bots")
        .update({ status: "stopped", last_error: "BOT_DELETED_ARCHIVE", last_tick_at: null })
        .eq("id", bot.id).eq("user_id", context.userId);
      if (archiveError) throw new Error(archiveError.message);
      return { ok: true };
    }
    const allowed: Record<string, string[]> = { start: ["stopped"], pause: ["running"], resume: ["paused"], stop: ["running", "paused"] };
    if (!allowed[data.action]!.includes(bot.status)) throw new Error(`Cannot ${data.action} a ${bot.status} bot.`);
    if (data.action === "start" || data.action === "resume") {
      const plan = await planFor(context.supabase, context.userId);
      if (!plan || !PLAN_RULES[plan]!.symbols.includes(bot.symbol)) throw new Error("Your plan no longer covers this bot.");
      const { count, error: countError } = await context.supabase.from("bots").select("id", { count: "exact", head: true }).eq("user_id", context.userId).neq("status", "deleted");
      if (countError) throw new Error(countError.message);
      if ((count ?? 0) > PLAN_RULES[plan]!.maxBots) throw new Error("Your current plan's bot limit is lower than your existing bot count.");
    }
    const status = data.action === "start" || data.action === "resume" ? "running" : data.action === "pause" ? "paused" : "stopped";
    const { error: statusError } = await supabaseAdmin.from("bots").update({ status, last_error: null, last_tick_at: null }).eq("id", bot.id);
    if (statusError) throw new Error(statusError.message);
    if (data.action === "stop") {
      // Stopping closes open paper positions at the current market price.
      const inst = getInstrument(bot.symbol)!;
      const { data: open } = await supabaseAdmin.from("trades").select("*").eq("bot_id", bot.id).eq("status", "open");
      if (open && open.length) {
        const { price } = await fetchQuote(inst.yahoo);
        const { tradePnl } = await import("@/lib/market");
        let bal = Number(bot.paper_balance);
        for (const t of open) {
          const pnl = tradePnl(t.side as "buy" | "sell", Number(t.entry_price), price, Number(t.lot_size), inst);
          const { data: closedTrade, error: closeError } = await supabaseAdmin.from("trades")
            .update({ status: "closed", exit_price: price, pnl, close_reason: "bot_stopped", closed_at: new Date().toISOString() })
            .eq("id", t.id).eq("status", "open").select("id").maybeSingle();
          if (closeError) throw closeError;
          // Only credit a trade if this request actually closed it.
          if (!closedTrade) continue;
          bal += pnl;
          const { error: logError } = await supabaseAdmin.from("bot_logs").insert({ bot_id: bot.id, user_id: bot.user_id, level: "trade", message: `Closed ${t.side.toUpperCase()} ${bot.symbol} at ${price.toFixed(inst.decimals)} (bot stopped) · paper P/L ${pnl.toFixed(2)}` });
          if (logError) throw logError;
        }
        const { error: balanceError } = await supabaseAdmin.from("bots").update({ paper_balance: bal }).eq("id", bot.id);
        if (balanceError) throw new Error(balanceError.message);
      }
    }
    const { error: logError } = await log(`Bot ${status === "running" ? (data.action === "resume" ? "resumed" : "started") : status} (paper trading).`);
    if (logError) throw new Error(logError.message);
    if (status === "running") {
      const { tickBot } = await import("@/server/engine.server");
      const { data: fresh } = await supabaseAdmin.from("bots").select("*").eq("id", bot.id).single();
      if (fresh) await tickBot(supabaseAdmin, fresh);
    }
    return { ok: true };
  });

export const closeTrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { tradeId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: t, error: tradeReadError } = await context.supabase.from("trades").select("*").eq("id", data.tradeId).eq("user_id", context.userId).eq("status", "open").maybeSingle();
    if (tradeReadError) throw new Error(tradeReadError.message);
    if (!t) throw new Error("Open trade not found");
    const inst = getInstrument(t.symbol)!;
    const { price } = await fetchQuote(inst.yahoo);
    const { tradePnl } = await import("@/lib/market");
    const pnl = tradePnl(t.side as "buy" | "sell", Number(t.entry_price), price, Number(t.lot_size), inst);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: closedTrade, error: closeError } = await supabaseAdmin.from("trades")
      .update({ status: "closed", exit_price: price, pnl, close_reason: "manual", closed_at: new Date().toISOString() })
      .eq("id", t.id).eq("status", "open").select("id").maybeSingle();
    if (closeError) throw closeError;
    if (!closedTrade) return { ok: true, alreadyClosed: true };
    const { data: bot, error: botError } = await supabaseAdmin.from("bots").select("paper_balance").eq("id", t.bot_id).single();
    if (botError) throw botError;
    const { error: balanceError } = await supabaseAdmin.from("bots").update({ paper_balance: Number(bot.paper_balance) + pnl }).eq("id", t.bot_id);
    if (balanceError) throw balanceError;
    const { error: logError } = await supabaseAdmin.from("bot_logs").insert({ bot_id: t.bot_id, user_id: t.user_id, level: "trade", message: `Manually closed ${t.side.toUpperCase()} ${t.symbol} at ${price.toFixed(inst.decimals)} · paper P/L ${pnl.toFixed(2)}` });
    if (logError) throw logError;
    return { ok: true };
  });

/** Runs the engine for the caller's running bots (called while the dashboard is open). */
export const tickMyBots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const activePlan = await planFor(context.supabase, context.userId);
    if (!activePlan) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: expiringBots, error: botsReadError } = await supabaseAdmin.from("bots")
        .select("*").eq("user_id", context.userId).in("status", ["running", "paused"]);
      if (botsReadError) throw new Error(botsReadError.message);
      // Stop the bots first so no further trades can be opened after subscription expiry.
      const { error: stopError } = await supabaseAdmin.from("bots")
        .update({ status: "stopped", last_error: "Subscription expired. Purchase a new bot plan to resume trading.", last_tick_at: null })
        .eq("user_id", context.userId).in("status", ["running", "paused"]);
      if (stopError) throw new Error(stopError.message);
      for (const bot of expiringBots ?? []) {
        const { data: openTrades, error: tradesError } = await supabaseAdmin.from("trades")
          .select("*").eq("bot_id", bot.id).eq("status", "open");
        if (tradesError) throw new Error(tradesError.message);
        if (openTrades?.length) {
          try {
            const instrument = getInstrument(bot.symbol);
            if (!instrument) continue;
            const { price } = await fetchQuote(instrument.yahoo);
            const { tradePnl } = await import("@/lib/market");
            let balance = Number(bot.paper_balance);
            for (const trade of openTrades) {
              const pnl = tradePnl(trade.side as "buy" | "sell", Number(trade.entry_price), price, Number(trade.lot_size), instrument);
              const { data: closed, error: closeError } = await supabaseAdmin.from("trades")
                .update({ status: "closed", exit_price: price, pnl, close_reason: "subscription_expired", closed_at: new Date().toISOString() })
                .eq("id", trade.id).eq("status", "open").select("id").maybeSingle();
              if (closeError) throw closeError;
              if (closed) balance += pnl;
            }
            const { error: balanceError } = await supabaseAdmin.from("bots").update({ paper_balance: balance }).eq("id", bot.id);
            if (balanceError) throw balanceError;
          } catch (closeError) {
            await supabaseAdmin.from("bot_logs").insert({
              bot_id: bot.id, user_id: context.userId, level: "warning",
              message: `Subscription expired and bot was stopped, but open paper trades could not be closed because market data was unavailable: ${closeError instanceof Error ? closeError.message : "unknown error"}`,
            });
          }
        }
        await supabaseAdmin.from("bot_logs").insert({
          bot_id: bot.id, user_id: context.userId, level: "info",
          message: "Bot automatically stopped because the subscription expired. Purchase a new bot plan to resume.",
        });
      }
      return { ticked: 0, stopped: true, planExpired: true };
    }
    const { data: bots, error: botsError } = await context.supabase.from("bots").select("*").eq("user_id", context.userId).eq("status", "running");
    if (botsError) throw new Error(botsError.message);
    if (!bots?.length) return { ticked: 0 };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { tickBots } = await import("@/server/engine.server");
    return { ticked: await tickBots(supabaseAdmin, bots) };
  });

/** Public live quotes for the dashboards. */
export const getQuotes = createServerFn({ method: "GET" })
  .validator((d: { symbols: string[] }) => ({ symbols: d.symbols.slice(0, 12) }))
  .handler(async ({ data }) => {
    const out: Record<string, { price: number; changePct: number; marketTime: number } | null> = {};
    await Promise.all(data.symbols.map(async (s) => {
      const y = s === "DXY" ? DXY_YAHOO : INSTRUMENTS.find((i) => i.symbol === s)?.yahoo;
      if (!y) { out[s] = null; return; }
      try { out[s] = await fetchQuote(y); } catch { out[s] = null; }
    }));
    return out;
  });
