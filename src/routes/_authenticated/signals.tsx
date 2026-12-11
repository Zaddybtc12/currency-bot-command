import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LineChart, LockKeyhole, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/app/AppLayout";
import { ProductCard, orderStatusFor, subscriptionFor } from "@/components/app/ProductCard";
import { AdminPriceEditor } from "@/components/app/AdminPriceEditor";
import { SIGNALS } from "@/lib/catalog";
import { useAuth } from "@/hooks/useAuth";
import { useMyOrders, usePrices } from "@/hooks/useStore";
import { supabase } from "@/integrations/supabase/client";
import { LiveSignalScanner } from "@/components/app/LiveSignalScanner";

export const Route = createFileRoute("/_authenticated/signals")({
  head: () => ({ meta: [
    { title: "VIP Forex Signals — Forex AI" }, { name: "description", content: "High-probability forex signals with entry, stop loss and take profit levels." },
    { property: "og:title", content: "VIP Forex Signals — Forex AI" }, { property: "og:description", content: "High-probability VIP signals daily." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SignalsPage,
});

function SignalsPage() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data: prices = {} } = usePrices();
  const { data: orders } = useMyOrders();
  const subscribed = isAdmin || SIGNALS.some((s) => orderStatusFor(orders, s.id) === "approved");
  const { data: signals = [] } = useQuery({
    queryKey: ["smart_signals"], enabled: subscribed,
    queryFn: async () => (await supabase.from("smart_signals").select("*").order("created_at", { ascending: false }).limit(30)).data ?? [],
  });
  return (
    <div>
      <PageHeader badge="Forex Signals" icon={LineChart} title="VIP Forex Signals" subtitle="High-probability signals with precise entries, stop losses and take profits." tone="accent" />
      {subscribed ? <LiveSignalScanner /> : (
        <section className="mt-8 rounded-2xl border border-primary/25 bg-card p-6 text-center">
          <LockKeyhole className="mx-auto h-10 w-10 text-primary" />
          <h2 className="mt-3 text-xl font-bold">VIP Live Signals — Paid Access</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">Live entries, stop losses, and both take-profit targets are available only to customers with an approved signal payment. Submit payment and wait for administrator verification to unlock access.</p>
          <button type="button" onClick={() => navigate({ to: "/payment", search: { productId: SIGNALS[0]!.id } })} className="mt-5 rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground">Purchase signal access</button>
        </section>
      )}
      {isAdmin && <AdminPriceEditor items={SIGNALS} prices={prices} title="Admin — Edit signal prices" />}
      <div className="grid gap-5 md:grid-cols-3">
        {SIGNALS.map((s) => (
          <ProductCard key={s.id} {...s} price={prices[s.id] ?? s.price} status={orderStatusFor(orders, s.id)} durationMonths={s.durationMonths} subscription={subscriptionFor(orders, s.id)}
            onBuy={() => navigate({ to: "/payment", search: { productId: s.id } })} />
        ))}
      </div>
      {subscribed && (
        <div className="mt-10">
          <h2 className="mb-4 text-xl font-bold">Latest Signals</h2>
          {signals.length === 0 ? <p className="rounded-2xl glass p-6 text-center text-sm text-muted-foreground">No signals yet. You'll be notified when a new signal is sent.</p> : (
            <div className="grid gap-4 md:grid-cols-2">
              {signals.map((s) => {
                const buy = s.direction === "Buy";
                return (
                  <div key={s.id} className={`rounded-2xl border p-5 ${buy ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">{buy ? <TrendingUp className="h-6 w-6 text-success" /> : <TrendingDown className="h-6 w-6 text-destructive" />}
                        <div><p className={`text-xl font-black ${buy ? "text-success" : "text-destructive"}`}>{s.direction.toUpperCase()}</p><p className="text-sm font-semibold">{s.pair}</p></div></div>
                      <div className="text-right"><p className="text-xs text-muted-foreground">Confidence</p><p className="font-bold">{s.confidence}%</p></div>
                    </div>
                    <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
                      {[["Entry", s.entry], ["Stop Loss", s.stop_loss], ["TP 1", s.tp1], ["TP 2", s.tp2]].map(([k, v]) => (<div key={k} className="rounded-lg bg-secondary/60 p-2"><p className="text-muted-foreground">{k}</p><p className="font-semibold">{v}</p></div>))}
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground">{s.reason}</p>
                    <p className="mt-2 text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString()}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
