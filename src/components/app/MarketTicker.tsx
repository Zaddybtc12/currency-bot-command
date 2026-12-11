import { useEffect, useState } from "react";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import { getQuotes } from "@/lib/engine.functions";

const MARKETS = [
  { symbol: "EUR/USD", mark: "🇪🇺 🇺🇸", digits: 5 },
  { symbol: "GBP/USD", mark: "🇬🇧 🇺🇸", digits: 5 },
  { symbol: "USD/JPY", mark: "🇺🇸 🇯🇵", digits: 3 },
  { symbol: "AUD/USD", mark: "🇦🇺 🇺🇸", digits: 5 },
  { symbol: "USD/CAD", mark: "🇺🇸 🇨🇦", digits: 5 },
  { symbol: "USD/CHF", mark: "🇺🇸 🇨🇭", digits: 5 },
  { symbol: "NZD/USD", mark: "🇳🇿 🇺🇸", digits: 5 },
  { symbol: "EUR/GBP", mark: "🇪🇺 🇬🇧", digits: 5 },
  { symbol: "XAU/USD", mark: "🥇", digits: 2 },
  { symbol: "XAG/USD", mark: "🥈", digits: 3 },
  { symbol: "BTC/USD", mark: "₿", digits: 2 },
  { symbol: "US30", mark: "📈", digits: 1 },
] as const;

type Quote = { price: number; changePct: number; marketTime: number } | null;

export function MarketTicker() {
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let busy = false;
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await getQuotes({ data: { symbols: MARKETS.map((m) => m.symbol) } });
        if (active) {
          setQuotes(result as Record<string, Quote>);
          setUpdatedAt(Date.now());
          setLoading(false);
        }
      } catch {
        if (active) setLoading(false);
      } finally {
        busy = false;
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  return (
    <section aria-label="Live market prices" className="mb-5 overflow-hidden rounded-2xl border border-border bg-card/80 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold"><Activity className="h-4 w-4 text-primary" /> Live markets</div>
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground sm:text-xs">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
          {loading ? "Connecting…" : updatedAt ? "Updates every 15 sec" : "Waiting for quotes"}
        </div>
      </div>
      <div className="flex gap-3 overflow-x-auto px-3 py-3 [scrollbar-width:thin]">
        {MARKETS.map((market) => {
          const quote = quotes[market.symbol];
          const positive = (quote?.changePct ?? 0) >= 0;
          const stale = quote ? Date.now() - quote.marketTime > 15 * 60_000 : false;
          return (
            <div key={market.symbol} className="min-w-[132px] shrink-0 rounded-xl border border-border/70 bg-background/70 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-bold tracking-wide">{market.symbol}</span><span className="text-xs">{market.mark}</span></div>
              <p className="mt-2 font-mono text-sm font-bold tabular-nums">{quote ? quote.price.toFixed(market.digits) : "—"}</p>
              <p className={`mt-1 flex items-center gap-1 text-[11px] font-semibold tabular-nums ${quote ? (positive ? "text-emerald-500" : "text-red-500") : "text-muted-foreground"}`}>
                {quote ? <>{positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}{positive ? "+" : ""}{quote.changePct.toFixed(2)}%</> : "Quote unavailable"}
              </p>
              {quote && <p className={`mt-1 text-[9px] ${stale ? "text-amber-500" : "text-muted-foreground"}`}>{stale ? "Last market quote" : "Market feed"}</p>}
            </div>
          );
        })}
      </div>
      <p className="px-4 pb-2 text-[10px] text-muted-foreground">Indicative market data · refreshes every 15 seconds · provider quotes may be delayed or unavailable when a market is closed.</p>
    </section>
  );
}

export function SeasonalGreeting() {
  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();
  const inSeason = month === 11 || (month === 0 && day <= 7);
  if (!inSeason) return null;

  return (
    <section aria-label="Season's greetings" className="relative mb-5 overflow-hidden rounded-2xl border border-amber-400/30 bg-gradient-to-r from-sky-950 via-blue-900 to-emerald-950 px-5 py-5 text-white shadow-lg sm:px-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-3 -top-8 text-7xl opacity-15">❄️</div>
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-16 text-5xl opacity-20">🎄</div>
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[0.22em] text-amber-200">✨ Season's Greetings ✨</p>
          <h2 className="text-xl font-extrabold sm:text-2xl">Merry Christmas & Happy New Year!</h2>
          <p className="mt-2 max-w-2xl text-sm text-blue-100">Wishing our Financial Elevation Academy community joy, growth and greater success in the year ahead. Thank you for being part of our journey.</p>
        </div>
        <div className="text-4xl" aria-hidden="true">🎁</div>
      </div>
    </section>
  );
}
