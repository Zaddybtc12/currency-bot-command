import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookOpen, Check, Clock, GraduationCap, Heart, Infinity as InfinityIcon, Target, Brain, Shield, Users } from "lucide-react";
import { PageHeader } from "@/components/app/AppLayout";
import { AdminPriceEditor } from "@/components/app/AdminPriceEditor";
import { MENTORSHIP } from "@/lib/catalog";
import { useAuth } from "@/hooks/useAuth";
import { useMyOrders, usePrices } from "@/hooks/useStore";
import { orderStatusFor } from "@/components/app/ProductCard";

export const Route = createFileRoute("/_authenticated/mentorship")({
  head: () => ({ meta: [
    { title: "Forex Mastery Mentorship — Forex AI" }, { name: "description", content: "From beginner to funded trader with 1-on-1 guidance." },
    { property: "og:title", content: "Forex Mastery Mentorship — Forex AI" }, { property: "og:description", content: "From beginner to funded trader." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Mentorship,
});
const ICONS = [BookOpen, GraduationCap, Users, InfinityIcon, Target, Shield, Brain, Heart];

function Mentorship() {
  const p = MENTORSHIP;
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data: prices = {} } = usePrices();
  const { data: orders } = useMyOrders();
  const status = orderStatusFor(orders, p.id);
  const price = prices[p.id] ?? p.price;
  return (
    <div>
      <PageHeader badge="Mentorship" icon={GraduationCap} title={p.name} subtitle={p.tagline} tone="violet" />
      {isAdmin && <AdminPriceEditor items={[p]} prices={prices} title="Admin — Edit mentorship price" />}
      {status ? (
        <section className="mx-auto mt-6 flex min-h-64 max-w-2xl flex-col items-center justify-center rounded-3xl glass border border-border p-8 text-center">
          {status === "approved" ? <Check className="h-12 w-12 text-success" /> : <Clock className="h-12 w-12 text-amber" />}
          <h2 className="mt-4 text-2xl font-bold">{status === "approved" ? "Payment approved" : "Payment pending approval"}</h2>
          <p className="mt-2 max-w-lg text-sm text-muted-foreground">
            {status === "approved"
              ? "Your Forex Mastery Mentorship purchase is confirmed and your access is active."
              : "We've received your payment submission. Your mentorship access will activate after an administrator verifies it."}
          </p>
          <span className="mt-5 rounded-full bg-secondary/70 px-4 py-2 text-xs font-semibold">
            {status === "approved" ? "✓ Access active" : "◷ Awaiting verification"}
          </span>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="relative rounded-3xl glass p-6 lg:col-span-2">
            <div className="flex flex-wrap items-end gap-3"><span className="text-5xl font-black">${price}</span><span className="pb-1.5 text-sm text-muted-foreground">one-time · lifetime access</span></div>
            <p className="mt-5 font-semibold">What's included:</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {p.features.map((f, i) => { const I = ICONS[i % ICONS.length]!; return (
                <div key={f} className="flex items-center gap-3 rounded-xl bg-secondary/40 p-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet/15 text-violet"><I className="h-4 w-4" /></span><span className="text-sm">{f}</span></div>
              ); })}
            </div>
            <button className="mt-6 w-full rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground" onClick={() => navigate({ to: "/payment", search: { productId: p.id } })}>Enroll Now</button>
          </div>
          <div className="flex flex-col rounded-3xl glass p-6">
            <p className="mb-4 font-semibold">Why join?</p>
            <ul className="space-y-3 text-sm">
              {["Learn from a complete A-Z forex curriculum", "Get personal guidance from Forex AI anytime", "Access never expires — learn at your pace", "Go from total beginner to funded trader"].map((t) => (<li key={t} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-accent" />{t}</li>))}
            </ul>
            <div className="mt-auto pt-6"><p className="rounded-xl bg-violet/10 p-3 text-center text-xs text-violet">1-on-1 guidance with Forex AI included</p></div>
          </div>
        </div>
      )}
    </div>
  );
}
