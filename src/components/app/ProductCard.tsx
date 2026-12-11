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

export function ProductCard({ name, price, tagline, features, accent, popular, status, durationMonths, subscription, onBuy }: {
  name: string; price: number; tagline: string; features: string[]; accent: Accent; popular?: boolean;
  status: "approved" | "pending" | null; durationMonths?: number; subscription?: SubscriptionOrder | null; onBuy: () => void;
}) {
  if (status === "pending" || status === "approved") {
    const approved = status === "approved" && (!subscription?.expires_at || new Date(subscription.expires_at).getTime() > Date.now());
    return (
      <section className="flex min-h-64 flex-col items-center justify-center rounded-3xl glass border border-border p-6 text-center">
        <div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ${approved ? "bg-success/15 text-success" : "bg-amber/15 text-amber"}`}>
          {approved ? <Check className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
        </div>
        <h3 className="text-xl font-bold">{name}</h3>
        <p className="mt-2 text-sm font-semibold">{approved ? "Subscription active" : "Payment pending approval"}</p>
        {approved ? (
          <>
            {subscription?.expires_at ? <p className="mt-2 text-sm text-muted-foreground">Access valid until {new Date(subscription.expires_at).toLocaleDateString()}.</p> : <p className="mt-2 text-sm font-semibold text-primary">{durationMonths ? `${durationMonths} ${durationMonths === 1 ? "month" : "months"} of access` : "Lifetime access"}</p>}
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

const PLAN_MONTHS: Record<string, number> = {
  "starter-bot": 1, "pro-bot": 4, "elite-bot": 12,
  "starter-signals": 1, "pro-signals": 4, "elite-vip-signals": 12,
};

function orderExpiry(order: OrderForStatus, productId: string) {
  if (order.expires_at) {
    const explicit = new Date(order.expires_at);
    return Number.isNaN(explicit.getTime()) ? null : explicit;
  }
  const months = PLAN_MONTHS[productId];
  const startValue = order.activated_at ?? order.created_at;
  if (!months || !startValue) return null;
  const expiry = new Date(startValue);
  if (Number.isNaN(expiry.getTime())) return null;
  const day = expiry.getUTCDate();
  expiry.setUTCDate(1);
  expiry.setUTCMonth(expiry.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth() + 1, 0)).getUTCDate();
  expiry.setUTCDate(Math.min(day, lastDay));
  return expiry;
}

export function subscriptionFor(orders: OrderForStatus[] | undefined, productId: string) {
  const now = Date.now();
  return (orders ?? [])
    .filter((order) => {
      if (order.product_id !== productId || order.status !== "approved") return false;
      const expiry = orderExpiry(order, productId);
      return !!expiry && expiry.getTime() > now;
    })
    .sort((a, b) => new Date(b.activated_at ?? b.created_at ?? 0).getTime() - new Date(a.activated_at ?? a.created_at ?? 0).getTime())[0] ?? null;
}

export function orderStatusFor(orders: OrderForStatus[] | undefined, productId: string): "approved" | "pending" | null {
  if (subscriptionFor(orders, productId)) return "approved";
  const latest = (orders ?? []).filter((order) => order.product_id === productId)
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())[0];
  return latest?.status === "pending" ? "pending" : null;
}
