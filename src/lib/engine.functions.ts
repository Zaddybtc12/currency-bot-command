import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PLAN_RULES, STRATEGIES, bestPlan, fetchQuote, getInstrument, DXY_YAHOO, INSTRUMENTS } from "@/lib/market";

async function planFor(supabase: { from: Function } & any, userId: string) {
  const { data } = await supabase.from("orders").select("product_id").eq("user_id", userId).eq("product_type", "bot").eq("status", "approved");
  return bestPlan((data ?? []).map((r: { product_id: string }) => r.product_id));
}

export interface BotInput {
  name: string; strategy: string; symbol: string; timeframe: string; lot_size: number;
  stop_loss_pips: number; take_profit_pips: number; max_open_trades: number; max_daily_loss: number;
}

export function validateBotInput(d: BotInput, plan: string | null): string | null {
  if (!plan) return "You need an approved bot plan to create a bot.";
  const rules = PLAN_RULES[plan]!;
  if (!d.name.trim() || d.name.length > 60) return "Enter a bot name (max 60 characters).";
  if (!(d.strategy in STRATEGIES)) return "Choose a strategy.";
  if (!getInstrument(d.symbol) || !rules.symbols.includes(d.symbol)) return `${d.symbol} is not included in your plan.`;
  if (!["1m", "5m", "15m", "1h"].includes(d.timeframe)) return "Invalid timeframe.";
  if (!(d.lot_size >= 0.01 && d.lot_size <= 10)) return "Lot size must be between 0.01 and 10.";
  if (!(d.stop_loss_pips > 0) || !(d.take_profit_pips > 0)) return "Stop loss and take profit are required.";
  if (!(d.max_open_trades >= 1 && d.max_open_trades <= 10)) return "Max open trades must be 1–10.";
  if (!(d.max_daily_loss > 0)) return "Max daily loss must be greater than 0.";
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
  .inputValidator((d: BotInput) => d)
  .handler(async ({ data, context }) => {
    const plan = await planFor(context.supabase, context.userId);
    const err = validateBotInput(data, plan);
    if (err) throw new Error(err);
    const { count } = await context.supabase.from("bots").select("id", { count: "exact", head: true }).eq("user_id", context.userId);
    if ((count ?? 0) >= PLAN_RULES[plan!]!.maxBots) throw new Error(`Your plan allows ${PLAN_RULES[plan!]!.maxBots} bot(s).`);
    const { error } = await context.supabase.from("bots").insert({ ...data, name: data.name.trim(), plan_id: plan!, user_id: context.userId, status: "stopped", mode: "paper" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

type Action = "start" | "stop" | "pause" | "resume" | "delete";
export const controlBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { botId: string; action: Action }) => d)
  .handler(async ({ data, context }) => {
    const { data: bot } = await context.supabase.from("bots").select("*").eq("id", data.botId).eq("user_id", context.userId).maybeSingle();
    if (!bot) throw new Error("Bot not found");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const log = (message: string) => supabaseAdmin.from("bot_logs").insert({ bot_id: bot.id, user_id: bot.user_id, level: "info", message });
    if (data.action === "delete") {
      await supabaseAdmin.from("bots").delete().eq("id", bot.id);
      return { ok: true };
    }
    const allowed: Record<string, string[]> = { start: ["stopped"], pause: ["running"], resume: ["paused"], stop: ["running", "paused"] };
    if (!allowed[data.action]!.includes(bot.status)) throw new Error(`Cannot ${data.action} a ${bot.status} bot.`);
    if (data.action === "start" || data.action === "resume") {
      const plan = await planFor(context.supabase, context.userId);
      if (!plan || !PLAN_RULES[plan]!.symbols.includes(bot.symbol)) throw new Error("Your plan no longer covers this bot.");
    }
    const status = data.action === "start" || data.action === "resume" ? "running" : data.action === "pause" ? "paused" : "stopped";
    await supabaseAdmin.from("bots").update({ status, last_error: null, last_tick_at: null }).eq("id", bot.id);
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
        await supabaseAdmin.from("bots").update({ paper_balance: bal }).eq("id", bot.id);
      }
    }
    await log(`Bot ${status === "running" ? (data.action === "resume" ? "resumed" : "started") : status} (paper trading).`);
    if (status === "running") {
      const { tickBot } = await import("@/server/engine.server");
      const { data: fresh } = await supabaseAdmin.from("bots").select("*").eq("id", bot.id).single();
      if (fresh) await tickBot(supabaseAdmin, fresh);
    }
    return { ok: true };
  });

export const closeTrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tradeId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: t } = await context.supabase.from("trades").select("*").eq("id", data.tradeId).eq("user_id", context.userId).eq("status", "open").maybeSingle();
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
    const { data: bots } = await context.supabase.from("bots").select("*").eq("user_id", context.userId).eq("status", "running");
    if (!bots?.length) return { ticked: 0 };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { tickBots } = await import("@/server/engine.server");
    return { ticked: await tickBots(supabaseAdmin, bots) };
  });

/** Public live quotes for the dashboards. */
export const getQuotes = createServerFn({ method: "GET" })
  .inputValidator((d: { symbols: string[] }) => ({ symbols: d.symbols.slice(0, 12) }))
  .handler(async ({ data }) => {
    const out: Record<string, { price: number; changePct: number; marketTime: number } | null> = {};
    await Promise.all(data.symbols.map(async (s) => {
      const y = s === "DXY" ? DXY_YAHOO : INSTRUMENTS.find((i) => i.symbol === s)?.yahoo;
      if (!y) { out[s] = null; return; }
      try { out[s] = await fetchQuote(y); } catch { out[s] = null; }
    }));
    return out;
  });
