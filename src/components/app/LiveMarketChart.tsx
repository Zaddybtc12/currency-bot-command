import { useMemo, useState } from "react";

const MARKETS = [
  { label: "Gold / USD", symbol: "OANDA:XAUUSD" },
  { label: "Bitcoin / USD", symbol: "BINANCE:BTCUSDT" },
  { label: "US100 / Nasdaq 100", symbol: "OANDA:NAS100USD" },
  { label: "EUR / USD", symbol: "OANDA:EURUSD" },
  { label: "GBP / USD", symbol: "OANDA:GBPUSD" },
];

export function LiveMarketChart() {
  const [symbol, setSymbol] = useState(MARKETS[0]!.symbol);
  const selected = MARKETS.find((market) => market.symbol === symbol) ?? MARKETS[0]!;

  const chartUrl = useMemo(() => {
    const params = new URLSearchParams({
      symbol,
      interval: "15",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      toolbarbg: "0b1220",
      enable_publishing: "false",
      allow_symbol_change: "true",
      hide_top_toolbar: "false",
      hide_legend: "false",
      save_image: "false",
      details: "true",
      hotlist: "false",
      calendar: "false",
      withdateranges: "true",
      hideideas: "true",
      autosize: "true",
      support_host: "https://www.tradingview.com",
    });
    return `https://www.tradingview.com/widgetembed/?${params.toString()}`;
  }, [symbol]);

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
        <div>
          <h2 className="font-bold text-white">TradingView Live Chart</h2>
          <p className="mt-1 text-xs text-slate-400">Interactive 15-minute chart · live market feed provided by TradingView</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-300">
          Market
          <select
            aria-label="Select TradingView chart market"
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
      <div className="h-[520px] w-full bg-[#0b1220] sm:h-[620px]">
        <iframe
          key={symbol}
          title={`TradingView live chart for ${selected.label}`}
          src={chartUrl}
          className="h-full w-full border-0"
          loading="lazy"
          allow="fullscreen"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
      <p className="px-4 pb-4 pt-2 text-[11px] text-slate-400">
        Chart quotes come from the selected TradingView market source and may differ from your Exness account. The bot's signal scanner still uses a separate market-data feed; its entry, stop-loss and take-profit prices are not yet synchronized with this chart. We must connect the Exness MT5 feed before treating those levels as broker-accurate.
      </p>
    </section>
  );
}
