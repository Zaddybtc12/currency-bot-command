import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bot } from "lucide-react";
import { PageHeader } from "@/components/app/AppLayout";
import { ProductCard, orderStatusFor, subscriptionFor } from "@/components/app/ProductCard";
import { AdminPriceEditor } from "@/components/app/AdminPriceEditor";
import { BotEngine } from "@/components/app/BotEngine";
import { LiveMarketChart } from "@/components/app/LiveMarketChart";
import { BOTS } from "@/lib/catalog";
import { useAuth } from "@/hooks/useAuth";
import { useMyOrders, usePrices } from "@/hooks/useStore";

export const Route = createFileRoute("/_authenticated/bots")({
  head: () => ({ meta: [
    { title: "AI Trading Bots — Forex AI" }, { name: "description", content: "Automated trading bots powered by AI. Choose your plan and start earning passively." },
    { property: "og:title", content: "AI Trading Bots — Forex AI" }, { property: "og:description", content: "Automated trading bots powered by AI." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: BotsPage,
});

function BotsPage() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data: prices = {} } = usePrices();
  const { data: orders } = useMyOrders();
  const hasPlan = BOTS.some((b) => orderStatusFor(orders, b.id) === "approved");
  return (
    <div>
      <PageHeader badge="Trading Bots" icon={Bot} title="AI Trading Bots" subtitle="Automated trading bots powered by AI. Choose your plan and start earning passively." />
      <div className="mb-8"><LiveMarketChart /></div>
      {isAdmin && <AdminPriceEditor items={BOTS} prices={prices} />}
      <div className="grid gap-5 md:grid-cols-3">
        {BOTS.map((b) => (
          <ProductCard key={b.id} {...b} price={prices[b.id] ?? b.price} status={orderStatusFor(orders, b.id)} durationMonths={b.durationMonths} subscription={subscriptionFor(orders, b.id)}
            onBuy={() => navigate({ to: "/payment", search: { productId: b.id } })} />
        ))}
      </div>
      {hasPlan && <BotEngine />}
    </div>
  );
}
