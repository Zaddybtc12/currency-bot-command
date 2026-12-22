import { useQuery } from "@tanstack/react-query";
import { Activity, Clock3, TrendingDown, TrendingUp } from "lucide-react";
import { scanPythBtcSignal } from "@/lib/pyth-signals.functions";

export function LiveSignalScanner() {
  const { data, isLoading, error, dataUpdatedAt, refetch, isFetching } = useQuery({
    queryKey: ["pyth-live-btc-signal"],
    queryFn: () => scanPythBtcSignal(),
    refetchInterval: 30_000,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

  const signal = data?.signal;
  const active = signal?.direction === "BUY" || signal?.direction === "SELL";
  const buy = signal?.direction === "BUY";

  return (
    <section className="mt-8 rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-bold">BTC live signals</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Pyth Pro market data · 15m trend + 5m entry confirmation · signals only
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground disabled:opacity-50"
        >
          {isFetching ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error instanceof Error ? error.message : "Could not load the Pyth BTC signal."}
        </p>
      )}

      {isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground">Connecting to Pyth and analysing BTC/USD…</p>
      ) : signal ? (
        <article className="mt-5 rounded-xl border border-border bg-background/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-bold">BTC/USD</p>
              <p className="text-[11px] text-muted-foreground">Pyth feed: {data?.feedSymbol ?? "Crypto.BTC/USD"}</p>
            </div>
            <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold ${buy ? "bg-emerald-500/10 text-emerald-400" : signal.direction === "SELL" ? "bg-red-500/10 text-red-400" : "bg-secondary text-muted-foreground"}`}>
              {buy ? <TrendingUp className="h-4 w-4" /> : signal.direction === "SELL" ? <TrendingDown className="h-4 w-4" /> : null}
              {signal.direction}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-secondary/50 p-3">
              <p className="text-xs text-muted-foreground">Live price</p>
              <p className="mt-1 font-semibold tabular-nums">${signal.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}</p>
            </div>
            <div className="rounded-lg bg-secondary/50 p-3">
              <p className="text-xs text-muted-foreground">Entry</p>
              <p className="mt-1 font-semibold tabular-nums">{active && signal.entry != null ? `$${signal.entry.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "—"}</p>
            </div>
            <div className="rounded-lg bg-secondary/50 p-3">
              <p className="text-xs text-muted-foreground">Stop loss</p>
              <p className="mt-1 font-semibold tabular-nums">{active && signal.stopLoss != null ? `$${signal.stopLoss.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "—"}</p>
            </div>
            <div className="rounded-lg bg-secondary/50 p-3">
              <p className="text-xs text-muted-foreground">Take profit · 1:2</p>
              <p className="mt-1 font-semibold tabular-nums">{active && signal.takeProfit != null ? `$${signal.takeProfit.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "—"}</p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <span>Setup score: {active ? `${signal.confidence}/100` : "—"} (not a win probability)</span>
            <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{active && signal.validUntil ? `Valid until ${new Date(signal.validUntil).toLocaleTimeString()}` : "Waiting for a valid setup"}</span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{signal.reason}</p>
          <p className="mt-2 text-[10px] text-muted-foreground">Quote time: {new Date(signal.updatedAt).toLocaleString()} · 5m and 15m closed candles · refreshes every 30 seconds.</p>
        </article>
      ) : null}

      {dataUpdatedAt > 0 && (
        <p className="mt-3 text-[10px] text-muted-foreground">Last scan: {new Date(dataUpdatedAt).toLocaleTimeString()} · No orders are placed by this signal scanner.</p>
      )}
      <p className="mt-4 text-[11px] text-muted-foreground">
        Signals are generated from closed Pyth candles. The strategy requires 15m SMA(20/50) trend alignment, a 5m pullback and breakout confirmation, RSI momentum and an ATR volatility filter. Entry uses the latest Pyth quote; stop loss is ATR-based and take profit targets 2R. Setup score measures rule confluence, not historical win probability. Pyth prices may differ from your broker or TradingView. This is a signals-only system and does not execute trades.
      </p>
    </section>
  );
}
