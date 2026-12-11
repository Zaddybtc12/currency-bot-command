import { useState } from "react";

const MARKETS = [
  { label: "Gold / USD", symbol: "OANDA:XAUUSD" },
  { label: "Bitcoin / USD", symbol: "BITSTAMP:BTCUSD" },
  { label: "EUR / USD", symbol: "OANDA:EURUSD" },
  { label: "GBP / USD", symbol: "OANDA:GBPUSD" },
];

export function LiveMarketChart() {
  const [symbol, setSymbol] = useState(MARKETS[0]!.symbol);
  const selected = MARKETS.find((market) => market.symbol === symbol) ?? MARKETS[0]!;

  const chartUrl = `https://www.tradingview.com/widgetembed/?symbol=${encodeURIComponent(symbol)}&interval=5&hidesidetoolbar=0&symboledit=1&saveimage=0&toolbarbg=%230b1220&theme=dark&style=1&timezone=Etc%2FUTC&withdateranges=1&hideideas=1&allow_symbol_change=1&details=1&hotlist=0&calendar=0&locale=en`;

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <h2 className="font-bold text-white">Live Market Chart</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">Streaming chart · 5-minute timeframe · TradingView</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-300">
          Market
          <select
            aria-label="Select chart market"
            value={symbol}
            onChange={(event) => setSymbol(event.target.value)}
            className="rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white"
          >
            {MARKETS.map((market) => (
              <option key={market.symbol} value={market.symbol}>{market.label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="h-[420px] w-full sm:h-[520px]">
        <iframe
          key={symbol}
          title={`${selected.label} live trading chart`}
          src={chartUrl}
          className="h-full w-full border-0"
          loading="lazy"
          allow="clipboard-write; fullscreen"
          referrerPolicy="origin"
        />
      </div>
      <p className="border-t border-white/10 px-4 py-3 text-[11px] text-slate-400">
        Prices and candle updates are provided by TradingView. Quotes may be delayed or unavailable during market closures depending on the selected feed.
      </p>
    </section>
  );
}
