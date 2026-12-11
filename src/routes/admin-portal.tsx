import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Activity, AlertCircle, CheckCircle2, LogOut, RefreshCw, ShieldCheck, XCircle, Users, Bot, Package } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type Order = {
  id: string; user_name: string | null; user_email: string | null;
  product_name: string; product_type: string; amount: number | string;
  payment_method: string; note: string | null; status: string; created_at: string;
};
type UserProfile = { id: string; full_name: string; email: string; phone: string; country: string; created_at: string; is_suspended?: boolean; referral_code?: string };
type ReferralRecord = { id: string; referral_code: string; status: string; cash_reward: number | string; discount_percent: number | string; created_at: string; referrer_user_id: string; referred_user_id: string };
type UserRole = { user_id: string; role: string };
type BotRecord = { id: string; user_id: string; name: string; plan_id: string; symbol: string; strategy: string; status: string; mode: string; paper_balance: number | string; created_at: string };
type TradeRecord = { id: string; user_id: string; bot_id: string; symbol: string; side: string; lot_size: number | string; entry_price: number | string; exit_price: number | string | null; pnl: number | string | null; status: string; opened_at: string; closed_at: string | null };
type Product = { product_id: string; product_type: string; name: string; price: number | string; updated_at: string };
type AccountRequest = {
  id: string; full_name: string; whatsapp_number: string; broker_name: string;
  trading_server: string; mt5_login_id: string; account_balance: number | string;
  status: string; created_at: string;
};

export const Route = createFileRoute("/admin-portal")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Admin Portal — Forex AI" },
    { name: "robots", content: "noindex,nofollow" },
    { name: "description", content: "Private Forex AI administration portal." },
  ] }),
  component: AdminPortal,
});

function AdminPortal() {
  const navigate = useNavigate();
  const { user, isAdmin, loading: authLoading, logout } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [bots, setBots] = useState<BotRecord[]>([]);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [recordSearch, setRecordSearch] = useState("");
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [cashReward, setCashReward] = useState("10");
  const [discountPercent, setDiscountPercent] = useState("10");

  const loadData = useCallback(async () => {
    setDataLoading(true);
    setError("");
    const [o, r, u, roleResult, b, t, p, referralResult, settingsResult] = await Promise.all([
      supabase.from("orders").select("id,user_name,user_email,product_name,product_type,amount,payment_method,note,status,created_at").order("created_at", { ascending: false }).limit(100),
      supabase.from("account_requests").select("id,full_name,whatsapp_number,broker_name,trading_server,mt5_login_id,account_balance,status,created_at").order("created_at", { ascending: false }).limit(100),
      supabase.from("profiles").select("id,full_name,email,phone,country,created_at,is_suspended,referral_code").order("created_at", { ascending: false }).limit(500),
      supabase.from("user_roles").select("user_id,role"),
      supabase.from("bots").select("id,user_id,name,plan_id,symbol,strategy,status,mode,paper_balance,created_at").order("created_at", { ascending: false }).limit(500),
      supabase.from("trades").select("id,user_id,bot_id,symbol,side,lot_size,entry_price,exit_price,pnl,status,opened_at,closed_at").order("opened_at", { ascending: false }).limit(500),
      supabase.from("products").select("product_id,product_type,name,price,updated_at").order("product_type"),
    ]);
    const failed = [o, r, u, roleResult, b, t, p, referralResult, settingsResult].find((x) => x.error);
    if (failed?.error) setError(failed.error.message);
    else {
      setOrders((o.data ?? []) as Order[]);
      setRequests((r.data ?? []) as AccountRequest[]);
      setUsers((u.data ?? []) as UserProfile[]);
      setRoles((roleResult.data ?? []) as UserRole[]);
      setBots((b.data ?? []) as BotRecord[]);
      setTrades((t.data ?? []) as TradeRecord[]);
      setProducts((p.data ?? []) as Product[]);
      setReferrals((referralResult.data ?? []) as ReferralRecord[]);
      if (settingsResult.data) { setCashReward(String(settingsResult.data.cash_reward)); setDiscountPercent(String(settingsResult.data.discount_percent)); }
    }
    setDataLoading(false);
  }, []);

  useEffect(() => {
    if (!authLoading && isAdmin) void loadData();
  }, [authLoading, isAdmin, loadData]);

  useEffect(() => {
    if (!authLoading && user && !isAdmin) {
      setError("This account does not have administrator access.");
      void logout();
    }
  }, [authLoading, user, isAdmin, logout]);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (signInError) setError(signInError.message);
    setPassword("");
  }

  async function changeStatus(table: "orders" | "account_requests", id: string, status: "approved" | "rejected") {
    setBusyId(id); setError(""); setNotice("");
    const { error: updateError } = await supabase.from(table).update({ status }).eq("id", id);
    if (updateError) setError(updateError.message);
    else { setNotice(table === "orders" ? `Payment ${status}.` : `Account request ${status}.`); await loadData(); }
    setBusyId(null);
  }

  async function toggleSuspension(profile: UserProfile) {
    if (roles.some((role) => role.user_id === profile.id && role.role === "admin")) { setError("Administrator accounts cannot be suspended here."); return; }
    setBusyId(profile.id); setError(""); setNotice("");
    const next = !profile.is_suspended;
    const { error: updateError } = await (supabase as any).from("profiles").update({ is_suspended: next }).eq("id", profile.id);
    if (updateError) setError(updateError.message);
    else { setNotice(next ? "User suspended. They will be signed out when their session refreshes." : "User reactivated."); await loadData(); }
    setBusyId(null);
  }

  async function saveReferralSettings() {
    const cash = Number(cashReward); const discount = Number(discountPercent);
    if (!Number.isFinite(cash) || cash < 0 || !Number.isFinite(discount) || discount < 0 || discount > 100) { setError("Enter a valid cash reward and a discount between 0 and 100%."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await (supabase as any).from("referral_settings").upsert({ id: true, cash_reward: cash, discount_percent: discount, updated_at: new Date().toISOString() });
    if (updateError) setError(updateError.message); else setNotice("Referral reward settings saved.");
    setBusy(false);
  }

  async function signOut() {
    await logout();
    setOrders([]); setRequests([]); setUsers([]); setRoles([]); setBots([]); setTrades([]); setProducts([]);
    navigate({ to: "/admin-portal" });
  }

  const pendingPayments = orders.filter((x) => x.status === "pending").length;
  const pendingRequests = requests.filter((x) => x.status === "pending").length;
  const filteredUsers = users.filter((u) => [u.full_name,u.email,u.phone,u.country,u.id].some((v) => String(v || "").toLowerCase().includes(userSearch.toLowerCase())));
  const filteredOrders = orders.filter((o) => [o.user_name,o.user_email,o.product_name,o.status,o.payment_method].some((v) => String(v || "").toLowerCase().includes(recordSearch.toLowerCase())));
  const filteredTrades = trades.filter((t) => [t.symbol,t.side,t.status,users.find((u) => u.id === t.user_id)?.email].some((v) => String(v || "").toLowerCase().includes(recordSearch.toLowerCase())));
  const approvedRevenue = orders.filter((x) => x.status === "approved").reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const pendingRevenue = orders.filter((x) => x.status === "pending").reduce((sum, x) => sum + Number(x.amount || 0), 0);

  return (
    <main className="min-h-screen bg-[#07111f] text-slate-100">
      <div className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8">
        <header className="mb-10 flex items-center justify-between border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-400/10 p-3 text-cyan-300"><ShieldCheck className="h-7 w-7" /></div>
            <div><p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-300">Forex AI</p><h1 className="text-xl font-bold sm:text-2xl">Administration</h1></div>
          </div>
          {user && isAdmin && <button onClick={() => void signOut()} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm hover:bg-white/5"><LogOut className="h-4 w-4" /> Sign out</button>}
        </header>

        {authLoading ? <div className="py-20 text-center text-slate-400">Checking secure admin session…</div> :
        !user || !isAdmin ? (
          <section className="mx-auto mt-16 max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl">
            <ShieldCheck className="mb-5 h-10 w-10 text-cyan-300" />
            <h2 className="text-2xl font-bold">Admin sign in</h2>
            <p className="mt-2 text-sm text-slate-400">Use your existing Forex AI administrator email and password.</p>
            {error && <p role="alert" className="mt-5 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">{error}</p>}
            <form onSubmit={signIn} className="mt-6 space-y-4">
              <label className="block text-sm font-medium">Admin email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#0b192b] px-3 py-3 text-white outline-none focus:border-cyan-400" /></label>
              <label className="block text-sm font-medium">Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#0b192b] px-3 py-3 text-white outline-none focus:border-cyan-400" /></label>
              <button disabled={busy} className="w-full rounded-lg bg-cyan-400 px-4 py-3 font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-60">{busy ? "Signing in…" : "Sign in to admin portal"}</button>
            </form>
            <p className="mt-5 text-center text-xs text-slate-500">Access is restricted to accounts assigned the admin role.</p>
          </section>
        ) : (
          <>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div><p className="text-sm text-cyan-300">SECURE CONTROL PANEL</p><h2 className="mt-1 text-3xl font-bold">Dashboard</h2><p className="mt-2 text-sm text-slate-400">Signed in as {user.email}</p></div>
              <button onClick={() => void loadData()} disabled={dataLoading} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm hover:bg-white/5 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${dataLoading ? "animate-spin" : ""}`} /> Refresh data</button>
            </div>
            {error && <div role="alert" className="mb-5 flex gap-2 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"><AlertCircle className="h-5 w-5 shrink-0" />{error}</div>}
            {notice && <div role="status" className="mb-5 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4 text-sm text-emerald-300">{notice}</div>}
            <nav aria-label="Admin sections" className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <a href="#registered-users" className="rounded-lg border border-white/15 px-3 py-3 text-center text-sm font-semibold hover:bg-white/5">Users</a>
              <a href="#referral-program" className="rounded-lg border border-white/15 px-3 py-3 text-center text-sm font-semibold hover:bg-white/5">Referrals</a>
              <a href="#financial-overview" className="rounded-lg border border-white/15 px-3 py-3 text-center text-sm font-semibold hover:bg-white/5">Finance</a>
              <a href="#subscription-records" className="rounded-lg border border-white/15 px-3 py-3 text-center text-sm font-semibold hover:bg-white/5">Subscriptions</a>
              <a href="#bot-monitoring" className="rounded-lg border border-white/15 px-3 py-3 text-center text-sm font-semibold hover:bg-white/5">Bots & Trades</a>
              <a href="#payment-reviews" className="rounded-lg border border-white/15 px-3 py-3 text-center text-sm font-semibold hover:bg-white/5">Payments</a>
              <a href="#account-requests" className="rounded-lg border border-white/15 px-3 py-3 text-center text-sm font-semibold hover:bg-white/5">Account requests</a>
            </nav>
            <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[{ label: "Registered users", value: users.length }, { label: "Total orders", value: orders.length }, { label: "Payments pending", value: pendingPayments }, { label: "Approved revenue", value: "$" + approvedRevenue.toFixed(2) }, { label: "Pending payment value", value: "$" + pendingRevenue.toFixed(2) }, { label: "Bots created", value: bots.length }, { label: "Trades recorded", value: trades.length }, { label: "Account requests pending", value: pendingRequests }].map((item) => <div key={item.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-sm text-slate-400">{item.label}</p><p className="mt-2 text-3xl font-bold">{item.value}</p></div>)}
            </div>
            <section id="registered-users" className="mb-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center gap-2"><Users className="h-5 w-5 text-cyan-300" /><h3 className="text-xl font-bold">Registered users</h3><span className="ml-auto text-sm text-slate-400">{filteredUsers.length} shown</span><button onClick={() => { const rows = users.map((u) => [u.full_name,u.email,u.phone,u.country,u.created_at,u.id]); const csv = ["Name,Email,Phone,Country,Joined,User ID", ...rows.map((r) => r.map((v) => String(v || "").replace(/"/g, `""`)).map((v) => `"${v}"`).join(","))].join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], {type:"text/csv"})); a.download = "academy-users.csv"; a.click(); URL.revokeObjectURL(a.href); }} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Export users CSV</button></div>
              <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name, email, phone, country or user ID" className="mb-4 w-full rounded-lg border border-white/15 bg-[#0b192b] px-3 py-3 text-sm outline-none focus:border-cyan-400" />
              {filteredUsers.length === 0 ? <p className="text-sm text-slate-500">No matching user profiles found.</p> : <div className="space-y-3">{filteredUsers.map((u) => {
                const admin = roles.some((role) => role.user_id === u.id && role.role === "admin");
                return <article key={u.id} className="rounded-xl border border-white/10 bg-[#0b192b] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{u.full_name || "Name not provided"}</p><p className="mt-1 text-sm text-cyan-200">{u.email || "No email"}</p><p className="mt-1 text-xs text-slate-400">Phone: {u.phone || "Not provided"} · Country: {u.country || "Not provided"}</p><p className="mt-1 text-xs text-slate-500">Joined: {new Date(u.created_at).toLocaleString()} · User ID: {u.id}</p></div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{admin ? "ADMIN" : "USER"}</span><span className={`rounded-full px-3 py-1 text-xs font-bold ${u.is_suspended ? "bg-red-500/20 text-red-300" : "bg-emerald-500/15 text-emerald-300"}`}>{u.is_suspended ? "SUSPENDED" : "ACTIVE"}</span></div></div>
                  <p className="mt-2 text-xs text-slate-400">Orders: {orders.filter((o) => o.user_email === u.email).length} · Bots: {bots.filter((bot) => bot.user_id === u.id).length} · Trades: {trades.filter((trade) => trade.user_id === u.id).length}</p><p className="mt-1 text-xs text-slate-400">Referral code: <span className="font-mono text-cyan-200">{u.referral_code || "Pending migration"}</span></p>{!admin && <button disabled={busyId === u.id} onClick={() => void toggleSuspension(u)} className={`mt-3 rounded-lg px-4 py-2 text-xs font-bold ${u.is_suspended ? "bg-emerald-600 text-white" : "border border-red-400/40 text-red-300"}`}>{busyId === u.id ? "Working…" : u.is_suspended ? "REACTIVATE USER" : "SUSPEND USER"}</button>}
                </article>;
              })}</div>}
            </section>
            <section id="referral-program" className="mb-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-xl font-bold">Referral program</h3><p className="mt-1 text-sm text-slate-400">Rewards are tracked against registered accounts. Admin can configure the cash reward and subscription discount.</p></div><span className="rounded-full bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">{referrals.length} referrals</span></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm text-slate-300">Cash reward (USD)<input type="number" min="0" step="0.01" value={cashReward} onChange={(e) => setCashReward(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#0b192b] px-3 py-3 text-white" /></label>
                <label className="text-sm text-slate-300">Subscription discount (%)<input type="number" min="0" max="100" step="0.1" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#0b192b] px-3 py-3 text-white" /></label>
              </div>
              <button onClick={() => void saveReferralSettings()} disabled={busy} className="mt-3 rounded-lg bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">{busy ? "Saving…" : "Save reward settings"}</button>
              <div className="mt-5 space-y-2">{referrals.length === 0 ? <p className="text-sm text-slate-500">No referral sign-ups recorded yet.</p> : referrals.map((ref) => { const from = users.find((u) => u.id === ref.referrer_user_id); const joined = users.find((u) => u.id === ref.referred_user_id); return <article key={ref.id} className="rounded-lg border border-white/10 bg-[#0b192b] p-3"><p className="font-semibold">{from?.full_name || from?.email || ref.referrer_user_id} referred {joined?.full_name || joined?.email || ref.referred_user_id}</p><p className="mt-1 text-xs text-slate-400">Code: {ref.referral_code} · Status: {ref.status} · Cash: ${Number(ref.cash_reward).toFixed(2)} · Discount: {ref.discount_percent}%</p><p className="mt-1 text-xs text-slate-500">Registered {new Date(ref.created_at).toLocaleString()}</p></article>; })}</div>
            </section>
            <section id="bot-monitoring" className="mb-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-5 flex items-center gap-2"><Bot className="h-5 w-5 text-cyan-300" /><h3 className="text-xl font-bold">Trading bots</h3></div>
              {bots.length === 0 ? <p className="text-sm text-slate-500">No bots found.</p> : <div className="space-y-3">{bots.map((b) => {
                const owner = users.find((u) => u.id === b.user_id);
                return <article key={b.id} className="rounded-xl border border-white/10 bg-[#0b192b] p-4"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{b.name} · {b.symbol}</p><p className="mt-1 text-xs text-slate-400">{owner?.full_name || "Unknown user"} · {owner?.email || b.user_id}</p><p className="mt-1 text-xs text-slate-500">Plan: {b.plan_id} · Strategy: {b.strategy} · Mode: {b.mode} · Created: {new Date(b.created_at).toLocaleString()}</p><p className="mt-1 text-sm">Paper balance: ${Number(b.paper_balance).toFixed(2)}</p></div><span className="h-fit rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{b.status.toUpperCase()}</span></div></article>;
              })}</div>}
            </section>
            <section className="mb-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-5 flex items-center gap-2"><Activity className="h-5 w-5 text-cyan-300" /><h3 className="text-xl font-bold">Trade history</h3></div>
              <input value={recordSearch} onChange={(e) => setRecordSearch(e.target.value)} placeholder="Search symbol, side, status or owner email" className="mb-4 w-full rounded-lg border border-white/15 bg-[#0b192b] px-3 py-3 text-sm outline-none focus:border-cyan-400" />
              {filteredTrades.length === 0 ? <p className="text-sm text-slate-500">No matching trades recorded.</p> : <div className="space-y-3">{filteredTrades.map((trade) => {
                const owner = users.find((u) => u.id === trade.user_id);
                return <article key={trade.id} className="rounded-xl border border-white/10 bg-[#0b192b] p-4"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{trade.side.toUpperCase()} {trade.symbol} · {Number(trade.lot_size).toFixed(2)} lots</p><p className="mt-1 text-xs text-slate-400">{owner?.full_name || "Unknown user"} · {owner?.email || trade.user_id}</p><p className="mt-1 text-xs text-slate-500">Entry: {trade.entry_price} · Exit: {trade.exit_price ?? "Open"} · Opened: {new Date(trade.opened_at).toLocaleString()}</p></div><div className="text-right"><span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{trade.status.toUpperCase()}</span><p className={`mt-2 text-sm font-semibold ${Number(trade.pnl ?? 0) >= 0 ? "text-emerald-300" : "text-red-300"}`}>{trade.pnl == null ? "P/L pending" : `${Number(trade.pnl) >= 0 ? "+" : ""}${Number(trade.pnl).toFixed(2)}`}</p></div></div></article>;
              })}</div>}
            </section>
            <section id="subscription-records" className="mb-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-4 flex items-center gap-2"><Package className="h-5 w-5 text-cyan-300"/><h3 className="text-xl font-bold">Subscription purchase records</h3></div>
              <p className="mb-4 text-sm text-slate-400">Approved subscription orders are shown here as purchase records. The current order data does not expose a reliable activation or expiry date, so this panel does not label them active or expired.</p>
              {orders.filter((o) => o.status === "approved").length === 0 ? <p className="text-sm text-slate-500">No approved subscription purchases found.</p> : <div className="space-y-2">{orders.filter((o) => o.status === "approved").map((o) => <article key={o.id} className="rounded-lg border border-white/10 bg-[#0b192b] p-3"><p className="font-semibold">{o.product_name} · ${Number(o.amount).toFixed(2)}</p><p className="mt-1 text-xs text-slate-400">{o.user_name || "Customer"} · {o.user_email} · Purchased {new Date(o.created_at).toLocaleString()}</p></article>)}</div>}
            </section>
            <section id="financial-overview" className="mb-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-5 flex items-center gap-2"><Package className="h-5 w-5 text-cyan-300" /><h3 className="text-xl font-bold">Products and plan prices</h3></div>
              <div className="space-y-2">{products.map((p) => <div key={p.product_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0b192b] p-3"><div><p className="font-semibold">{p.name}</p><p className="text-xs text-slate-500">{p.product_type} · {p.product_id}</p></div><p className="font-bold">${Number(p.price).toFixed(2)}</p></div>)}</div>
            </section>
            <section id="payment-reviews" className="mb-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-5 flex items-center gap-2"><Activity className="h-5 w-5 text-cyan-300" /><h3 className="text-xl font-bold">Payment reviews</h3></div>
              <p className="mb-4 text-sm text-slate-400">Verify each transaction on its actual network before approving.</p>
              <input value={recordSearch} onChange={(e) => setRecordSearch(e.target.value)} placeholder="Search customer, email, product or payment status" className="mb-4 w-full rounded-lg border border-white/15 bg-[#0b192b] px-3 py-3 text-sm outline-none focus:border-cyan-400" />
              {filteredOrders.length === 0 ? <p className="text-sm text-slate-500">No matching orders found.</p> : <div className="space-y-3">{filteredOrders.map((o) => <article key={o.id} className="rounded-xl border border-white/10 bg-[#0b192b] p-4">
                <div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{o.product_name} · ${Number(o.amount).toFixed(2)}</p><p className="mt-1 text-xs text-slate-400">{o.user_name || "Customer"} · {o.user_email || "No email"}</p><p className="mt-1 text-xs text-slate-500">{o.payment_method.toUpperCase()} · {new Date(o.created_at).toLocaleString()}</p></div><span className="h-fit rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{o.status.toUpperCase()}</span></div>
                <p className="mt-3 break-all rounded-lg bg-black/20 p-3 font-mono text-xs text-slate-300">{o.note || "No transaction reference."}</p>
                {o.status === "pending" && <div className="mt-3 flex flex-wrap gap-2"><button disabled={busyId === o.id} onClick={() => void changeStatus("orders", o.id, "approved")} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-5 w-5" />{busyId === o.id ? "Working…" : "APPROVE PAYMENT"}</button><button disabled={busyId === o.id} onClick={() => void changeStatus("orders", o.id, "rejected")} className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-red-400/40 px-5 py-3 text-sm font-bold text-red-300 disabled:opacity-50"><XCircle className="h-5 w-5" />REJECT PAYMENT</button></div>}
              </article>)}</div>}
            </section>
            <section id="account-requests" className="rounded-2xl scroll-mt-24 border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <h3 className="mb-5 text-xl font-bold">Account-management requests</h3>
              {requests.length === 0 ? <p className="text-sm text-slate-500">No account requests found.</p> : <div className="space-y-3">{requests.map((r) => <article key={r.id} className="rounded-xl border border-white/10 bg-[#0b192b] p-4">
                <div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{r.full_name} · {r.broker_name}</p><p className="mt-1 text-xs text-slate-400">WhatsApp: {r.whatsapp_number}</p><p className="mt-1 text-xs text-slate-400">Server: {r.trading_server} · Login: {r.mt5_login_id}</p><p className="mt-1 text-xs text-slate-500">Balance: ${Number(r.account_balance).toFixed(2)}</p></div><span className="h-fit rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{r.status.toUpperCase()}</span></div>
                {r.status === "pending" && <div className="mt-3 flex gap-2"><button disabled={busyId === r.id} onClick={() => void changeStatus("account_requests", r.id, "approved")} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold disabled:opacity-50">Approve</button><button disabled={busyId === r.id} onClick={() => void changeStatus("account_requests", r.id, "rejected")} className="rounded-lg border border-red-400/40 px-4 py-2 text-sm font-bold text-red-300 disabled:opacity-50">Reject</button></div>}
              </article>)}</div>}
            </section>
          </>
        )}
        <footer className="mt-12 border-t border-white/10 pt-5 text-center text-xs text-slate-500">Forex AI · Private administrator area</footer>
      </div>
    </main>
  );
}
