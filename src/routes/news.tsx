import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Clock3, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type NewsEvent = Database["public"]["Tables"]["news_events"]["Row"];

export const Route = createFileRoute("/news")({
  head: () => ({
    meta: [
      { title: "AI News Center — Forex AI" },
      { name: "description", content: "High-impact economic calendar events for forex traders." },
      { property: "og:title", content: "AI News Center — Forex AI" },
      { property: "og:description", content: "High-impact economic calendar events." },
    ],
  }),
  component: NewsPage,
});

function NewsPage() {
  const [events, setEvents] = useState<NewsEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("news_events")
      .select("*")
      .order("event_time", { ascending: true })
      .limit(100);
    if (queryError) setError(queryError.message);
    else setEvents((data ?? []) as NewsEvent[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const now = Date.now();
  const upcoming = events.filter((event) => new Date(event.event_time).getTime() >= now);
  const past = events.filter((event) => new Date(event.event_time).getTime() < now).reverse();

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Forex AI · Market calendar</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">AI News Center</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Track high-impact US economic releases that can move currencies, metals and indices.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh calendar</button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Upcoming events</p><p className="mt-2 text-3xl font-bold">{upcoming.length}</p></div>
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">High impact</p><p className="mt-2 text-3xl font-bold">{events.filter((event) => event.impact.toLowerCase() === "high").length}</p></div>
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Past events</p><p className="mt-2 text-3xl font-bold">{past.length}</p></div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      <section className="rounded-2xl glass p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Upcoming economic events</h2></div>
        {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading calendar…</p> :
          upcoming.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No upcoming events are available yet. Sign in and refresh the calendar from Live AI to sync the latest ForexFactory feed.</p> :
          <div className="space-y-3">
            {upcoming.map((event) => (
              <article key={event.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-bold text-primary">{event.currency}</span><span className="rounded-md bg-red-500/10 px-2 py-1 text-xs font-bold text-red-400">{event.impact.toUpperCase()} IMPACT</span></div><h3 className="mt-2 font-semibold">{event.title}</h3></div>
                  <div className="text-left text-sm sm:text-right"><p className="inline-flex items-center gap-1 text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />{new Date(event.event_time).toLocaleString()}</p></div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <div className="rounded-lg bg-background/50 p-3"><p className="text-xs text-muted-foreground">Forecast</p><p className="mt-1 font-semibold">{event.forecast || "—"}</p></div>
                  <div className="rounded-lg bg-background/50 p-3"><p className="text-xs text-muted-foreground">Previous</p><p className="mt-1 font-semibold">{event.previous || "—"}</p></div>
                  <div className="col-span-2 rounded-lg bg-background/50 p-3 sm:col-span-1"><p className="text-xs text-muted-foreground">Actual</p><p className="mt-1 font-semibold">{event.actual || "Pending"}</p></div>
                </div>
              </article>
            ))}
          </div>
        }
      </section>

      {past.length > 0 && (
        <section className="rounded-2xl glass p-5 sm:p-6">
          <h2 className="text-xl font-bold">Recent releases</h2>
          <div className="mt-4 space-y-2">
            {past.slice(0, 10).map((event) => (
              <div key={event.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
                <div><p className="font-medium">{event.title}</p><p className="mt-1 text-xs text-muted-foreground">{event.currency} · {new Date(event.event_time).toLocaleString()}</p></div>
                <div className="text-right"><p className="text-xs text-muted-foreground">Actual / Forecast</p><p className="font-semibold">{event.actual || "—"} / {event.forecast || "—"}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}
      <p className="text-center text-xs text-muted-foreground">Economic calendar data is supplied by the ForexFactory feed. Events and market reactions can change; this calendar is informational, not financial advice.</p>
    </main>
  );
}
