import { useEffect, useRef, useState } from "react";

const TRADINGVIEW_SYMBOLS = [
  { proName: "FX:EURUSD", title: "EUR/USD" },
  { proName: "FX:GBPUSD", title: "GBP/USD" },
  { proName: "FX:USDJPY", title: "USD/JPY" },
  { proName: "FX:AUDUSD", title: "AUD/USD" },
  { proName: "FX:USDCAD", title: "USD/CAD" },
  { proName: "FX:USDCHF", title: "USD/CHF" },
  { proName: "FX:NZDUSD", title: "NZD/USD" },
  { proName: "FX:EURGBP", title: "EUR/GBP" },
  { proName: "OANDA:XAUUSD", title: "Gold" },
  { proName: "OANDA:XAGUSD", title: "Silver" },
  { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
  { proName: "TVC:DJI", title: "Dow Jones" },
];

export function MarketTicker() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let active = true;
    let fallbackTimer: number | undefined;
    let observer: MutationObserver | undefined;

    const widgetContainer = document.createElement("div");
    widgetContainer.className = "tradingview-widget-container";
    widgetContainer.style.width = "100%";
    widgetContainer.style.minHeight = "48px";

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.width = "100%";
    widget.style.minHeight = "48px";
    widgetContainer.appendChild(widget);

    const loading = document.createElement("div");
    loading.className = "px-3 py-3 text-center text-xs text-muted-foreground";
    loading.textContent = "Connecting to TradingView…";
    widgetContainer.appendChild(loading);

    // Mount the container first. TradingView's embed script must be added
    // after its target widget container is connected to the document.
    container.replaceChildren(widgetContainer);

    const showFailure = () => {
      if (!active) return;
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      observer?.disconnect();
      container.innerHTML = "";
      const message = document.createElement("div");
      message.className = "px-3 py-3 text-center text-xs text-muted-foreground";
      message.textContent = "TradingView is taking longer than expected to load market prices.";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry prices";
      retry.className = "ml-2 rounded-md border border-border px-2 py-1 font-semibold text-primary hover:bg-muted";
      retry.addEventListener("click", () => setRetryKey((value) => value + 1), { once: true });
      message.appendChild(retry);
      container.appendChild(message);
    };

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.async = true;
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js";
    script.textContent = JSON.stringify({
      symbols: TRADINGVIEW_SYMBOLS,
      showSymbolLogo: false,
      colorTheme: document.documentElement.classList.contains("dark") ? "dark" : "light",
      isTransparent: true,
      displayMode: "adaptive",
      locale: "en",
    });
    observer = new MutationObserver(() => {
      // TradingView may inject its iframe beside the inner widget div, not
      // inside it. Watch the entire embed container to avoid a false failure.
      if (widgetContainer.querySelector("iframe")) {
        if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
        observer?.disconnect();
        loading.remove();
      }
    });
    observer.observe(widgetContainer, { childList: true, subtree: true });
    script.onerror = showFailure;
    script.onload = () => {
      if (!active) return;
      fallbackTimer = window.setTimeout(() => {
        if (active && !widgetContainer.querySelector("iframe")) showFailure();
      }, 30000);
    };
    widgetContainer.appendChild(script);

    return () => {
      active = false;
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      observer?.disconnect();
      container.replaceChildren();
    };
  }, [retryKey]);

  return (
    <section aria-label="TradingView live market prices" className="mb-3 overflow-hidden border-y border-border/70 bg-card/70">
      <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-1.5">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-primary">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Market watch
        </span>
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-[9px] font-medium text-muted-foreground transition-colors hover:text-primary">
          Powered by TradingView
        </a>
      </div>
      <div ref={containerRef} className="min-h-12 w-full overflow-hidden" />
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
