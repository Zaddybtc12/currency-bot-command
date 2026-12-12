import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Brain, RefreshCw, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { generateLivePrediction, syncNewsEvents } from "@/lib/news.functions";
import type { Database } from "@/integrations/supabase/types";

type NewsEvent = Database["public"]["Tables"]["news_events"]["Row"];
type Prediction = Database["public"]["Tables"]["predictions"]["Row"];

export const Route = createFileRoute("/_authenticated/live-predictions")({
  head: () => ({
    meta: [
      { title: "Live AI News Prediction — Forex AI" },
      { name: "description", content: "AI-assisted market scenarios around high-impact economic news." },
    ],
  }),
  component: LivePredictionsPage,
});

function calendarEventKey(event: NewsEvent): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(event.event_time));
  return event.title.trim().toLowerCase() + "|" + event.currency.toUpperCase() + "|" + day;
}

function parseReleaseValue(value: string | null): number | null {
  if (!value?.trim() || /^(pending|—|-|n\/a)$/i.test(value.trim())) return null;
  const normalized = value.replace(/,/g, "").replace(/%/g, "").trim();
  const match = normalized.match(/[-+]?\d*\.?\d+\s*[KMB]?/i);
  if (!match) return null;
  const token = match[0].replace(/\s/g, "");
  const number = Number.parseFloat(token);
  if (!Number.isFinite(number)) return null;
  const suffix = token.slice(-1).toUpperCase();
  return number * (suffix === "K" ? 1_000 : suffix === "M" ? 1_000_000 : suffix === "B" ? 1_000_000_000 : 1);
}

function formatNigeriaDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value)) + " WAT";
}

function releaseOutcome(event: NewsEvent): string {
  const actual = parseReleaseValue(event.actual);
  if (actual === null) return "Awaiting actual release";
  const forecast = parseReleaseValue(event.forecast);
  if (forecast === null) return "Actual released · no forecast to compare";
  if (Math.abs(actual - forecast) < 0.0000001) return "In line with forecast";
  return actual > forecast ? "Above forecast" : "Below forecast";
}

function LivePredictionsPage() {
  const { isAdmin } = useAuth();
  const [events, setEvents] = useState<NewsEvent[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [eventResult, predictionResult] = await Promise.all([
      supabase.from("news_events").select("*").order("event_time", { ascending: true }).limit(100),
      supabase.from("predictions").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    if (eventResult.error) setError(eventResult.error.message);
    else setEvents((eventResult.data ?? []) as NewsEvent[]);
    if (predictionResult.error) setError((current) => current || predictionResult.error.message);
    else setPredictions((predictionResult.data ?? []) as Prediction[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visibleEvents = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const unique = new Map<string, NewsEvent>();
    for (const event of [...events].sort((a, b) => new Date(a.event_time).getTime() - new Date(b.event_time).getTime())) {
      if (event.currency.toUpperCase() !== "USD" || new Date(event.event_time).getTime() < cutoff) continue;
      const key = calendarEventKey(event);
      const existing = unique.get(key);
      const hasActual = !!event.actual?.trim() && !/^(pending|—|-|n\/a)$/i.test(event.actual.trim());
      const existingHasActual = !!existing?.actual?.trim() && !/^(pending|—|-|n\/a)$/i.test(existing.actual.trim());
      if (!existing || (hasActual && !existingHasActual)) unique.set(key, event);
    }
    return [...unique.values()];
  }, [events]);

  const byEvent = useMemo(() => {
    const eventById = new Map(events.map((event) => [event.id, event]));
    const map = new Map<string, Prediction[]>();
    for (const prediction of predictions) {
      const sourceEvent = eventById.get(prediction.news_event_id);
      if (!sourceEvent) continue;
      const key = calendarEventKey(sourceEvent);
      const list = map.get(key) ?? [];
      if (!list.some((item) => item.pair === prediction.pair)) list.push(prediction);
      map.set(key, list);
    }
    return map;
  }, [events, predictions]);

  async function refreshCalendar() {
    setSyncing(true);
    setError("");
    setNotice("");
    try {
      const result = await syncNewsEvents();
      if (result.error) setError(result.error);
      else setNotice(result.synced ? `Calendar updated. ${result.count ?? 0} high-impact events synced.` : "Calendar is already up to date.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh the economic calendar.");
    } finally {
      setSyncing(false);
    }
  }

  async function generate(event: NewsEvent) {
    const mins = (new Date(event.event_time).getTime() - Date.now()) / 60_000;
    if (!isAdmin && (mins > 60 || mins < -30)) {
      setError("Automatic forecasts are available from one hour before an event until 30 minutes after it.");
      return;
    }
    setBusy(event.id);
    setError("");
    setNotice("");
    try {
      const result = await generateLivePrediction({ data: { eventId: event.id, force: isAdmin } });
      setNotice(result.created > 0 ? `Created ${result.created} AI market scenario(s).` : "A forecast already exists for this event.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI prediction could not be generated.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-medium text-primary"><Brain className="h-4 w-4" />Forex AI intelligence</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Live AI News Prediction</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Gold, major forex pairs and DXY scenarios around high-impact US economic releases only. All release times are shown in Nigeria time (WAT).</p>
        </div>
        <button type="button" onClick={() => void refreshCalendar()} disabled={syncing || loading} className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />{syncing ? "Syncing…" : "Sync news calendar"}</button>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p>}

      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">How these forecasts work</p>
        <p className="mt-1">The AI uses the scheduled event, consensus data and available market quotes to create probabilistic scenarios. Forecasts are not trade instructions or guarantees. Verify prices and risk independently.</p>
      </div>

      <section className="space-y-4">
        <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Economic events and forecasts</h2></div>
        {loading ? <div className="rounded-2xl glass p-8 text-center text-sm text-muted-foreground">Loading live predictions…</div> :
          visibleEvents.length === 0 ? <div className="rounded-2xl glass p-8 text-center"><p className="font-semibold">No calendar events loaded</p><p className="mt-1 text-sm text-muted-foreground">No upcoming US high-impact events are available. Use Sync news calendar to check for updates.</p></div> :
          <div className="space-y-4">
            {visibleEvents.map((event) => {
              const eventPredictions = byEvent.get(calendarEventKey(event)) ?? [];
              const mins = (new Date(event.event_time).getTime() - Date.now()) / 60_000;
              const canGenerate = isAdmin || (mins <= 60 && mins >= -30);
              return (
                <article key={event.id} className="rounded-2xl glass p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap gap-2"><span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-bold text-primary">{event.currency}</span><span className="rounded-md bg-red-500/10 px-2 py-1 text-xs font-bold text-red-400">{event.impact.toUpperCase()} IMPACT</span></div>
                      <h3 className="mt-2 text-lg font-bold">{event.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{formatNigeriaDateTime(event.event_time)} · Forecast {event.forecast || "—"} · Previous {event.previous || "—"} · Actual {event.actual || "Pending"}</p>
                      <p className="mt-2 inline-flex rounded-md bg-secondary px-2 py-1 text-xs font-semibold text-foreground">Release outcome: {releaseOutcome(event)}</p>
                    </div>
                    <button type="button" onClick={() => void generate(event)} disabled={!canGenerate || busy === event.id} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40">
                      <Sparkles className="h-4 w-4" />{busy === event.id ? "Generating…" : eventPredictions.length ? (isAdmin ? "Refresh AI forecast" : "Forecast available") : isAdmin ? "Generate AI forecast" : "Generate AI forecast"}
                    </button>
                  </div>

                  {eventPredictions.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{canGenerate ? "No forecast has been generated yet. Generate one when ready." : "Forecast generation opens one hour before the event."}</p>
                  ) : (
                    <div className="mt-5 grid gap-4 lg:grid-cols-2">
                      {eventPredictions.map((prediction) => (
                        <div key={prediction.id} className="rounded-xl border border-border bg-background/40 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <div><p className={`text-lg font-black ${prediction.bias === "Buy" ? "text-emerald-400" : prediction.bias === "Sell" ? "text-red-400" : "text-muted-foreground"}`}>{prediction.bias.toUpperCase()} · {prediction.pair}</p><p className="text-xs text-muted-foreground">AI confidence: {prediction.confidence}%</p></div>
                            <span className="rounded-full border border-border px-2 py-1 text-[10px] uppercase text-muted-foreground">{prediction.source}</span>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                            {[["Current", prediction.current_price == null ? "—" : String(prediction.current_price)], ["Entry zone", prediction.entry_zone], ["Stop loss", prediction.stop_loss], ["TP 1", prediction.tp1], ["TP 2", prediction.tp2], ["TP 3", prediction.tp3]].map(([label, value]) => <div key={label} className="rounded-lg bg-secondary/50 p-2"><p className="text-muted-foreground">{label}</p><p className="mt-1 break-words font-semibold">{value || "—"}</p></div>)}
                          </div>
                          <div className="mt-4 space-y-3 text-sm">
                            <div><p className="font-semibold">Economic outcome forecast (beat / miss / in line)</p><p className="mt-1 text-muted-foreground">{prediction.macro_analysis}</p></div>
                            <div><p className="font-semibold">Expected market reaction</p><p className="mt-1 text-muted-foreground">{prediction.market_sentiment}</p></div>
                            <div><p className="font-semibold">Technical analysis</p><p className="mt-1 text-muted-foreground">{prediction.technical_analysis}</p></div>
                            <div><p className="font-semibold">Risk analysis</p><p className="mt-1 text-muted-foreground">{prediction.risk_analysis}</p></div>
                          </div>
                          <p className="mt-3 text-[11px] text-muted-foreground">Generated {formatNigeriaDateTime(prediction.created_at)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        }
        <p className="text-xs text-muted-foreground">Calendar data: <a className="underline underline-offset-2 hover:text-foreground" href="https://showmytrades.com/tools/economic-calendar" target="_blank" rel="noreferrer">ShowMyTrades Economic Calendar</a>.</p>
      </section>
    </section>
  );
}
