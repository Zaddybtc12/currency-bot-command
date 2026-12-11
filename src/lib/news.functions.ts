import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DXY_YAHOO, fetchQuote } from "@/lib/market";

export const PREDICTION_PAIRS = ["XAU/USD", "EUR/USD", "GBP/USD", "USD/JPY", "DXY"] as const;
const PAIR_YAHOO: Record<string, string> = { "XAU/USD": "GC=F", "EUR/USD": "EURUSD=X", "GBP/USD": "GBPUSD=X", "USD/JPY": "USDJPY=X", DXY: DXY_YAHOO };

interface FFEvent {
  title: string; country: string; date: string; impact: string;
  forecast: string; previous: string; actual?: string;
}

function decodeCalendarText(value: string): string {
  return value.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ").trim();
}

function readCell(row: string, cell: string): string {
  // Match the class token regardless of HTML attribute order or quoting.
  const cells = row.match(/<td\\b[^>]*>[\\s\\S]*?<\\/td>/gi) ?? [];
  for (const markup of cells) {
    const attrs = markup.match(/^<td\\b([^>]*)>/i)?.[1] ?? "";
    const className = attrs.match(/class=["']([^"']+)["']/i)?.[1] ?? "";
    if (className.split(/\\s+/).includes("calendar__" + cell)) {
      return decodeCalendarText(markup.replace(/^<td\\b[^>]*>/i, "").replace(/<\\/td>$/i, ""));
    }
  }
  return "";
}

function localCalendarTimeToIso(year: number, monthIndex: number, day: number, hour: number, minute: number): string {
  // Forex Factory calendar timestamps without an offset are in its calendar timezone (New York).
  const target = Date.UTC(year, monthIndex, day, hour, minute);
  let guess = target;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  for (let i = 0; i < 4; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map((part) => [part.type, part.value]));
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second));
    guess += target - represented;
  }
  return new Date(guess).toISOString();
}

function parseCalendarDateTime(value: string, year: number, monthIndex: number, fallbackTime: string): string | null {
  const raw = value.trim();
  // Prefer the visible Forex Factory clock when present. Some calendar responses
  // expose a midnight placeholder in data-event-datetime even though the row has
  // the real scheduled time in its time cell.
  const visibleClock = fallbackTime.match(/(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)/i);
  if (visibleClock) {
    const isoDate = raw.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
    let eventYear = year;
    let eventMonth = monthIndex;
    let eventDay = 0;
    if (isoDate) {
      eventYear = Number(isoDate[1]);
      eventMonth = Number(isoDate[2]) - 1;
      eventDay = Number(isoDate[3]);
    } else {
      const dateLabel = fallbackTime.replace(visibleClock[0], "").trim();
      const parsedDate = new Date(dateLabel + " " + year + " 00:00:00 UTC");
      if (Number.isFinite(parsedDate.getTime())) {
        eventYear = parsedDate.getUTCFullYear();
        eventMonth = parsedDate.getUTCMonth();
        eventDay = parsedDate.getUTCDate();
      }
    }
    if (eventDay) {
      let hour = Number(visibleClock[1]) % 12;
      if (visibleClock[3].toLowerCase() === "pm") hour += 12;
      return localCalendarTimeToIso(eventYear, eventMonth, eventDay, hour, Number(visibleClock[2] ?? 0));
    }
  }
  if (raw) {
    // Preserve explicit UTC offsets supplied by Forex Factory.
    if (/(?:Z|[+-]\\d{2}:?\\d{2})$/i.test(raw)) {
      const timestamp = new Date(raw);
      return Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : null;
    }
    // Offset-free ISO date/time values are calendar-local, not server-local.
    const iso = raw.match(/^(\\d{4})-(\\d{2})-(\\d{2})[T ](\\d{1,2}):(\\d{2})(?::(\\d{2}))?/);
    if (iso) return localCalendarTimeToIso(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), Number(iso[4]), Number(iso[5]));
  }
  const dateMatch = raw.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  const dayText = dateMatch ? Number(dateMatch[3]) : Number(fallbackTime.match(/(?:^|\\s)(\\d{1,2})(?:st|nd|rd|th)?(?:\\s|$)/i)?.[1]);
  const clock = fallbackTime.match(/(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)/i);
  if (!dayText || !clock) return null;
  let hour = Number(clock[1]) % 12;
  if (clock[3].toLowerCase() === "pm") hour += 12;
  return localCalendarTimeToIso(year, monthIndex, dayText, hour, Number(clock[2] ?? 0));
}

function parseForexFactoryMonth(html: string, year: number, monthIndex: number): FFEvent[] {
  const rows = html.match(/<tr\b[^>]*class=["'][^"']*calendar__row[^"']*["'][^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  const output: FFEvent[] = [];
  let currentDate = "";
  for (const row of rows) {
    const datetime = row.match(/data-event-datetime=["']([^"']+)["']/i)?.[1]
      ?? row.match(/data-datetime=["']([^"']+)["']/i)?.[1] ?? "";
    const dateCell = readCell(row, "date");
    if (dateCell) currentDate = dateCell;
    const timeCell = readCell(row, "time");
    const date = parseCalendarDateTime(datetime, year, monthIndex, currentDate + " " + timeCell);
    // Never silently turn an unparsed event into midnight UTC (which displays as 1:00 AM in Nigeria).
    if (!date) continue;
    const impactMarkup = row.match(/<td[^>]*class=["'][^"']*calendar__impact[^"']*["'][^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? "";
    const impactTitle = impactMarkup.match(/title=["']([^"']+)["']/i)?.[1] ?? "";
    if (!/ff-impact-red|impact-red|icon--ff-impact-red|high/i.test(impactMarkup + " " + impactTitle)) continue;
    const titleMarkup = row.match(/<span[^>]*class=["'][^"']*calendar__event-title[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? "";
    const title = decodeCalendarText(titleMarkup);
    const country = readCell(row, "currency");
    const eventDate = new Date(date);
    if (!title || !country || eventDate.getFullYear() !== year || eventDate.getMonth() !== monthIndex) continue;
    output.push({ title, country, date: eventDate.toISOString(), impact: "High",
      forecast: readCell(row, "forecast"), previous: readCell(row, "previous"), actual: readCell(row, "actual") });
  }
  return output;
}

/** Syncs Forex Factory's official monthly calendar pages, preserving released and upcoming high-impact events. */
export const syncNewsEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date();
    const months = [0, 1].map((offset) => new Date(now.getFullYear(), now.getMonth() + offset, 1));
    let total = 0;
    const errors: string[] = [];
    for (const month of months) {
      const year = month.getFullYear();
      const monthNumber = String(month.getMonth() + 1).padStart(2, "0");
      const monthKey = "ff_calendar_" + year + "-" + monthNumber;
      const { data: state, error: stateReadError } = await supabaseAdmin.from("sync_state")
        .select("synced_at").eq("key", monthKey).maybeSingle();
      if (stateReadError) { errors.push(year + "-" + monthNumber + ": " + stateReadError.message); continue; }
      if (state && Date.now() - new Date(state.synced_at).getTime() < 10 * 60_000) continue;
      const monthSlug = month.toLocaleString("en-US", { month: "short" }).toLowerCase();
      const calendarUrl = "https://www.forexfactory.com/calendar?month=" + monthSlug + "." + year;
      try {
        const response = await fetch(calendarUrl, { headers: {
          "User-Agent": "Mozilla/5.0 (compatible; FinancialElevationAcademy/1.0)",
          Accept: "text/html,application/xhtml+xml",
        }, cache: "no-store" });
        if (!response.ok) { errors.push(year + "-" + monthNumber + ": Forex Factory calendar returned HTTP " + response.status); continue; }
        const html = await response.text();
        if (!html.includes("calendar__row")) {
          errors.push(year + "-" + monthNumber + ": Forex Factory returned no readable calendar rows (the page may be temporarily restricted)");
          continue;
        }
        const events = parseForexFactoryMonth(html, year, month.getMonth());
        // Forex Factory can repeat the same event row in its HTML (for example, grouped
        // currency/date rows). Postgres rejects one upsert batch when the same conflict
        // key appears more than once, so collapse duplicates before sending the batch.
        const uniqueRows = new Map<string, {
          external_key: string; title: string; currency: string; impact: string;
          event_time: string; forecast: string; previous: string; actual: string;
        }>();
        for (const event of events) {
          const externalKey = event.title + "|" + event.date;
          uniqueRows.set(externalKey, {
            external_key: externalKey, title: event.title, currency: event.country,
            impact: "high", event_time: event.date, forecast: event.forecast,
            previous: event.previous, actual: event.actual ?? "",
          });
        }
        const rows = [...uniqueRows.values()];
        if (rows.length) {
          const { error: upsertError } = await supabaseAdmin.from("news_events").upsert(rows, { onConflict: "external_key" });
          if (upsertError) { errors.push(year + "-" + monthNumber + ": could not save events: " + upsertError.message); continue; }
        }
        const { error: stateError } = await supabaseAdmin.from("sync_state")
          .upsert({ key: monthKey, synced_at: new Date().toISOString() });
        if (stateError) errors.push(year + "-" + monthNumber + ": could not record sync: " + stateError.message);
        else total += rows.length;
      } catch (error) {
        errors.push(year + "-" + monthNumber + ": " + (error instanceof Error ? error.message : "calendar request failed"));
      }
    }
    return { synced: errors.length === 0, count: total, errors };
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
