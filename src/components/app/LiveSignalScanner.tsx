import { useQuery } from "@tanstack/react-query";
import { Activity, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { scanLiveSignals } from "@/lib/signals.functions";

export function LiveSignalScanner() {
  const { data, isLoading, isFetching, error, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["live-rule-based-signals"],
    queryFn: () => scanLiveSignals(),
    refetchInterval: 30_000,
    staleTime: 20_000,
    retry: 1,
  });

  return (
    <section className="mt-8 rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Live market signals</h2></div>
          <p className="mt-1 text-sm text-muted-foreground">15-minute scan with higher-timeframe confirmation · refreshes every 30 seconds · rule-based, not AI-generated</p>
        </div>
        <button type="button" onClick={() => void refetch()} disabled={isFetching} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Refresh</button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error instanceof Error ? error.message : "Could not load live signals."}</p>}
      {isLoading ? <p className="mt-5 text-sm text-muted-foreground">Scanning Gold, US100 and major forex pairs…</p> : (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(data?.signals ?? []).map((signal) => {
            const buy = signal.direction === "BUY";
            const active = signal.direction === "BUY" || signal.direction === "SELL";
            return <article key={signal.symbol} className="rounded-xl border border-border bg-background/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <div><p className="font-bold">{signal.symbol}</p><p className="text-[11px] text-muted-foreground">{signal.label}</p></div>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${buy ? "bg-emerald-500/10 text-emerald-400" : signal.direction === "SELL" ? "bg-red-500/10 text-red-400" : "bg-secondary text-muted-foreground"}`}>
                  {buy ? <TrendingUp className="h-3.5 w-3.5" /> : signal.direction === "SELL" ? <TrendingDown className="h-3.5 w-3.5" /> : null}{signal.direction}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-secondary/50 p-2"><p className="text-muted-foreground">Current price</p><p className="mt-1 font-semibold tabular-nums">{signal.price}</p></div>
                <div className="rounded-lg bg-secondary/50 p-2"><p className="text-muted-foreground">Setup score</p><p className="mt-1 font-semibold">{active ? `${signal.confidence}/100` : "—"}</p></div>
                <div className="rounded-lg bg-secondary/50 p-2"><p className="text-muted-foreground">Entry</p><p className="mt-1 font-semibold tabular-nums">{active ? signal.entry ?? signal.price : "—"}</p></div>
                <div className="rounded-lg bg-secondary/50 p-2"><p className="text-muted-foreground">Stop loss</p><p className="mt-1 font-semibold tabular-nums">{active ? signal.stopLoss : "—"}</p></div>
                <div className="rounded-lg bg-secondary/50 p-2"><p className="text-muted-foreground">Take profit 1 · 1:3</p><p className="mt-1 font-semibold tabular-nums">{active ? signal.takeProfit : "—"}</p></div>
                <div className="rounded-lg bg-secondary/50 p-2"><p className="text-muted-foreground">Take profit 2 · 1:5</p><p className="mt-1 font-semibold tabular-nums">{active ? signal.takeProfit2 : "—"}</p></div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{signal.reason}</p>
              <p className="mt-2 text-[10px] text-muted-foreground">{signal.updatedAt ? `Quote: ${new Date(signal.updatedAt).toLocaleString()}` : "No recent quote"}</p>
            </article>;
          })}
        </div>
      )}
      <p className="mt-4 text-[11px] text-muted-foreground">Signals are produced only when closed-candle SMA crossover and breakout rules agree. Otherwise the scanner shows WAIT. Every active signal now provides two targets from the same stop loss: TP1 at 1:3 risk/reward and TP2 at 1:5 risk/reward. Non-Gold setups retain the fixed 100-pip stop distance; Gold uses a stricter 1H/15m trend alignment, 20-bar breakout retest, RSI momentum and volatility filter, with an ATR-based stop (minimum $3). Gold setup score measures rule confluence, not historical win probability. Gold uses a refreshed XAU/USD spot quote for displayed entry and levels, with Yahoo Finance GC=F futures candles for technical confirmation; futures and spot can differ. The spot quote refreshes about every 30 seconds and may differ from TradingView OANDA or your broker. US100 uses the Nasdaq 100 index (^NDX) as a proxy. Verify quotes and contract specifications with your broker before trading.</p>
      {dataUpdatedAt > 0 && <p className="mt-1 text-[10px] text-muted-foreground">Scanner refreshed {new Date(dataUpdatedAt).toLocaleTimeString()}</p>}
    </section>
  );
}
