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
  const cells = row.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) ?? [];
  for (const markup of cells) {
    const attrs = markup.match(/^<td\b([^>]*)>/i)?.[1] ?? "";
    const className = attrs.match(/class=["']([^"']+)["']/i)?.[1] ?? "";
    if (className.split(/\s+/).includes("calendar__" + cell)) {
      return decodeCalendarText(markup.replace(/^<td\b[^>]*>/i, "").replace(/<\/td>$/i, ""));
    }
  }
  return "";
}

function localCalendarTimeToIsoInZone(year: number, monthIndex: number, day: number, hour: number, minute: number, timeZone: string): string {
  const target = Date.UTC(year, monthIndex, day, hour, minute);
  let guess = target;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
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

function getForexFactoryTimeZone(html: string): string {
  const text = decodeCalendarText(html);
  const match = text.match(/Calendar Time Zone:\s*([A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?)/i);
  return match?.[1] || "America/New_York";
}

function parseCalendarDateTime(value: string, year: number, monthIndex: number, fallbackTime: string, calendarTimeZone: string): string | null {
  const raw = value.trim();
  const rawIso = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const rawHasClock = !!rawIso && (Number(rawIso[4]) !== 0 || Number(rawIso[5]) !== 0 || Number(rawIso[6] ?? 0) !== 0);
  const visibleClock = fallbackTime.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);

  // The visible Forex Factory time cell is the source-of-truth clock.
  // Hidden machine timestamps can reflect the fetcher's timezone or a UTC
  // placeholder, so never let them override a readable time shown to traders.
  if (visibleClock) {
    const dateLabel = fallbackTime.replace(visibleClock[0], "").trim();
    const parsedDate = new Date(dateLabel + " " + year + " 00:00:00 UTC");
    if (!Number.isFinite(parsedDate.getTime())) return null;
    let hour = Number(visibleClock[1]) % 12;
    if (visibleClock[3].toLowerCase() === "pm") hour += 12;
    return localCalendarTimeToIsoInZone(parsedDate.getUTCFullYear(), parsedDate.getUTCMonth(), parsedDate.getUTCDate(),
      hour, Number(visibleClock[2] ?? 0), calendarTimeZone);
  }

  // Only fall back to machine timestamp fields when Forex Factory provides
  // no readable visible clock at all. Interpret the fields in the page timezone.
  if (rawIso && rawHasClock) {
    return localCalendarTimeToIsoInZone(Number(rawIso[1]), Number(rawIso[2]) - 1, Number(rawIso[3]),
      Number(rawIso[4]), Number(rawIso[5]), calendarTimeZone);
  }

  // Never turn an unparsed date-only midnight placeholder into 1:00 AM Nigeria.
  return null;
}
function nigeriaCalendarDay(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(iso));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function stableEventKey(event: Pick<FFEvent, "title" | "country" | "date">): string {
  return event.title.trim().toLowerCase() + "|" + event.country.trim().toUpperCase() + "|" + nigeriaCalendarDay(event.date);
}

function parseForexFactoryMonth(html: string, year: number, monthIndex: number): FFEvent[] {
  const rows = html.match(/<tr\b[^>]*class=["'][^"']*calendar__row[^"']*["'][^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  const output: FFEvent[] = [];
  let currentDate = "";
  const calendarTimeZone = getForexFactoryTimeZone(html);
  for (const row of rows) {
    const datetime = row.match(/data-event-datetime=["']([^"']+)["']/i)?.[1]
      ?? row.match(/data-datetime=["']([^"']+)["']/i)?.[1] ?? "";
    const dateCell = readCell(row, "date");
    if (dateCell) currentDate = dateCell;
    const timeCell = readCell(row, "time");
    const date = parseCalendarDateTime(datetime, year, monthIndex, currentDate + " " + timeCell, calendarTimeZone);
    // Never silently turn an unparsed event into midnight UTC (which displays as 1:00 AM in Nigeria).
    if (!date) continue;
    const impactMarkup = row.match(/<td[^>]*class=["'][^"']*calendar__impact[^"']*["'][^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? "";
    const impactTitle = impactMarkup.match(/title=["']([^"']+)["']/i)?.[1] ?? "";
    if (!/ff-impact-red|impact-red|icon--ff-impact-red|high/i.test(impactMarkup + " " + impactTitle)) continue;
    const titleMarkup = row.match(/<span[^>]*class=["'][^"']*calendar__event-title[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? "";
    const title = decodeCalendarText(titleMarkup);
    const country = readCell(row, "currency");
    if (country.trim().toUpperCase() !== "USD") continue;
    const eventDate = new Date(date);
    if (!title || !country || eventDate.getFullYear() !== year || eventDate.getMonth() !== monthIndex) continue;
    output.push({ title, country, date: eventDate.toISOString(), impact: "High",
      forecast: readCell(row, "forecast"), previous: readCell(row, "previous"), actual: readCell(row, "actual") });
  }
  return output;
}

/** Syncs FMP's economic calendar. FMP timestamps are UTC; the UI converts them to Nigeria time. */
export const syncNewsEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const apiKey = process.env["FMP_API_KEY"]?.trim();
    if (!apiKey) {
      throw new Error("Economic calendar is not configured: add the FMP_API_KEY server secret.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date();
    const months = [0, 1].map((offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)));
    let total = 0;
    const errors: string[] = [];

    for (const month of months) {
      const year = month.getUTCFullYear();
      const monthNumber = String(month.getUTCMonth() + 1).padStart(2, "0");
      const monthKey = "fmp_calendar_v1_" + year + "-" + monthNumber;
      const { data: state, error: stateReadError } = await supabaseAdmin.from("sync_state")
        .select("synced_at").eq("key", monthKey).maybeSingle();
      if (stateReadError) { errors.push(year + "-" + monthNumber + ": " + stateReadError.message); continue; }
      if (state && Date.now() - new Date(state.synced_at).getTime() < 10 * 60_000) continue;

      const from = year + "-" + monthNumber + "-01";
      const lastDay = new Date(Date.UTC(year, month.getUTCMonth() + 1, 0)).getUTCDate();
      const to = year + "-" + monthNumber + "-" + String(lastDay).padStart(2, "0");
      const url = new URL("https://financialmodelingprep.com/stable/economic-calendar");
      url.searchParams.set("country", "US");
      url.searchParams.set("from", from);
      url.searchParams.set("to", to);
      url.searchParams.set("apikey", apiKey);

      try {
        const response = await fetch(url, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok) {
          const detail = response.status === 401 || response.status === 403
            ? "FMP rejected the API key or this plan does not include Economic Calendar access (HTTP " + response.status + ")"
            : "FMP returned HTTP " + response.status;
          errors.push(year + "-" + monthNumber + ": " + detail);
          continue;
        }
        const payload: unknown = await response.json();
        if (!Array.isArray(payload)) {
          errors.push(year + "-" + monthNumber + ": FMP returned an unexpected response.");
          continue;
        }

        const uniqueRows = new Map<string, {
          external_key: string; title: string; currency: string; impact: string;
          event_time: string; forecast: string; previous: string; actual: string;
        }>();

        for (const item of payload) {
          if (!item || typeof item !== "object") continue;
          const event = item as {
            date?: unknown; event?: unknown; currency?: unknown; impact?: unknown;
            estimate?: unknown; previous?: unknown; actual?: unknown;
          };
          const title = typeof event.event === "string" ? event.event.trim() : "";
          const currency = typeof event.currency === "string" ? event.currency.trim().toUpperCase() : "";
          const impact = typeof event.impact === "string" ? event.impact.trim().toLowerCase() : "";
          const rawDate = typeof event.date === "string" ? event.date.trim() : "";

          // FMP documents these event timestamps as UTC. Its sample format is
          // "YYYY-MM-DD HH:mm:ss", so explicitly append Z instead of allowing
          // the server's local timezone to interpret the value.
          const normalizedDate = rawDate.includes("T") ? rawDate : rawDate.replace(" ", "T");
          const eventTime = new Date(/(?:Z|[+-]\\d{2}:?\\d{2})$/i.test(normalizedDate)
            ? normalizedDate
            : normalizedDate + "Z");
          if (!title || currency !== "USD" || impact !== "high" || !rawDate ||
              !Number.isFinite(eventTime.getTime()) ||
              eventTime.getUTCFullYear() !== year || eventTime.getUTCMonth() !== month.getUTCMonth()) continue;

          const eventRecord: FFEvent = {
            title,
            country: currency,
            date: eventTime.toISOString(),
            impact: "High",
            forecast: event.estimate == null ? "" : String(event.estimate),
            previous: event.previous == null ? "" : String(event.previous),
            actual: event.actual == null ? "" : String(event.actual),
          };
          const externalKey = stableEventKey(eventRecord);
          uniqueRows.set(externalKey, {
            external_key: externalKey,
            title,
            currency,
            impact: "high",
            event_time: eventRecord.date,
            forecast: eventRecord.forecast,
            previous: eventRecord.previous,
            actual: eventRecord.actual ?? "",
          });
        }

        const rows = [...uniqueRows.values()];
        if (rows.length) {
          const { error: upsertError } = await supabaseAdmin.from("news_events")
            .upsert(rows, { onConflict: "external_key" });
          if (upsertError) {
            errors.push(year + "-" + monthNumber + ": could not save events: " + upsertError.message);
            continue;
          }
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
    const prompt = `You are preparing a two-part forecast for a high-impact economic release.
EVENT DATA
Event: ${ev.title} (${ev.currency})
Scheduled: ${ev.event_time}
Consensus forecast: ${ev.forecast || "not provided"}
Previous release: ${ev.previous || "not provided"}
Actual release (if already published): ${ev.actual || "not released yet"}
LIVE QUOTES
${Object.entries(quotes).map(([k, v]) => `${k}: ${v}`).join("\\n")}

For EACH available instrument (${PREDICTION_PAIRS.filter((p) => quotes[p] != null).join(", ")}), produce a disciplined pre-release market scenario using only the supplied event data and live quotes.
1) MACRO OUTCOME FORECAST (put this clearly in macro_analysis): state whether the upcoming figure is more likely to be ABOVE, BELOW, or IN LINE with consensus, or NOT ENOUGH DATA when the event is a statement/rate decision without a meaningful numeric consensus. Explain the evidence and uncertainty. Never invent a forecast, actual figure, or economic fact. If actual is already published, compare actual with consensus and previous and label the surprise as positive, negative, or in line for the currency, explaining that market interpretation can differ.
2) MARKET REACTION FORECAST (put this clearly in market_sentiment): explain the likely initial currency reaction to a positive/negative/in-line surprise, then the likely implications for each instrument, including conditional BUY/SELL/WAIT scenarios. Distinguish the event currency from the instrument base/quote currency; for USD events explain possible USD strength/weakness effects on XAU/USD, EUR/USD, GBP/USD, USD/JPY and DXY. For non-USD events, do not pretend the event directly determines unrelated instruments; mark weaker links and use WAIT where appropriate.
3) Give a pre-news bias (Buy/Sell/Neutral), confidence 0-100, entry zone, stop loss and three take-profit price levels near the live quote. Levels must be directionally consistent with the bias, realistic for the instrument's price scale, and never fabricated as guaranteed fills. If evidence is mixed, use Neutral and lower confidence.
4) In technical_analysis, describe only what can be responsibly inferred from the available quote; do not claim unavailable indicators, chart patterns, support/resistance or live order flow.
5) In risk_analysis, explain volatility, whipsaw, spread/slippage and the need to wait for the release and confirmation when appropriate.

Be conservative and transparent. A high confidence score must be earned by clear evidence; do not inflate confidence. These are scenarios, not guaranteed outcomes or financial advice.`;
    let text = "";
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: "You are a cautious professional FX macro and event-risk analyst. Never invent data. Return only data matching the schema, and put the explicit above/below/in-line economic outcome call in macro_analysis and the conditional instrument reaction in market_sentiment.",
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
