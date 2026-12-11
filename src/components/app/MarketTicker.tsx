import { useEffect, useRef } from "react";

const TRADINGVIEW_SYMBOLS = [
  "FX:EURUSD",
  "FX:GBPUSD",
  "FX:USDJPY",
  "FX:AUDUSD",
  "FX:USDCAD",
  "FX:USDCHF",
  "FX:NZDUSD",
  "FX:EURGBP",
  "OANDA:XAUUSD",
  "OANDA:XAGUSD",
  "BITSTAMP:BTCUSD",
  "TVC:DJI",
].join(",");

export function MarketTicker() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ticker = document.createElement("tv-ticker-tape");
    ticker.setAttribute("symbols", TRADINGVIEW_SYMBOLS);
    ticker.setAttribute("direction", "horizontal");
    ticker.setAttribute("item-size", "compact");
    ticker.style.display = "block";
    ticker.style.width = "100%";
    ticker.style.minHeight = "40px";
    ticker.textContent = "Loading TradingView market prices…";
    container.replaceChildren(ticker);

    const scriptId = "tradingview-ticker-tape-module";
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.type = "module";
      script.src = "https://www.tradingview-widget.com/w/en/tv-ticker-tape.js";
      document.head.appendChild(script);
    }

    return () => {
      container.replaceChildren();
    };
  }, []);

  return (
    <section aria-label="TradingView live market prices" className="mb-3 overflow-hidden border-y border-border/70 bg-card/60">
      <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-1">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-primary">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          TradingView markets
        </span>
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-[9px] text-muted-foreground hover:text-primary">
          Powered by TradingView
        </a>
      </div>
      <div ref={containerRef} className="min-h-10 w-full overflow-hidden" />
      <p className="px-3 pb-1 text-[9px] text-muted-foreground">Market data is provided by TradingView. Real-time availability and any exchange delays depend on the selected data provider.</p>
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
