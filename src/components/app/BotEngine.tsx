
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  createBot,
  controlBot,
  closeTrade,
  getBotPlan,
  tickMyBots,
  getQuotes,
} from "@/lib/engine.functions";
import { INSTRUMENTS, STRATEGIES, getInstrument, tradePnl } from "@/lib/market";

type BotRow = {
  id: string;
  name: string;
  strategy: string;
  symbol: string;
  timeframe: string;
  lot_size: number;
  stop_loss_pips: number;
  take_profit_pips: number;
  max_open_trades: number;
  max_daily_loss: number;
  status: string;
  mode: string;
  paper_balance: number;
  last_tick_at: string | null;
  last_error: string | null;
  created_at: string;
};

type TradeRow = {
  id: string;
  bot_id: string;
  symbol: string;
  side: string;
  lot_size: number;
  entry_price: number;
  exit_price: number | null;
  stop_loss: number;
  take_profit: number;
  pnl: number | null;
  status: string;
  close_reason: string | null;
  opened_at: string;
  closed_at: string | null;
};

type LogRow = {
  id: string;
  level: string;
  message: string;
  created_at: string;
};

const initialForm = {
  name: "My Trading Bot",
  strategy: "gold_confluence",
  symbol: "XAU/USD",
  timeframe: "1m",
  lot_size: "0.01",
  stop_loss_pips: "30",
  take_profit_pips: "60",
  max_open_trades: "8",
  max_daily_loss: "50",
};

const money = (value: number | null | undefined) =>
  `${Number(value ?? 0) >= 0 ? "+" : ""}$${Number(value ?? 0).toFixed(2)}`;

const date = (value?: string | null) =>
  value ? new Date(value).toLocaleString() : "—";

export function BotEngine() {
  const [bots, setBots] = useState<BotRow[]>([]);
  const [trades, setTrades] = useState<TradeRow[]>([]);
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [plan, setPlan] = useState<string | null>(null);
  const [rules, setRules] = useState<{
    maxBots: number;
    symbols: string[];
  } | null>(null);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"bots" | "trades" | "logs">("bots");

  const loadDashboard = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setError("Please sign in to manage your bots.");
      setLoading(false);
      return;
    }

    const [botResult, tradeResult, logResult, planResult] =
      await Promise.all([
        supabase
          .from("bots")
          .select("*")
          .eq("user_id", auth.user.id)
          .or("last_error.is.null,last_error.neq.BOT_DELETED_ARCHIVE")
          .order("created_at", { ascending: false }),
        supabase
          .from("trades")
          .select("*")
          .eq("user_id", auth.user.id)
          .order("opened_at", { ascending: false })
          .limit(100),
        supabase
          .from("bot_logs")
          .select("*")
          .eq("user_id", auth.user.id)
          .order("created_at", { ascending: false })
          .limit(50),
        getBotPlan(),
      ]);

    if (botResult.error) throw botResult.error;
    if (tradeResult.error) throw tradeResult.error;
    if (logResult.error) throw logResult.error;

    setBots((botResult.data ?? []) as BotRow[]);
    const loadedTrades = (tradeResult.data ?? []) as TradeRow[];
    setTrades(loadedTrades);
    const openSymbols = [...new Set(loadedTrades.filter((trade) => trade.status === "open").map((trade) => trade.symbol))];
    if (openSymbols.length) {
      try {
        const quoteResult = await getQuotes({ data: { symbols: openSymbols } });
        const nextPrices: Record<string, number> = {};
        for (const [symbol, quote] of Object.entries(quoteResult)) {
          if (quote && Number.isFinite(quote.price)) nextPrices[symbol] = quote.price;
        }
        setLivePrices(nextPrices);
      } catch {
        // Keep the last known quote; the trade remains open if market data is temporarily unavailable.
      }
    } else {
      setLivePrices({});
    }
    setLogs((logResult.data ?? []) as LogRow[]);
    setPlan(planResult.plan);
    setRules(planResult.rules);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        await tickMyBots();
        if (active) await loadDashboard();
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : "Could not refresh bots.");
          setLoading(false);
        }
      }
    };

    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadDashboard]);

  const perform = async (
    key: string,
    action: () => Promise<unknown>,
    success: string,
  ) => {
    setBusy(key);
    setError("");
    setNotice("");

    try {
      await action();
      setNotice(success);
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(null);
    }
  };

  const submitBot = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating) return;

    setCreating(true);
    setError("");
    setNotice("");

    try {
      await createBot({
        data: {
          name: form.name,
          strategy: form.strategy,
          symbol: form.symbol,
          timeframe: form.timeframe,
          lot_size: 0.01,
          stop_loss_pips: Number(form.stop_loss_pips),
          take_profit_pips: Number(form.take_profit_pips),
          max_open_trades: Number(form.max_open_trades),
          max_daily_loss: Number(form.max_daily_loss),
        },
      });

      setNotice("Your paper-trading bot has been created.");
      setForm(initialForm);
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create bot.");
    } finally {
      setCreating(false);
    }
  };

  const convertPausedBotToGold = async (botId: string) => {
    const { data: openTrades, error: tradesError } = await supabase
      .from("trades")
      .select("id")
      .eq("bot_id", botId)
      .eq("status", "open")
      .limit(1);
    if (tradesError) throw tradesError;
    if (openTrades?.length) {
      throw new Error("This bot still has an open trade. Close that trade before converting it to Gold.");
    }

    const { error: updateError } = await supabase
      .from("bots")
      .update({
        symbol: "XAU/USD",
        timeframe: "1m",
        max_open_trades: 8,
        status: "running",
        last_error: null,
        last_tick_at: null,
      })
      .eq("id", botId)
      .eq("status", "paused");
    if (updateError) throw updateError;
  };

  const buttonClass =
    "rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40";

  const running = bots.filter((bot) => bot.status === "running").length;
  const openTrades = trades.filter((trade) => trade.status === "open");
  const totalPnl = trades
    .filter((trade) => trade.status === "closed")
    .reduce((sum, trade) => sum + Number(trade.pnl ?? 0), 0);
  const floatingPnl = openTrades.reduce((sum, trade) => {
    const price = livePrices[trade.symbol];
    const instrument = getInstrument(trade.symbol);
    if (price == null || !instrument) return sum;
    return sum + tradePnl(trade.side as "buy" | "sell", Number(trade.entry_price), price, Number(trade.lot_size), instrument);
  }, 0);
  const moneyClass = (value: number) => value >= 0 ? "text-emerald-400" : "text-red-400";

  if (loading) {
    return (
      <div className="mt-10 rounded-2xl glass p-6 text-sm text-muted-foreground">
        Loading your trading dashboard...
      </div>
    );
  }

  return (
    <section className="mt-10 space-y-6">

      <div className="rounded-2xl glass p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Bot Control Center</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Gold-only unified confluence scalping. Trend, pullback, momentum, breakout and candle confirmation work together in one strategy. The bot opens 5–8 positions together with automatic sizing and a 1% combined risk cap.
            </p>
          </div>
          <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-400">
            PAPER TRADING
          </span>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {notice && (
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">
            {notice}
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Total Bots", bots.length],
            ["Running Bots", running],
            ["Open Trades", openTrades.length],
            ["Floating P/L", money(floatingPnl)],
            ["Closed Trade P/L", money(totalPnl)],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-xl border border-white/10 bg-background/40 p-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-2 text-xl font-bold">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {(["bots", "trades", "logs"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`${buttonClass} capitalize ${
                tab === item ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-400" : ""
              }`}
            >
              {item === "bots" ? "My Bots" : item === "trades" ? "Trade History" : "Activity Logs"}
            </button>
          ))}
        </div>
      </div>

      {tab === "bots" && (
        <>
          <div className="rounded-2xl glass p-5 sm:p-6">
            <h3 className="text-lg font-bold">Create a Trading Bot</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {plan
                ? `Your approved plan: ${plan}. Maximum ${rules?.maxBots ?? 0} bots.`
                : "An approved bot plan is required before you can create a bot."}
            </p>

            <form onSubmit={submitBot} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span>Bot name</span>
                <input
                  required
                  maxLength={60}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-background px-3 py-3"
                  placeholder="My Gold Bot"
                />
              </label>

              <label className="space-y-2 text-sm">
                <span>Unified strategy (all methods combined)</span>
                <select
                  value={form.strategy}
                  onChange={(e) => setForm({ ...form, strategy: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-background px-3 py-3"
                >
                  <option value="gold_confluence">Unified Gold Confluence</option>
                </select>
              </label>

              <label className="space-y-2 text-sm">
                <span>Trading instrument</span>
                <select
                  value={form.symbol}
                  onChange={(e) => setForm({ ...form, symbol: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-background px-3 py-3"
                >
                  {INSTRUMENTS.filter((item) =>
                    item.symbol === "XAU/USD"
                  ).map((item) => (
                    <option key={item.symbol} value={item.symbol}>{item.symbol}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-2 text-sm">
                <span>Timeframe</span>
                <select
                  value={form.timeframe}
                  onChange={(e) => setForm({ ...form, timeframe: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-background px-3 py-3"
                >
                  {["1m"].map((tf) => (
                    <option key={tf} value={tf}>{tf}</option>
                  ))}
                </select>
              </label>

              {[
                ["stop_loss_pips", "Stop loss (Gold pips)"],
                ["take_profit_pips", "Take profit (Gold pips)"],
                ["max_open_trades", "Simultaneous positions (5–8)"],
                ["max_daily_loss", "Maximum daily loss ($)"],
              ].map(([key, label]) => (
                <label key={key} className="space-y-2 text-sm">
                  <span>{label}</span>
                  <input
                    type="number"
                    required
                    min={key === "max_open_trades" ? "5" : "1"}
                    max={key === "max_open_trades" ? "8" : undefined}
                    step="1"
                    value={form[key as keyof typeof form]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-background px-3 py-3"
                  />
                </label>
              ))}

              <div className="sm:col-span-2 rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-3 text-sm text-muted-foreground">
                Starting paper balance: <strong className="text-foreground">$20.00</strong>. This is simulated money, not a deposit.
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={!plan || creating || bots.length >= (rules?.maxBots ?? 0)}
                  className="w-full rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-40"
                >
                  {creating ? "Creating..." : "Create Paper Bot"}
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-bold">Your Bots ({bots.length})</h3>

            {bots.length === 0 && (
              <div className="rounded-2xl glass p-6 text-sm text-muted-foreground">
                No bots yet. Create your first bot when your plan is approved.
              </div>
            )}

            {bots.map((bot) => (
              <div key={bot.id} className="rounded-2xl glass p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="font-bold">{bot.name}</h4>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {bot.symbol} · {bot.timeframe} · automatic lot sizing
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    bot.status === "running"
                      ? "bg-emerald-500/10 text-emerald-400"
                      : bot.status === "paused"
                        ? "bg-amber-500/10 text-amber-400"
                        : "bg-white/10 text-muted-foreground"
                  }`}>
                    {bot.status.toUpperCase()}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Paper balance</p>
                    <p className="mt-1 font-semibold">${Number(bot.paper_balance).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Stop loss</p>
                    <p className="mt-1 font-semibold">{bot.stop_loss_pips} pips</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Take profit</p>
                    <p className="mt-1 font-semibold">{bot.take_profit_pips} pips</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Last engine check</p>
                    <p className="mt-1 text-xs">{date(bot.last_tick_at)}</p>
                  </div>
                </div>

                {bot.last_error && (
                  <p className="mt-3 text-xs text-amber-400">{bot.last_error}</p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {bot.status === "stopped" && (
                    <button
                      type="button"
                      className={`${buttonClass} text-emerald-400`}
                      disabled={busy === bot.id}
                      onClick={() => void perform(bot.id, () => controlBot({ data: { botId: bot.id, action: "start" } }), "Bot started.")}
                    >
                      Start
                    </button>
                  )}

                  {bot.status === "running" && (
                    <>
                      <button
                        type="button"
                        className={`${buttonClass} text-amber-400`}
                        disabled={busy === bot.id}
                        onClick={() => void perform(bot.id, () => controlBot({ data: { botId: bot.id, action: "pause" } }), "Bot paused.")}
                      >
                        Pause
                      </button>
                      <button
                        type="button"
                        className={`${buttonClass} text-red-400`}
                        disabled={busy === bot.id}
                        onClick={() => void perform(bot.id, () => controlBot({ data: { botId: bot.id, action: "stop" } }), "Bot stopped. Open paper trades were closed by the engine.")}
                      >
                        Stop
                      </button>
                    </>
                  )}

                  {bot.status === "paused" && (
                    <>
                      {bot.symbol !== "XAU/USD" ? (
                        <button
                          type="button"
                          className={`${buttonClass} text-emerald-400`}
                          disabled={busy === bot.id}
                          onClick={() => void perform(
                            bot.id,
                            () => convertPausedBotToGold(bot.id),
                            "Bot converted to XAU/USD Gold scalping: 1-minute chart, 8 positions. No open trades were changed.",
                          )}
                        >
                          Convert to Gold & Start
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`${buttonClass} text-emerald-400`}
                          disabled={busy === bot.id}
                          onClick={() => void perform(bot.id, () => controlBot({ data: { botId: bot.id, action: "resume" } }), "Bot resumed.")}
                        >
                          Resume
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${buttonClass} text-red-400`}
                        disabled={busy === bot.id}
                        onClick={() => void perform(bot.id, () => controlBot({ data: { botId: bot.id, action: "stop" } }), "Bot stopped.")}
                      >
                        Stop
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className={`${buttonClass} text-red-400`}
                    disabled={busy === bot.id || bot.status === "running"}
                    onClick={() => {
                      if (window.confirm("Remove this bot from your bot list? Its trade history will be preserved. Stop it first if it has open trades.")) {
                        void perform(bot.id, () => controlBot({ data: { botId: bot.id, action: "delete" } }), "Bot deleted.");
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "trades" && (
        <div className="rounded-2xl glass p-5">
          <h3 className="text-lg font-bold">Trade History</h3>
          {trades.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No trades recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {trades.map((trade) => (
                <div key={trade.id} className="rounded-xl border border-white/10 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {trade.side.toUpperCase()} {trade.symbol}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {trade.lot_size} lots · Opened {date(trade.opened_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`text-sm font-bold ${moneyClass(
                        trade.status === "closed"
                          ? Number(trade.pnl ?? 0)
                          : (() => {
                              const price = livePrices[trade.symbol];
                              const instrument = getInstrument(trade.symbol);
                              return price != null && instrument
                                ? tradePnl(trade.side as "buy" | "sell", Number(trade.entry_price), price, Number(trade.lot_size), instrument)
                                : 0;
                            })()
                      )}`}>
                        {trade.status === "closed"
                          ? money(trade.pnl)
                          : (() => {
                              const price = livePrices[trade.symbol];
                              const instrument = getInstrument(trade.symbol);
                              return price != null && instrument
                                ? money(tradePnl(trade.side as "buy" | "sell", Number(trade.entry_price), price, Number(trade.lot_size), instrument))
                                : "P/L unavailable";
                            })()}
                      </span>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {trade.status === "closed" ? "REALIZED P/L" : "FLOATING P/L"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    <div>Entry: {trade.entry_price}</div>
                    <div>Stop loss: {trade.stop_loss}</div>
                    <div>Take profit: {trade.take_profit}</div>
                    <div>{trade.status === "open" ? "Current price" : "Exit"}: {trade.status === "open" ? (livePrices[trade.symbol]?.toFixed(getInstrument(trade.symbol)?.decimals ?? 5) ?? "—") : (trade.exit_price ?? "—")}</div>
                  </div>

                  {trade.status === "open" && (
                    <button
                      type="button"
                      className={`${buttonClass} mt-3 text-red-400`}
                      disabled={busy === trade.id}
                      onClick={() => void perform(trade.id, () => closeTrade({ data: { tradeId: trade.id } }), "Paper trade closed.")}
                    >
                      Close Trade
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "logs" && (
        <div className="rounded-2xl glass p-5">
          <h3 className="text-lg font-bold">Bot Activity Logs</h3>
          {logs.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No activity recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {logs.map((log) => (
                <div key={log.id} className="border-b border-white/10 pb-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className={`text-xs font-bold uppercase ${
                      log.level === "error" ? "text-red-400" :
                      log.level === "warn" ? "text-amber-400" :
                      log.level === "trade" ? "text-cyan-400" : "text-muted-foreground"
                    }`}>
                      {log.level}
                    </span>
                    <span className="text-xs text-muted-foreground">{date(log.created_at)}</span>
                  </div>
                  <p className="mt-1 text-sm">{log.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="text-center text-xs text-muted-foreground">
        Bots currently use paper trading only. Market data availability and engine
        checks depend on the dashboard being open. No live broker orders are placed.
      </p>
    </section>
  );
}
