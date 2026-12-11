import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DXY_YAHOO, fetchQuote } from "@/lib/market";

export const PREDICTION_PAIRS = ["XAU/USD", "EUR/USD", "GBP/USD", "USD/JPY", "DXY"] as const;
const PAIR_YAHOO: Record<string, string> = { "XAU/USD": "GC=F", "EUR/USD": "EURUSD=X", "GBP/USD": "GBPUSD=X", "USD/JPY": "USDJPY=X", DXY: DXY_YAHOO };

interface FFEvent { title: string; country: string; date: string; impact: string; forecast: string; previous: string; actual?: string }

/** Syncs the full current month of high-impact events across all currencies (at most every 30 min). */
export const syncNewsEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: st, error: stateReadError } = await supabaseAdmin.from("sync_state").select("synced_at").eq("key", "ff_calendar").maybeSingle();
  if (stateReadError) throw new Error(`Could not check calendar sync status: ${stateReadError.message}`);
  if (st && Date.now() - new Date(st.synced_at).getTime() < 30 * 60_000) return { synced: false };
  const res = await fetch("https://nfs.faireconomy.media/ff_calendar_thismonth.json", { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) return { synced: false, error: `Calendar feed ${res.status}` };
  const events = ((await res.json()) as FFEvent[]).filter((e) => e.impact === "High" && typeof e.country === "string" && e.country.length > 0 && Number.isFinite(new Date(e.date).getTime()));
  const rows = events.map((e) => ({
    external_key: `${e.title}|${e.date}`, title: e.title, currency: e.country, impact: "high",
    event_time: new Date(e.date).toISOString(), forecast: e.forecast ?? "", previous: e.previous ?? "", actual: e.actual ?? "",
  }));
  if (rows.length) {
    const { error: upsertError } = await supabaseAdmin.from("news_events").upsert(rows, { onConflict: "external_key" });
    if (upsertError) throw new Error(`Could not save economic calendar: ${upsertError.message}`);
  }
  const { error: stateError } = await supabaseAdmin.from("sync_state").upsert({ key: "ff_calendar", synced_at: new Date().toISOString() });
  if (stateError) throw new Error(`Could not record calendar sync: ${stateError.message}`);
  return { synced: true, count: rows.length };
});

const schema = {
  type: "object", additionalProperties: false, required: ["predictions"],
  properties: {
    predictions: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["pair", "bias", "confidence", "entry_zone", "stop_loss", "tp1", "tp2", "tp3", "macro_analysis", "market_sentiment", "technical_analysis", "risk_analysis"],
        properties: {
          pair: { type: "string", enum: [...PREDICTION_PAIRS] },
          bias: { type: "string", enum: ["Buy", "Sell", "Neutral"] },
          confidence: { type: "integer" },
          entry_zone: { type: "string" }, stop_loss: { type: "string" },
          tp1: { type: "string" }, tp2: { type: "string" }, tp3: { type: "string" },
          macro_analysis: { type: "string" }, market_sentiment: { type: "string" },
          technical_analysis: { type: "string" }, risk_analysis: { type: "string" },
        },
      },
    },
  },
} as const;

/** Generates AI predictions for an event from live prices. Auto: only within 1h before the event. Admins may force. */
export const generateLivePrediction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { eventId: string; force?: boolean }) => d)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ev } = await supabaseAdmin.from("news_events").select("*").eq("id", data.eventId).maybeSingle();
    if (!ev) throw new Error("Event not found");
    const { count, error: countError } = await supabaseAdmin.from("predictions").select("id", { count: "exact", head: true }).eq("news_event_id", ev.id);
    if (countError) throw new Error(countError.message);
    if ((count ?? 0) > 0 && !data.force) return { created: 0 };
    const mins = (new Date(ev.event_time).getTime() - Date.now()) / 60_000;
    if (data.force) {
      const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
      if (!isAdmin) throw new Error("Admin access only.");
    } else if (mins > 60 || mins < -30) {
      throw new Error("AI predictions auto-generate 1 hour before the event.");
    }
    const quotes: Record<string, number> = {};
    await Promise.all(PREDICTION_PAIRS.map(async (p) => { try { quotes[p] = (await fetchQuote(PAIR_YAHOO[p]!)).price; } catch { /* skip */ } }));
    if (!Object.keys(quotes).length) throw new Error("Live market data unavailable — try again shortly.");

    const { streamResponse } = await import("@lovable.dev/ai-gateway");
    const prompt = `High-impact event: ${ev.title} (${ev.currency}) at ${ev.event_time}. Forecast: ${ev.forecast || "n/a"}. Previous: ${ev.previous || "n/a"}.
Live prices right now: ${Object.entries(quotes).map(([k, v]) => `${k} ${v}`).join(", ")}.
For each of ${PREDICTION_PAIRS.filter((p) => quotes[p] != null).join(", ")} give a pre-news bias, confidence 0-100, entry zone, stop loss and three take profits as price levels near the live price, and short macro, sentiment, technical and risk analysis (2-3 sentences each). Be realistic: these are probabilistic forecasts, not guarantees.`;
    let text = "";
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: "You are a professional FX macro analyst. Return only data matching the schema.",
      input: prompt,
      text: { format: { type: "json_schema", name: "predictions", schema, strict: true } },
    });
    for await (const evt of stream) {
      if (evt.type === "response.output_text.delta") text += evt.delta;
    }
    const parsed = JSON.parse(text) as { predictions: Array<Record<string, string | number>> };
    const rows = parsed.predictions.filter((p) => quotes[String(p["pair"])] != null).map((p) => ({
      news_event_id: ev.id, pair: String(p["pair"]), bias: String(p["bias"]),
      confidence: Math.min(100, Math.max(0, Math.round(Number(p["confidence"])))),
      current_price: quotes[String(p["pair"])]!, entry_zone: String(p["entry_zone"]), stop_loss: String(p["stop_loss"]),
      tp1: String(p["tp1"]), tp2: String(p["tp2"]), tp3: String(p["tp3"]),
      macro_analysis: String(p["macro_analysis"]), market_sentiment: String(p["market_sentiment"]),
      technical_analysis: String(p["technical_analysis"]), risk_analysis: String(p["risk_analysis"]),
      source: "ai", created_by: context.userId,
    }));
    if (rows.length) {
      const { error: saveError } = await supabaseAdmin.from("predictions").upsert(rows, { onConflict: "news_event_id,pair" });
      if (saveError) throw new Error(`Could not save AI predictions: ${saveError.message}`);
    }
    return { created: rows.length };
  });
