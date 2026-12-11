import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PlusCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PREDICTION_PAIRS } from "@/lib/news.functions";
import type { Database } from "@/integrations/supabase/types";

type NewsEvent = Database["public"]["Tables"]["news_events"]["Row"];
type Prediction = Database["public"]["Tables"]["predictions"]["Row"];

const blank = {
  eventId: "", pair: "XAU/USD", bias: "Buy", confidence: "75", currentPrice: "",
  entryZone: "", stopLoss: "", tp1: "", tp2: "", tp3: "",
  macro: "", sentiment: "", technical: "", risk: "",
};

export const Route = createFileRoute("/_authenticated/manual-prediction")({
  head: () => ({ meta: [{ title: "Manual Prediction — Forex AI" }, { name: "description", content: "Publish administrator-authored market predictions." }] }),
  component: ManualPredictionPage,
});

function ManualPredictionPage() {
  const { isAdmin, user } = useAuth();
  const [events, setEvents] = useState<NewsEvent[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [eventResult, predictionResult] = await Promise.all([
      supabase.from("news_events").select("*").order("event_time", { ascending: false }).limit(100),
      supabase.from("predictions").select("*").eq("source", "manual").order("created_at", { ascending: false }).limit(30),
    ]);
    if (eventResult.error) setError(eventResult.error.message);
    else {
      const rows = (eventResult.data ?? []) as NewsEvent[];
      setEvents(rows);
      setForm((current) => ({ ...current, eventId: current.eventId || rows[0]?.id || "" }));
    }
    if (predictionResult.error) setError((current) => current || predictionResult.error.message);
    else setPredictions((predictionResult.data ?? []) as Prediction[]);
    setLoading(false);
  }, []);

  useEffect(() => { if (isAdmin) void load(); else setLoading(false); }, [isAdmin, load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !form.eventId) return;
    setSaving(true);
    setError("");
    setNotice("");
    const { error: insertError } = await supabase.from("predictions").upsert({
      news_event_id: form.eventId,
      pair: form.pair,
      bias: form.bias,
      confidence: Math.min(100, Math.max(0, Number(form.confidence))),
      current_price: form.currentPrice.trim() ? Number(form.currentPrice) : null,
      entry_zone: form.entryZone.trim(),
      stop_loss: form.stopLoss.trim(),
      tp1: form.tp1.trim(),
      tp2: form.tp2.trim(),
      tp3: form.tp3.trim(),
      macro_analysis: form.macro.trim(),
      market_sentiment: form.sentiment.trim(),
      technical_analysis: form.technical.trim(),
      risk_analysis: form.risk.trim(),
      source: "manual",
      created_by: user.id,
    }, { onConflict: "news_event_id,pair" });
    if (insertError) setError(insertError.message);
    else {
      setNotice("Manual prediction published.");
      setForm((current) => ({ ...blank, eventId: current.eventId }));
      await load();
    }
    setSaving(false);
  }

  if (!isAdmin) return <div className="rounded-2xl glass p-8 text-center"><ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground" /><h1 className="mt-3 text-2xl font-bold">Administrator access required</h1><p className="mt-2 text-sm text-muted-foreground">Only authorized administrators can publish manual predictions.</p></div>;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm font-medium text-primary">Admin tools</p><h1 className="mt-1 text-3xl font-bold">Manual Prediction</h1><p className="mt-2 text-sm text-muted-foreground">Publish a market scenario linked to an economic calendar event.</p></div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"><RefreshCw className="h-4 w-4" />Refresh</button>
      </header>
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p>}
      <form onSubmit={submit} className="rounded-2xl glass p-5 sm:p-6">
        <h2 className="text-xl font-bold">Create prediction</h2>
        {loading ? <p className="mt-4 text-sm text-muted-foreground">Loading events…</p> : events.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No news events exist yet. Sync the calendar from Live AI first.</p> : (
          <>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm"><span>Economic event</span><select required value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3">{events.map((event) => <option key={event.id} value={event.id}>{event.title} — {new Date(event.event_time).toLocaleString()}</option>)}</select></label>
              <label className="space-y-2 text-sm"><span>Pair / instrument</span><select value={form.pair} onChange={(e) => setForm({ ...form, pair: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3">{PREDICTION_PAIRS.map((pair) => <option key={pair}>{pair}</option>)}</select></label>
              <label className="space-y-2 text-sm"><span>Bias</span><select value={form.bias} onChange={(e) => setForm({ ...form, bias: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3"><option>Buy</option><option>Sell</option><option>Neutral</option></select></label>
              <label className="space-y-2 text-sm"><span>Confidence (0–100)</span><input required type="number" min="0" max="100" value={form.confidence} onChange={(e) => setForm({ ...form, confidence: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              <label className="space-y-2 text-sm"><span>Current price (optional)</span><input type="number" step="any" value={form.currentPrice} onChange={(e) => setForm({ ...form, currentPrice: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              <label className="space-y-2 text-sm"><span>Entry zone</span><input required value={form.entryZone} onChange={(e) => setForm({ ...form, entryZone: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              <label className="space-y-2 text-sm"><span>Stop loss</span><input required value={form.stopLoss} onChange={(e) => setForm({ ...form, stopLoss: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              {(["tp1", "tp2", "tp3"] as const).map((key, index) => <label key={key} className="space-y-2 text-sm"><span>Take profit {index + 1}</span><input required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>)}
              <label className="space-y-2 text-sm sm:col-span-2"><span>Macro analysis</span><textarea value={form.macro} onChange={(e) => setForm({ ...form, macro: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              <label className="space-y-2 text-sm sm:col-span-2"><span>Market sentiment</span><textarea value={form.sentiment} onChange={(e) => setForm({ ...form, sentiment: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              <label className="space-y-2 text-sm sm:col-span-2"><span>Technical analysis</span><textarea value={form.technical} onChange={(e) => setForm({ ...form, technical: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              <label className="space-y-2 text-sm sm:col-span-2"><span>Risk analysis</span><textarea value={form.risk} onChange={(e) => setForm({ ...form, risk: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
            </div>
            <button type="submit" disabled={saving || !form.eventId} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50"><PlusCircle className="h-4 w-4" />{saving ? "Publishing…" : "Publish prediction"}</button>
          </>
        )}
      </form>
      <section className="rounded-2xl glass p-5 sm:p-6"><h2 className="text-xl font-bold">Recently published manual predictions</h2>{predictions.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No manual predictions published yet.</p> : <div className="mt-4 space-y-2">{predictions.map((prediction) => <div key={prediction.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"><div><p className="font-semibold">{prediction.bias} · {prediction.pair}</p><p className="mt-1 text-xs text-muted-foreground">Confidence {prediction.confidence}% · Entry {prediction.entry_zone} · SL {prediction.stop_loss}</p></div><span className="text-xs text-muted-foreground">{new Date(prediction.created_at).toLocaleString()}</span></div>)}</div>}</section>
    </section>
  );
}
