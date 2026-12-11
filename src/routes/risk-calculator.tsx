import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Calculator, Info } from "lucide-react";
import { INSTRUMENTS, pipValue } from "@/lib/market";

export const Route = createFileRoute("/risk-calculator")({
  head: () => ({
    meta: [
      { title: "Forex Risk Calculator — Forex AI" },
      { name: "description", content: "Calculate position size, pip distance and estimated trade risk." },
    ],
  }),
  component: RiskCalculatorPage,
});

function RiskCalculatorPage() {
  const [symbol, setSymbol] = useState("EUR/USD");
  const [balance, setBalance] = useState("5000");
  const [riskPercent, setRiskPercent] = useState("1");
  const [entry, setEntry] = useState("1.08500");
  const [stop, setStop] = useState("1.08000");
  const [target, setTarget] = useState("1.09500");

  const instrument = INSTRUMENTS.find((item) => item.symbol === symbol) ?? INSTRUMENTS[0]!;
  const result = useMemo(() => {
    const account = Number(balance);
    const risk = Number(riskPercent);
    const entryPrice = Number(entry);
    const stopPrice = Number(stop);
    const targetPrice = Number(target);
    if (!Number.isFinite(account) || account <= 0 || !Number.isFinite(risk) || risk <= 0 || risk > 100 ||
        !Number.isFinite(entryPrice) || entryPrice <= 0 || !Number.isFinite(stopPrice) || stopPrice <= 0 ||
        entryPrice === stopPrice) return null;
    const stopPips = Math.abs(entryPrice - stopPrice) / instrument.pip;
    const pipUsd = pipValue(instrument, entryPrice);
    const riskUsd = account * risk / 100;
    const lots = riskUsd / (stopPips * pipUsd);
    const hasTarget = Number.isFinite(targetPrice) && targetPrice > 0 && targetPrice !== entryPrice;
    const rewardPips = hasTarget ? Math.abs(targetPrice - entryPrice) / instrument.pip : 0;
    return {
      riskUsd,
      stopPips,
      pipUsd,
      lots,
      units: lots * 100000,
      rewardPips,
      rewardRisk: hasTarget ? rewardPips / stopPips : null,
      potentialReward: hasTarget ? rewardPips * pipUsd * lots : null,
    };
  }, [balance, riskPercent, entry, stop, target, instrument]);

  const money = (value: number) => value.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <header>
        <p className="inline-flex items-center gap-2 text-sm font-medium text-primary"><Calculator className="h-4 w-4" />Trading tools</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Forex Risk Calculator</h1>
        <p className="mt-2 text-sm text-muted-foreground">Estimate position size from your account balance, risk percentage and stop-loss distance.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl glass p-5 sm:p-6">
          <h2 className="text-xl font-bold">Trade parameters</h2>
          <div className="mt-5 space-y-4">
            <label className="block space-y-2 text-sm"><span className="font-medium">Instrument</span><select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-3">{INSTRUMENTS.map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol}</option>)}</select></label>
            <label className="block space-y-2 text-sm"><span className="font-medium">Account balance (USD)</span><input type="number" min="0" step="any" value={balance} onChange={(e) => setBalance(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
            <label className="block space-y-2 text-sm"><span className="font-medium">Risk per trade (%)</span><input type="number" min="0.01" max="100" step="0.01" value={riskPercent} onChange={(e) => setRiskPercent(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-2 text-sm"><span className="font-medium">Entry price</span><input type="number" step="any" value={entry} onChange={(e) => setEntry(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
              <label className="block space-y-2 text-sm"><span className="font-medium">Stop-loss price</span><input type="number" step="any" value={stop} onChange={(e) => setStop(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
            </div>
            <label className="block space-y-2 text-sm"><span className="font-medium">Take-profit price (optional)</span><input type="number" step="any" value={target} onChange={(e) => setTarget(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-3" /></label>
          </div>
        </section>

        <section className="rounded-2xl glass p-5 sm:p-6">
          <h2 className="text-xl font-bold">Position sizing result</h2>
          {!result ? (
            <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-400">Enter a positive account balance, risk percentage, entry and a different stop-loss price to calculate position size.</div>
          ) : (
            <>
              <div className="mt-5 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <p className="text-sm text-muted-foreground">Estimated position size</p>
                <p className="mt-1 text-4xl font-black text-primary">{result.lots.toFixed(3)} lots</p>
                <p className="mt-1 text-xs text-muted-foreground">Approx. {Math.round(result.units).toLocaleString()} units</p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-background/50 p-4"><p className="text-xs text-muted-foreground">Amount at risk</p><p className="mt-1 text-xl font-bold">{money(result.riskUsd)}</p></div>
                <div className="rounded-xl bg-background/50 p-4"><p className="text-xs text-muted-foreground">Stop distance</p><p className="mt-1 text-xl font-bold">{result.stopPips.toFixed(1)} pips</p></div>
                <div className="rounded-xl bg-background/50 p-4"><p className="text-xs text-muted-foreground">Value per pip / lot</p><p className="mt-1 text-xl font-bold">{money(result.pipUsd)}</p></div>
                <div className="rounded-xl bg-background/50 p-4"><p className="text-xs text-muted-foreground">Risk percentage</p><p className="mt-1 text-xl font-bold">{Number(riskPercent).toFixed(2)}%</p></div>
              </div>
              {result.rewardRisk !== null && <div className="mt-4 rounded-xl border border-border p-4"><p className="text-sm text-muted-foreground">Estimated reward at target</p><p className="mt-1 text-2xl font-bold">{money(result.potentialReward ?? 0)}</p><p className="mt-1 text-xs text-muted-foreground">Reward-to-risk ratio: 1:{result.rewardRisk.toFixed(2)} · Target distance: {result.rewardPips.toFixed(1)} pips</p></div>}
            </>
          )}
          <div className="mt-5 flex items-start gap-2 rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0" />Estimates use standard-lot pip values and may differ by broker, account currency, contract size, spread, commission and slippage. Confirm contract specifications before placing a trade.</div>
        </section>
      </div>
    </main>
  );
}
