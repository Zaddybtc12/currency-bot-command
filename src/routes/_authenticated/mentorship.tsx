import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookOpen, Check, GraduationCap, Heart, Infinity as InfinityIcon, Target, Brain, Shield, Users } from "lucide-react";
import { PageHeader } from "@/components/app/AppLayout";
import { AdminPriceEditor } from "@/components/app/AdminPriceEditor";
import { Button } from "@/components/ui/button";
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
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="relative rounded-3xl glass p-6 lg:col-span-2">
          <div className="flex flex-wrap items-end gap-3"><span className="text-5xl font-black">${price}</span><span className="pb-1.5 text-sm text-muted-foreground">one-time · lifetime access</span></div>
          <p className="mt-5 font-semibold">What's included:</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {p.features.map((f, i) => { const I = ICONS[i % ICONS.length]!; return (
              <div key={f} className="flex items-center gap-3 rounded-xl bg-secondary/40 p-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet/15 text-violet"><I className="h-4 w-4" /></span><span className="text-sm">{f}</span></div>
            ); })}
          </div>
          <Button className="mt-6 w-full" size="xl" variant={status === "approved" ? "success" : status === "pending" ? "glass" : "hero"} disabled={status !== null}
            onClick={() => navigate({ to: "/payment", search: { productId: p.id } })}>
            {status === "approved" ? <><Check className="mr-2 h-4 w-4" /> You have lifetime access</> : status === "pending" ? "Waiting for Approval" : "Enroll Now"}
          </Button>
        </div>
        <div className="flex flex-col rounded-3xl glass p-6">
          <p className="mb-4 font-semibold">Why join?</p>
          <ul className="space-y-3 text-sm">
            {["Learn from a complete A-Z forex curriculum", "Get personal guidance from Forex AI anytime", "Access never expires — learn at your pace", "Go from total beginner to funded trader"].map((t) => (<li key={t} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-accent" />{t}</li>))}
          </ul>
          <div className="mt-auto pt-6"><p className="rounded-xl bg-violet/10 p-3 text-center text-xs text-violet">1-on-1 guidance with Forex AI included</p></div>
        </div>
      </div>
    </div>
  );
}
