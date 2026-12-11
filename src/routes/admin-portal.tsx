import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createRoute, useNavigate } from "@tanstack/react-router";
import { Route as rootRoute } from "./__root";
import { Activity, AlertCircle, CheckCircle2, LogOut, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type Order = {
  id: string; user_name: string | null; user_email: string | null;
  product_name: string; product_type: string; amount: number | string;
  payment_method: string; note: string | null; status: string; created_at: string;
};
type AccountRequest = {
  id: string; full_name: string; whatsapp_number: string; broker_name: string;
  trading_server: string; mt5_login_id: string; account_balance: number | string;
  status: string; created_at: string;
};

export const AdminPortalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin-portal",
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
  const [dataLoading, setDataLoading] = useState(false);

  const loadData = useCallback(async () => {
    setDataLoading(true);
    setError("");
    const [o, r] = await Promise.all([
      supabase.from("orders").select("id,user_name,user_email,product_name,product_type,amount,payment_method,note,status,created_at").order("created_at", { ascending: false }).limit(100),
      supabase.from("account_requests").select("id,full_name,whatsapp_number,broker_name,trading_server,mt5_login_id,account_balance,status,created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (o.error) setError(o.error.message);
    else if (r.error) setError(r.error.message);
    else {
      setOrders((o.data ?? []) as Order[]);
      setRequests((r.data ?? []) as AccountRequest[]);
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

  async function signOut() {
    await logout();
    setOrders([]); setRequests([]);
    navigate({ to: "/admin-portal" });
  }

  const pendingPayments = orders.filter((x) => x.status === "pending").length;
  const pendingRequests = requests.filter((x) => x.status === "pending").length;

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
            <div className="mb-8 grid gap-4 sm:grid-cols-3">
              {[{ label: "Total orders", value: orders.length }, { label: "Payments pending", value: pendingPayments }, { label: "Account requests pending", value: pendingRequests }].map((item) => <div key={item.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-sm text-slate-400">{item.label}</p><p className="mt-2 text-3xl font-bold">{item.value}</p></div>)}
            </div>
            <section className="mb-8 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
              <div className="mb-5 flex items-center gap-2"><Activity className="h-5 w-5 text-cyan-300" /><h3 className="text-xl font-bold">Payment reviews</h3></div>
              <p className="mb-4 text-sm text-slate-400">Verify each transaction on its actual network before approving.</p>
              {orders.length === 0 ? <p className="text-sm text-slate-500">No orders found.</p> : <div className="space-y-3">{orders.map((o) => <article key={o.id} className="rounded-xl border border-white/10 bg-[#0b192b] p-4">
                <div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{o.product_name} · ${Number(o.amount).toFixed(2)}</p><p className="mt-1 text-xs text-slate-400">{o.user_name || "Customer"} · {o.user_email || "No email"}</p><p className="mt-1 text-xs text-slate-500">{o.payment_method.toUpperCase()} · {new Date(o.created_at).toLocaleString()}</p></div><span className="h-fit rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{o.status.toUpperCase()}</span></div>
                <p className="mt-3 break-all rounded-lg bg-black/20 p-3 font-mono text-xs text-slate-300">{o.note || "No transaction reference."}</p>
                {o.status === "pending" && <div className="mt-3 flex flex-wrap gap-2"><button disabled={busyId === o.id} onClick={() => void changeStatus("orders", o.id, "approved")} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-5 w-5" />{busyId === o.id ? "Working…" : "APPROVE PAYMENT"}</button><button disabled={busyId === o.id} onClick={() => void changeStatus("orders", o.id, "rejected")} className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-red-400/40 px-5 py-3 text-sm font-bold text-red-300 disabled:opacity-50"><XCircle className="h-5 w-5" />REJECT PAYMENT</button></div>}
              </article>)}</div>}
            </section>
            <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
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
