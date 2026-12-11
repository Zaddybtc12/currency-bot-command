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
    <section aria-label="Live market prices" className="mb-3 overflow-hidden border-y border-border/70 bg-card/60">
      <div className="flex items-center gap-2 border-b border-border/50 px-3 py-1">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-primary"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live prices</span>
        <span className="text-[9px] text-muted-foreground">{loading ? "Connecting…" : updatedAt ? "Market feed · updates every 15 sec" : "Waiting for quotes"}</span>
      </div>
      <div className="overflow-hidden py-1.5">
        <div className="flex w-max animate-[marquee_48s_linear_infinite] hover:[animation-play-state:paused] motion-reduce:animate-none">
          {[0, 1].map((copy) => (
            <div key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center">
              {MARKETS.map((market) => {
                const quote = quotes[market.symbol];
                const positive = (quote?.changePct ?? 0) >= 0;
                return (
                  <div key={market.symbol} className="flex min-w-[112px] items-center gap-2 border-r border-border/60 px-3">
                    <span className="text-[10px] font-bold">{market.symbol}</span>
                    <span className="font-mono text-[10px] font-semibold tabular-nums">{quote ? quote.price.toFixed(market.digits) : "—"}</span>
                    <span className={`text-[9px] font-semibold tabular-nums ${quote ? (positive ? "text-emerald-500" : "text-red-500") : "text-muted-foreground"}`}>
                      {quote ? `${positive ? "+" : ""}${quote.changePct.toFixed(2)}%` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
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
    <section aria-label="Season's greetings" className="relative mb-4 flex min-h-10 items-center justify-center overflow-hidden rounded-lg border border-sky-300/20 bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 px-3 py-2 text-center text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="snowflake absolute -top-3 text-sky-100/80" style={{ left: `${(i * 37 + 5) % 100}%`, animationDelay: `${(i % 6) * -0.8}s`, animationDuration: `${5 + (i % 4)}s` }}>❄</span>
        ))}
      </div>
      <p className="relative z-10 text-xs font-semibold tracking-wide sm:text-sm">Merry Christmas 2026 🎄 <span className="mx-1 text-sky-200">•</span> Happy New Year ✨</p>
    </section>
  );
}
