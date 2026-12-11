import { useEffect, useState } from "react";
import { Check, Clock, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Accent } from "@/lib/catalog";

const ACCENT: Record<Accent, string> = {
  primary: "from-primary/20 to-primary/5 border-primary/30 text-primary",
  accent: "from-accent/20 to-accent/5 border-accent/30 text-accent",
  violet: "from-violet/20 to-violet/5 border-violet/30 text-violet",
};

type SubscriptionOrder = { activated_at?: string | null; expires_at?: string | null };
type OrderForStatus = { product_id: string; status: string; created_at?: string; activated_at?: string | null; expires_at?: string | null };

function useCountdown(expiresAt?: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!expiresAt) return null;
  const remaining = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(remaining) || remaining <= 0) return null;
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  return { days, hours, minutes, seconds };
}

export function ProductCard({ name, price, tagline, features, accent, popular, status, durationMonths, subscription, onBuy }: {
  name: string; price: number; tagline: string; features: string[]; accent: Accent; popular?: boolean;
  status: "approved" | "pending" | null; durationMonths?: number; subscription?: SubscriptionOrder | null; onBuy: () => void;
}) {
  const countdown = useCountdown(subscription?.expires_at);
  if (status === "pending" || status === "approved") {
    const approved = status === "approved" && (!subscription?.expires_at || !!countdown);
    return (
      <section className="flex min-h-64 flex-col items-center justify-center rounded-3xl glass border border-border p-6 text-center">
        <div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ${approved ? "bg-success/15 text-success" : "bg-amber/15 text-amber"}`}>
          {approved ? <Check className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
        </div>
        <h3 className="text-xl font-bold">{name}</h3>
        <p className="mt-2 text-sm font-semibold">{approved ? "Subscription active" : "Payment pending approval"}</p>
        {approved ? (
          <>
            {subscription?.expires_at ? <><p className="mt-2 text-sm text-muted-foreground">Access expires on {new Date(subscription.expires_at).toLocaleDateString()}.</p><div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3"><p className="text-xs text-muted-foreground">Time remaining</p><p className="mt-1 text-lg font-black tabular-nums">{countdown?.days ?? 0}d {countdown?.hours ?? 0}h {countdown?.minutes ?? 0}m {countdown?.seconds ?? 0}s</p></div></> : <p className="mt-2 text-sm font-semibold text-primary">Lifetime access</p>}
            {subscription?.activated_at && <p className="mt-3 text-xs text-muted-foreground">Activated: {new Date(subscription.activated_at).toLocaleDateString()}</p>}
          </>
        ) : (
          <p className="mt-2 max-w-xs text-sm text-muted-foreground">We've received your payment submission. Your access will be activated after an administrator verifies it.</p>
        )}
        <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-secondary/70 px-4 py-2 text-xs font-semibold">
          {approved ? <><Check className="h-4 w-4 text-success" /> Access active</> : <><Clock className="h-4 w-4 text-amber" /> Awaiting verification</>}
        </div>
      </section>
    );
  }

  return (
    <div className={`relative flex flex-col rounded-3xl glass card-hover p-6 ${popular ? "ring-1 ring-accent/50" : ""}`}>
      {popular && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Most Popular</span>}
      <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border bg-gradient-to-br text-xl font-bold ${ACCENT[accent]}`}>{name.charAt(0)}</div>
      <h3 className="text-xl font-bold">{name}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tagline}</p>
      <div className="mt-4"><span className="text-4xl font-black">${price}</span></div>
      {durationMonths && <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><CalendarClock className="h-4 w-4" /> {durationMonths} {durationMonths === 1 ? "month" : "months"} access</p>}
      <ul className="mt-5 flex-1 space-y-2.5">
        {features.map((f) => (<li key={f} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span>{f}</span></li>))}
      </ul>
      <Button className="mt-6 w-full" size="xl" variant="hero" onClick={onBuy}>Buy Now</Button>
    </div>
  );
}

export function subscriptionFor(orders: OrderForStatus[] | undefined, productId: string) {
  const now = Date.now();
  return (orders ?? [])
    .filter((order) => order.product_id === productId && order.status === "approved" && (!order.expires_at || new Date(order.expires_at).getTime() > now))
    .sort((a, b) => new Date(b.activated_at ?? b.created_at ?? 0).getTime() - new Date(a.activated_at ?? a.created_at ?? 0).getTime())[0] ?? null;
}

export function orderStatusFor(orders: OrderForStatus[] | undefined, productId: string): "approved" | "pending" | null {
  if (subscriptionFor(orders, productId)) return "approved";
  const latest = (orders ?? []).filter((order) => order.product_id === productId)
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())[0];
  return latest?.status === "pending" ? "pending" : null;
}
