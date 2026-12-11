import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Send, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Database } from "@/integrations/supabase/types";

type Signal = Database["public"]["Tables"]["smart_signals"]["Row"];
const PAIRS = ["XAU/USD", "EUR/USD", "GBP/USD", "USD/JPY", "AUD/USD", "NZD/USD", "USD/CHF", "USD/CAD", "US30", "NAS100"];
const blank = { pair: "XAU/USD", direction: "Buy", entry: "", stop_loss: "", tp1: "", tp2: "", confidence: "80", reason: "" };

export const Route = createFileRoute("/_authenticated/signal-broadcast")({
  head: () => ({ meta: [{ title: "Signal Broadcast — Forex AI" }, { name: "description", content: "Publish trading signals to active subscribers." }] }),
  component: SignalBroadcastPage,
});

function SignalBroadcastPage() {
  const { isAdmin, user } = useAuth();
  const [signals, setSignals] = useState<Signal[]>([]);
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: queryError } = await supabase.from("smart_signals").select("*").order("created_at", { ascending: false }).limit(50);
    if (queryError) setError(queryError.message);
    else setSignals((data ?? []) as Signal[]);
    setLoading(false);
  }, []);

  useEffect(() => { if (isAdmin) void load(); else setLoading(false); }, [isAdmin, load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setSending(true);
    setError("");
    setNotice("");
    const { error: insertError } = await supabase.from("smart_signals").insert({
      pair: form.pair,
      direction: form.direction,
      entry: form.entry.trim(),
      stop_loss: form.stop_loss.trim(),
      tp1: form.tp1.trim(),
      tp2: form.tp2.trim(),
      confidence: Math.min(100, Math.max(0, Number(form.confidence))),
      reason: form.reason.trim(),
      created_by: user.id,
    });
    if (insertError) setError(insertError.message);
    else {
      setNotice("Signal broadcast created. Notifications are sent to approved signal subscribers.");
      setForm(blank);
      await load();
    }
    setSending(false);
  }

  if (!isAdmin) return <div className="rounded-2xl glass p-8 text-center"><ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground" /><h1 className="mt-3 text-2xl font-bold">Administrator access required</h1><p className="mt-2 text-sm text-muted-foreground">Only authorized administrators can broadcast signals.</p></div>;

  return (
    <section className="space-y-6">
      <header><p className="text-sm font-medium text-primary">Admin tools</p><h1 className="mt-1 text-3xl font-bold">Signal Broadcast</h1><p className="mt-2 text-sm text-muted-foreground">Publish a trade setup for users with an approved signal subscription.</p></header>
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p>}
      <form onSubmit={submit} className="rounded-2xl glass p-5 sm:p-6">
        <h2 className="text-xl font-bold">New trading signal</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm"><span>Instrument</span><select value={form.pair} onChange={(e) => setForm({ ...form, pair: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3">{PAIRS.map((pair) => <option key={pair}>{pair}</option>)}</select></label>
          <label className="space-y-2 text-sm"><span>Direction</span><select value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3"><option>Buy</option><option>Sell</option></select></label>
          {([["entry", "Entry"], ["stop_loss", "Stop loss"], ["tp1", "Take profit 1"], ["tp2", "Take profit 2"]] as const).map(([key, label]) => <label key={key} className="space-y-2 text-sm"><span>{label}</span><input required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>)}
          <label className="space-y-2 text-sm"><span>Confidence (0–100)</span><input required type="number" min="0" max="100" value={form.confidence} onChange={(e) => setForm({ ...form, confidence: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
          <label className="space-y-2 text-sm sm:col-span-2"><span>Trade rationale</span><textarea required rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" placeholder="Explain the setup and the conditions that invalidate it." /></label>
        </div>
        <button type="submit" disabled={sending} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50"><Send className="h-4 w-4" />{sending ? "Broadcasting…" : "Publish signal to subscribers"}</button>
        <p className="mt-3 text-xs text-muted-foreground">Publishing creates an alert for customers with an approved signal plan. Signals are informational and do not guarantee results.</p>
      </form>
      <section className="rounded-2xl glass p-5 sm:p-6"><h2 className="text-xl font-bold">Recent broadcasts</h2>{loading ? <p className="mt-4 text-sm text-muted-foreground">Loading signals…</p> : signals.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No broadcasts yet.</p> : <div className="mt-4 space-y-3">{signals.map((signal) => <article key={signal.id} className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2">{signal.direction === "Buy" ? <TrendingUp className="h-5 w-5 text-emerald-400" /> : <TrendingDown className="h-5 w-5 text-red-400" />}<p className="font-bold">{signal.direction} {signal.pair}</p></div><span className="text-xs text-muted-foreground">{signal.confidence}% confidence</span></div><div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">{[["Entry", signal.entry], ["SL", signal.stop_loss], ["TP1", signal.tp1], ["TP2", signal.tp2]].map(([label, value]) => <div key={label} className="rounded-lg bg-background/50 p-2"><p className="text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div><p className="mt-3 text-sm text-muted-foreground">{signal.reason}</p><p className="mt-2 text-xs text-muted-foreground">{signal.recipients} notification recipients · {new Date(signal.created_at).toLocaleString()}</p></article>)}</div>}</section>
    </section>
  );
}
