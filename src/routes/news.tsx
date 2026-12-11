import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Clock3, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { syncNewsEvents } from "@/lib/news.functions";
import type { Database } from "@/integrations/supabase/types";

type NewsEvent = Database["public"]["Tables"]["news_events"]["Row"];

export const Route = createFileRoute("/news")({
  head: () => ({
    meta: [
      { title: "High-Impact Economic Calendar — Financial Elevation Academy" },
      { name: "description", content: "Forex Factory high-impact economic calendar, including released and upcoming events for this month and next month." },
      { property: "og:title", content: "High-Impact Economic Calendar — Financial Elevation Academy" },
      { property: "og:description", content: "Monthly high-impact economic events across currencies." },
    ],
  }),
  component: NewsPage,
});

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}
function shiftMonth(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}
function NewsPage() {
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<NewsEvent[]>([]);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async (manual = false) => {
    if (authLoading) return;
    setLoading(true);
    setError("");
    if (user) {
      setSyncing(true);
      try {
        const syncResult = await syncNewsEvents();
        if (syncResult.errors?.length) {
          const message = syncResult.errors.join(" · ");
          console.error("Forex Factory calendar sync issue:", message);
          setError(`Forex Factory update issue: ${message}. Showing saved events where available.`);
        }
      } catch (syncError) {
        console.error("Forex Factory calendar sync failed:", syncError);
        setError(syncError instanceof Error ? syncError.message : "Could not refresh the Forex Factory calendar. Showing saved events where available.");
      } finally {
        setSyncing(false);
      }
    }
    const start = monthStart(month);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const { data, error: queryError } = await supabase
      .from("news_events")
      .select("*")
      .eq("impact", "high")
      .gte("event_time", start.toISOString())
      .lt("event_time", end.toISOString())
      .order("event_time", { ascending: true })
      .limit(300);
    if (queryError) setError(queryError.message);
    else {
      setEvents((data ?? []) as NewsEvent[]);
      setLastUpdated(new Date());
    }
    setLoading(false);
  }, [authLoading, user, month]);

  useEffect(() => {
    if (authLoading) return;
    void load();
    const timer = window.setInterval(() => { void load(); }, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [load, authLoading]);

  const displayEvents = useMemo(() => {
    const groups = new Map<string, NewsEvent[]>();
    for (const event of events) {
      const day = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date(event.event_time));
      const key = event.title.trim().toLowerCase() + "|" + event.currency.trim().toUpperCase() + "|" + day;
      groups.set(key, [...(groups.get(key) ?? []), event]);
    }
    return [...groups.entries()].map(([key, group]) => {
      const stable = group.find((event) => event.external_key === key);
      return stable ?? group.sort((a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime())[0];
    }).sort((a, b) => new Date(a.event_time).getTime() - new Date(b.event_time).getTime());
  }, [events]);
  const now = Date.now();
  const upcoming = useMemo(() => displayEvents.filter((event) => new Date(event.event_time).getTime() >= now), [displayEvents, now]);
  const past = useMemo(() => displayEvents.filter((event) => new Date(event.event_time).getTime() < now).reverse(), [displayEvents, now]);
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Financial Elevation Academy · Forex Factory calendar</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">High-Impact News Calendar</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Forex Factory high-impact releases only. Browse both this month and next month, with past releases and upcoming announcements.</p>
        </div>
        <button type="button" onClick={() => void load(true)} disabled={loading || syncing} className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading || syncing ? "animate-spin" : ""}`} />Refresh calendar</button>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl glass p-4">
        <div>
          <p className="text-xs text-muted-foreground">Showing every high-impact event in</p>
          <h2 className="text-xl font-bold">{monthLabel}</h2>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMonth((value) => shiftMonth(value, -1))} aria-label="Previous month" className="rounded-lg border border-border p-2 hover:bg-secondary"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => setMonth(monthStart(new Date()))} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary">This month</button>
          <button type="button" onClick={() => setMonth((value) => shiftMonth(value, 1))} aria-label="Next month" className="rounded-lg border border-border p-2 hover:bg-secondary"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Upcoming high impact</p><p className="mt-2 text-3xl font-bold">{upcoming.length}</p></div>
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">High-impact events this month</p><p className="mt-2 text-3xl font-bold">{displayEvents.length}</p></div>
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Released / past events</p><p className="mt-2 text-3xl font-bold">{past.length}</p></div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      <section className="rounded-2xl glass p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Monthly high-impact releases</h2></div>
          <span className="text-xs text-muted-foreground">{syncing ? "Syncing live feed…" : lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true }) + " WAT"}` : "Waiting for update"}</span>
        </div>
        {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading monthly economic calendar…</p> :
          displayEvents.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No high-impact events are saved for {monthLabel} yet. Try refreshing again shortly.</p> :
          <div className="space-y-3">
            {displayEvents.map((event) => {
              const released = new Date(event.event_time).getTime() < now;
              return (
                <article key={event.id} className="rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-bold text-primary">{event.currency}</span><span className="rounded-md bg-red-500/10 px-2 py-1 text-xs font-bold text-red-400">HIGH IMPACT</span><span className={`rounded-md px-2 py-1 text-xs font-semibold ${released ? "bg-secondary text-muted-foreground" : "bg-emerald-500/10 text-emerald-400"}`}>{released ? "Released" : "Upcoming"}</span></div><h3 className="mt-2 font-semibold">{event.title}</h3></div>
                    <div className="text-left text-sm sm:text-right"><p className="inline-flex items-center gap-1 text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />{new Date(event.event_time).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) + " WAT"}</p></div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div className="rounded-lg bg-background/50 p-3"><p className="text-xs text-muted-foreground">Forecast</p><p className="mt-1 font-semibold">{event.forecast || "—"}</p></div>
                    <div className="rounded-lg bg-background/50 p-3"><p className="text-xs text-muted-foreground">Previous</p><p className="mt-1 font-semibold">{event.previous || "—"}</p></div>
                    <div className="col-span-2 rounded-lg bg-background/50 p-3 sm:col-span-1"><p className="text-xs text-muted-foreground">Actual</p><p className="mt-1 font-semibold">{event.actual || (released ? "Not reported" : "Pending")}</p></div>
                  </div>
                </article>
              );
            })}
          </div>
        }
      </section>
      <p className="text-center text-xs text-muted-foreground">Source: Forex Factory monthly calendar pages. The page syncs this month and next month when a signed-in user opens or refreshes it, and checks for updates every 5 minutes. Only High Impact events are stored and displayed. All event times are displayed in Nigeria time (WAT, UTC+1). Market data can change; this calendar is informational, not financial advice.</p>
    </main>
  );
}
