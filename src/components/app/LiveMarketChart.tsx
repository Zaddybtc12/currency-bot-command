import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { getLiveChartData } from "@/lib/signals.functions";

const MARKETS = [
  { label: "Gold / USD", symbol: "XAU/USD" },
  { label: "Bitcoin / USD", symbol: "BTC/USD" },
  { label: "US100 / Nasdaq 100", symbol: "US100" },
  { label: "EUR / USD", symbol: "EUR/USD" },
  { label: "GBP / USD", symbol: "GBP/USD" },
];

const W = 1000;
const H = 430;
const LEFT = 18;
const RIGHT = 105;
const TOP = 24;
const BOTTOM = 34;

export function LiveMarketChart() {
  const [symbol, setSymbol] = useState("XAU/USD");
  const selected = MARKETS.find((market) => market.symbol === symbol) ?? MARKETS[0]!;
  const { data, isLoading, isFetching, error, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["live-market-chart", symbol],
    queryFn: () => getLiveChartData({ data: { symbol } }),
    refetchInterval: 60_000,
    staleTime: 45_000,
    retry: 1,
  });

  const plot = useMemo(() => {
    const candles = data?.candles ?? [];
    if (!candles.length) return null;
    const values = candles.flatMap((c) => [c.h, c.l]);
    if (data?.stopLoss != null) values.push(data.stopLoss);
    if (data?.takeProfit != null) values.push(data.takeProfit);
    if (data?.entry != null) values.push(data.entry);
    values.push(data?.price ?? candles[candles.length - 1]!.c);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const pad = Math.max((rawMax - rawMin) * 0.09, Math.abs(rawMax) * 0.0001, 0.00001);
    const min = rawMin - pad;
    const max = rawMax + pad;
    const plotW = W - LEFT - RIGHT;
    const plotH = H - TOP - BOTTOM;
    const x = (i: number) => LEFT + (candles.length <= 1 ? plotW / 2 : (i / (candles.length - 1)) * plotW);
    const y = (v: number) => TOP + ((max - v) / (max - min)) * plotH;
    return { candles, min, max, x, y, plotW, plotH };
  }, [data]);

  const fmt = (value: number | null | undefined) => value == null ? "—" : value.toLocaleString(undefined, { minimumFractionDigits: data?.decimals ?? 2, maximumFractionDigits: data?.decimals ?? 2 });

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
        <div>
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${isFetching ? "animate-pulse bg-amber-400" : "bg-emerald-400"}`} />
            <h2 className="font-bold text-white">Live Market Chart + Signals</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">15-minute candles · refreshed every 60 seconds · signal levels drawn on chart</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-300">
            Market
            <select aria-label="Select chart market" value={symbol} onChange={(event) => setSymbol(event.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white">
              {MARKETS.map((market) => <option key={market.symbol} value={market.symbol}>{market.label}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => void refetch()} disabled={isFetching} aria-label="Refresh chart" className="rounded-lg border border-white/15 p-2 text-slate-200 hover:bg-white/10 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && <p role="alert" className="m-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error instanceof Error ? error.message : "Could not load live chart data."}</p>}
      {isLoading ? <div className="flex h-[420px] items-center justify-center text-sm text-slate-400">Loading live candles for {selected.label}…</div> : plot ? (
        <>
          <div className="w-full overflow-hidden px-1">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${selected.label} 15-minute candlestick chart with signal entry, stop loss and take profit overlays`} className="block h-auto min-h-[260px] w-full">
              {[0, 1, 2, 3, 4].map((i) => {
                const value = plot.max - ((plot.max - plot.min) * i) / 4;
                const yy = plot.y(value);
                return <g key={i}>
                  <line x1={LEFT} x2={W - RIGHT + 8} y1={yy} y2={yy} stroke="#263449" strokeWidth="1" />
                  <text x={W - RIGHT + 14} y={yy + 4} fill="#94a3b8" fontSize="12">{fmt(value)}</text>
                </g>;
              })}
              {plot.candles.map((c, i) => {
                const xx = plot.x(i);
                const up = c.c >= c.o;
                const color = up ? "#22c55e" : "#ef4444";
                const candleW = Math.max(3, Math.min(10, (plot.plotW / plot.candles.length) * 0.62));
                const bodyTop = plot.y(Math.max(c.o, c.c));
                const bodyBottom = plot.y(Math.min(c.o, c.c));
                return <g key={c.t}>
                  <line x1={xx} x2={xx} y1={plot.y(c.h)} y2={plot.y(c.l)} stroke={color} strokeWidth="1.5" />
                  <rect x={xx - candleW / 2} y={bodyTop} width={candleW} height={Math.max(1.5, bodyBottom - bodyTop)} rx="1" fill={color} />
                </g>;
              })}
              <line x1={LEFT} x2={W - RIGHT + 8} y1={plot.y(data!.price)} y2={plot.y(data!.price)} stroke="#38bdf8" strokeDasharray="5 5" strokeWidth="1.4" />
              <text x={W - RIGHT + 14} y={plot.y(data!.price) - 7} fill="#38bdf8" fontSize="12" fontWeight="bold">LIVE</text>
              {data!.direction !== "WAIT" && data!.entry != null && data!.stopLoss != null && data!.takeProfit != null && (
                <g>
                  <line x1={LEFT} x2={W - RIGHT + 8} y1={plot.y(data!.entry)} y2={plot.y(data!.entry)} stroke="#38bdf8" strokeWidth="2" strokeDasharray="7 4" />
                  <text x={W - RIGHT + 14} y={plot.y(data!.entry) + 4} fill="#38bdf8" fontSize="12" fontWeight="bold">ENTRY</text>
                  <line x1={LEFT} x2={W - RIGHT + 8} y1={plot.y(data!.stopLoss)} y2={plot.y(data!.stopLoss)} stroke="#ef4444" strokeWidth="2" strokeDasharray="6 4" />
                  <text x={W - RIGHT + 14} y={plot.y(data!.stopLoss) + 4} fill="#f87171" fontSize="12" fontWeight="bold">STOP</text>
                  <line x1={LEFT} x2={W - RIGHT + 8} y1={plot.y(data!.takeProfit)} y2={plot.y(data!.takeProfit)} stroke="#22c55e" strokeWidth="2" strokeDasharray="6 4" />
                  <text x={W - RIGHT + 14} y={plot.y(data!.takeProfit) + 4} fill="#4ade80" fontSize="12" fontWeight="bold">TARGET</text>
                  <circle cx={plot.x(plot.candles.length - 1)} cy={plot.y(data!.entry)} r="6" fill={data!.direction === "BUY" ? "#22c55e" : "#ef4444"} stroke="#fff" strokeWidth="2" />
                  <text x={Math.max(LEFT + 8, plot.x(plot.candles.length - 1) - 52)} y={plot.y(data!.entry) - 13} fill={data!.direction === "BUY" ? "#4ade80" : "#f87171"} fontSize="14" fontWeight="bold">{data!.direction}</text>
                </g>
              )}
              <text x={LEFT} y={H - 9} fill="#64748b" fontSize="11">{new Date(plot.candles[0]!.t).toLocaleString()}</text>
              <text x={W - RIGHT - 5} y={H - 9} fill="#64748b" fontSize="11" textAnchor="end">{new Date(plot.candles[plot.candles.length - 1]!.t).toLocaleTimeString()}</text>
            </svg>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-4 sm:grid-cols-4">
            <div className="rounded-lg bg-white/5 p-3"><p className="text-[11px] text-slate-400">Signal</p><p className={`mt-1 flex items-center gap-1 font-bold ${data.direction === "BUY" ? "text-emerald-400" : data.direction === "SELL" ? "text-red-400" : "text-slate-300"}`}>{data.direction === "BUY" ? <TrendingUp className="h-4 w-4" /> : data.direction === "SELL" ? <TrendingDown className="h-4 w-4" /> : <Activity className="h-4 w-4" />}{data.direction}</p></div>
            <div className="rounded-lg bg-white/5 p-3"><p className="text-[11px] text-slate-400">Entry</p><p className="mt-1 font-semibold text-sky-300">{fmt(data.entry)}</p></div>
            <div className="rounded-lg bg-white/5 p-3"><p className="text-[11px] text-slate-400">Stop loss · 100 pips</p><p className="mt-1 font-semibold text-red-300">{fmt(data.stopLoss)}</p></div>
            <div className="rounded-lg bg-white/5 p-3"><p className="text-[11px] text-slate-400">Take profit · 300 pips</p><p className="mt-1 font-semibold text-emerald-300">{fmt(data.takeProfit)}</p></div>
          </div>
          <div className="px-4 pb-4 text-xs text-slate-400">
            <p>{data.reason}</p>
            <p className="mt-1">Feed updated: {new Date(data.marketTime).toLocaleString()} · Scanner uses closed 15m candles. Market data is a public Yahoo Finance proxy, not your Exness quote feed.</p>
          </div>
        </>
      ) : <div className="flex h-[320px] items-center justify-center text-sm text-slate-400">No candle data is currently available for this market.</div>}
    </section>
  );
}
