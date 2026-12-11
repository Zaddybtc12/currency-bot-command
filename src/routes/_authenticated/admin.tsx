import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, RefreshCw, ShieldCheck, XCircle, Users, Gift } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Database } from "@/integrations/supabase/types";

type Order = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "id" | "user_name" | "user_email" | "product_name" | "product_type" |
  "amount" | "payment_method" | "note" | "status" | "created_at"
>;
type AdminProfile = { id: string; full_name: string | null; email: string | null; phone: string | null; is_suspended?: boolean; referral_code?: string | null };
type ReferralRow = { id: string; referrer_user_id: string; referred_user_id: string; referral_code: string; status: string; cash_reward: number | string; discount_percent: number | string };
type ReferralWithdrawal = { id: string; user_id: string; amount: number | string; payout_method: string; payout_details: string; status: string; created_at: string };
type AdminRole = { user_id: string; role: string };
type AccountRequest = Pick<
  Database["public"]["Tables"]["account_requests"]["Row"],
  "id" | "user_id" | "full_name" | "whatsapp_number" | "broker_name" |
  "trading_server" | "mt5_login_id" | "account_balance" | "status" | "created_at"
>;

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin Dashboard — Forex AI" },
      { name: "description", content: "Manage Forex AI payments and account requests." },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRole[]>([]);
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [referralWithdrawals, setReferralWithdrawals] = useState<ReferralWithdrawal[]>([]);
  const [cashReward, setCashReward] = useState("10");
  const [discountPercent, setDiscountPercent] = useState("10");
  const [userSearch, setUserSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [orderResult, requestResult, withdrawalResult] = await Promise.all([
      supabase
        .from("orders")
        .select("id,user_id,user_name,user_email,product_id,product_name,product_type,amount,payment_method,note,status,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      // Never fetch or render the stored MT5 investor password in the admin list.
      supabase
        .from("account_requests")
        .select("id,user_id,full_name,whatsapp_number,broker_name,trading_server,mt5_login_id,account_balance,status,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      (supabase as any).from("referral_withdrawals").select("id,user_id,amount,payout_method,payout_details,status,created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (orderResult.error) {
      setError(orderResult.error.message);
      setLoading(false);
      return;
    }
    if (requestResult.error) {
      setError(requestResult.error.message);
      setLoading(false);
      return;
    }
    setOrders((orderResult.data ?? []) as Order[]);
    setRequests((requestResult.data ?? []) as AccountRequest[]);
    setReferralWithdrawals((withdrawalResult.data ?? []) as ReferralWithdrawal[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!authLoading && isAdmin) void load();
    else if (!authLoading) setLoading(false);
  }, [authLoading, isAdmin, load]);

  async function toggleSuspension(profile: AdminProfile) {
    if (adminRoles.some((r) => r.user_id === profile.id && r.role === "admin")) { setError("Admin accounts cannot be suspended."); return; }
    setBusy(profile.id); setError(""); setNotice("");
    const next = !profile.is_suspended;
    const { error: e } = await (supabase as any).from("profiles").update({ is_suspended: next }).eq("id", profile.id);
    if (e) setError(e.message); else { setNotice(next ? "User suspended." : "User reactivated."); await load(); }
    setBusy(null);
  }
  async function saveReferralSettings() {
    const cash = Number(cashReward); const discount = Number(discountPercent);
    if (!Number.isFinite(cash) || cash < 0 || !Number.isFinite(discount) || discount < 0 || discount > 100) { setError("Enter a valid reward and discount (0–100%)."); return; }
    setBusy("referral-settings"); setError("");
    const { error: e } = await (supabase as any).from("referral_settings").upsert({ id: true, cash_reward: cash, discount_percent: discount, updated_at: new Date().toISOString() });
    if (e) setError(e.message); else setNotice("Referral settings saved.");
    setBusy(null);
  }

  async function updateOrder(id: string, status: "approved" | "rejected") {
    setBusy(id);
    setError("");
    setNotice("");
    const { error: updateError } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", id);
    if (updateError) setError(updateError.message);
    else {
      setNotice(`Payment ${status}.`);
      await load();
    }
    setBusy(null);
  }

  async function updateReferralWithdrawal(id: string) {
    setBusy(id); setError(""); setNotice("");
    const paidAt = new Date().toISOString();
    const { error: updateError } = await (supabase as any).from("referral_withdrawals").update({ status: "paid", reviewed_at: paidAt, paid_at: paidAt }).eq("id", id).eq("status", "pending");
    if (updateError) setError(updateError.message);
    else { setNotice("Referral withdrawal marked as paid."); await load(); }
    setBusy(null);
  }

  async function updateRequest(id: string, status: "approved" | "rejected") {
    setBusy(id);
    setError("");
    setNotice("");
    const { error: updateError } = await supabase
      .from("account_requests")
      .update({ status })
      .eq("id", id);
    if (updateError) setError(updateError.message);
    else {
      setNotice(`Account request ${status}.`);
      await load();
    }
    setBusy(null);
  }

  if (authLoading || loading) {
    return <div className="rounded-2xl glass p-8 text-sm text-muted-foreground">Loading admin dashboard…</div>;
  }

  if (!isAdmin) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl glass p-8 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="mt-4 text-2xl font-bold">Administrator access required</h1>
        <p className="mt-2 text-sm text-muted-foreground">This area is restricted to authorized Forex AI administrators.</p>
      </section>
    );
  }

  const pendingOrders = orders.filter((item) => item.status === "pending").length;
  const pendingRequests = requests.filter((item) => item.status === "pending").length;
  const approvedOrders = orders.filter((item) => item.status === "approved");
  const rejectedOrders = orders.filter((item) => item.status === "rejected");
  const totalApproved = approvedOrders.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalPending = orders.filter((item) => item.status === "pending").reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const visibleOrders = orders.filter((item) => { const q = search.trim().toLowerCase(); return (statusFilter === "all" || item.status === statusFilter) && (!q || [item.user_name,item.user_email,item.product_name,item.product_id,item.payment_method,item.status,item.note,item.user_id].some((value) => String(value || "").toLowerCase().includes(q))); });

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Control panel</p>
          <h1 className="text-3xl font-bold">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">Review customer payments and account-management requests.</p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </header>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-400">{notice}</div>}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Total orders</p><p className="mt-2 text-3xl font-bold">{orders.length}</p></div>
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Payments awaiting review</p><p className="mt-2 text-3xl font-bold">{pendingOrders}</p></div>
        <div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Account requests awaiting review</p><p className="mt-2 text-3xl font-bold">{pendingRequests}</p></div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Approved orders</p><p className="mt-2 text-2xl font-bold text-emerald-400">{approvedOrders.length}</p><p className="text-xs text-muted-foreground">${totalApproved.toFixed(2)} total</p></div><div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Rejected orders</p><p className="mt-2 text-2xl font-bold text-red-400">{rejectedOrders.length}</p></div><div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Pending payment value</p><p className="mt-2 text-2xl font-bold">${totalPending.toFixed(2)}</p></div><div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Loaded orders</p><p className="mt-2 text-2xl font-bold">{orders.length}</p></div></div>
      <div className="rounded-2xl glass p-5 sm:p-6">
      <section id="admin-users" className="scroll-mt-24 rounded-2xl glass p-5 sm:p-6">
        <div className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Users, suspension and reactivation</h2></div>
        <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name, email or phone" className="mt-4 w-full rounded-lg border border-border bg-background px-3 py-3 text-sm" />
        <div className="mt-4 space-y-3">{profiles.filter((p) => [p.full_name,p.email,p.phone].some((v) => String(v || "").toLowerCase().includes(userSearch.toLowerCase()))).map((p) => { const isAdminUser = adminRoles.some((r) => r.user_id === p.id && r.role === "admin"); return <article key={p.id} className="rounded-xl border border-border p-4"><p className="font-semibold">{p.full_name || "Name not provided"}</p><p className="text-sm text-primary">{p.email || "No email"}</p><p className="text-xs text-muted-foreground">Phone: {p.phone || "Not provided"} · Referral code: {p.referral_code || "Pending"}</p><div className="mt-2 flex items-center gap-2"><span>{p.is_suspended ? "SUSPENDED" : "ACTIVE"}</span>{!isAdminUser && <button type="button" disabled={busy === p.id} onClick={() => void toggleSuspension(p)} className="rounded-lg border border-border px-3 py-2 text-xs font-bold">{busy === p.id ? "Working…" : p.is_suspended ? "REACTIVATE" : "SUSPEND"}</button>}</div></article>; })}{profiles.length === 0 && <p className="text-sm text-muted-foreground">User records will appear after the database migration is applied.</p>}</div>
      </section>
      <section id="referral-withdrawals" className="scroll-mt-24 rounded-2xl glass p-5 sm:p-6">
        <h2 className="text-xl font-bold">Referral withdrawal requests</h2>
        <p className="mt-1 text-sm text-muted-foreground">Review payout details. Send the payment first, then mark the request as paid so the user sees the updated status.</p>
        <div className="mt-4 space-y-3">
          {referralWithdrawals.map((item) => <article key={item.id} className="rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">${Number(item.amount).toFixed(2)} withdrawal</p><p className="text-xs text-muted-foreground">User: {profiles.find((p) => p.id === item.user_id)?.email || item.user_id}</p><p className="mt-1 text-xs text-muted-foreground">{item.payout_method} · {new Date(item.created_at).toLocaleString()}</p><p className="mt-2 break-all rounded-lg bg-background/50 p-3 text-xs">Payout details: {item.payout_details}</p></div><span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold">{item.status.toUpperCase()}</span></div>
            {item.status === "pending" && <button type="button" disabled={busy === item.id} onClick={() => void updateReferralWithdrawal(item.id)} className="mt-3 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy === item.id ? "Updating…" : "Approve & mark as paid"}</button>}
          </article>)}
          {referralWithdrawals.length === 0 && <p className="text-sm text-muted-foreground">No referral withdrawal requests yet.</p>}
        </div>
      </section>
      <section id="referral-program" className="scroll-mt-24 rounded-2xl glass p-5 sm:p-6">
        <div className="flex items-center gap-2"><Gift className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Referral program</h2></div>
        <p className="mt-1 text-sm text-muted-foreground">Configure cash rewards and subscription discounts.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">Cash reward (USD)<input type="number" min="0" step="0.01" value={cashReward} onChange={(e) => setCashReward(e.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-3" /></label><label className="text-sm">Subscription discount (%)<input type="number" min="0" max="100" step="0.1" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-3" /></label></div>
        <button type="button" disabled={busy === "referral-settings"} onClick={() => void saveReferralSettings()} className="mt-3 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">{busy === "referral-settings" ? "Saving…" : "Save referral settings"}</button>
        <h3 className="mt-6 font-semibold">Referral registrations ({referrals.length})</h3><div className="mt-3 space-y-2">{referrals.map((ref) => <article key={ref.id} className="rounded-xl border border-border p-3"><p className="font-mono text-sm">{ref.referral_code}</p><p className="text-xs text-muted-foreground">Referrer: {profiles.find((p) => p.id === ref.referrer_user_id)?.email || ref.referrer_user_id} · Referred: {profiles.find((p) => p.id === ref.referred_user_id)?.email || ref.referred_user_id}</p><p className="text-xs">Status: {ref.status} · Cash reward: {ref.cash_reward} · Discount: {ref.discount_percent}%</p></article>)}{referrals.length === 0 && <p className="text-sm text-muted-foreground">No referral registrations yet.</p>}</div>
      </section>
        <h2 className="text-xl font-bold">Payment orders</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer, email, product, reference or user ID" className="w-full rounded-lg border border-border bg-background px-3 py-3 text-sm" /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-border bg-background px-3 py-3 text-sm"><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>
        <p className="mt-1 text-sm text-muted-foreground">Approve only after independently confirming the transaction on the correct blockchain/network.</p>
        {orders.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">No payment orders found.</p> : (
          <div className="mt-4 space-y-3">
            {visibleOrders.map((order) => (
              <article key={order.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{order.product_name} · ${Number(order.amount).toFixed(2)}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{order.user_name || "Customer"} · {order.user_email}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{order.payment_method.toUpperCase()} · Submitted {new Date(order.created_at).toLocaleString()}</p><p className="mt-1 text-xs text-muted-foreground">Product ID: {order.product_id} · Customer ID: {order.user_id || "Not linked"}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${order.status === "approved" ? "bg-emerald-500/10 text-emerald-400" : order.status === "rejected" ? "bg-red-500/10 text-red-400" : "bg-amber-500/10 text-amber-400"}`}>{order.status.toUpperCase()}</span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2"><div className="rounded-lg bg-background/50 p-3"><p className="text-[11px] font-semibold uppercase text-muted-foreground">Transaction reference / payment note</p><p className="mt-2 break-all font-mono text-xs">{order.note || "No transaction reference supplied."}</p></div><div className="rounded-lg bg-background/50 p-3"><p className="text-[11px] font-semibold uppercase text-muted-foreground">Order details</p><p className="mt-2 text-xs">Product: {order.product_name}</p><p className="mt-1 text-xs">Payment method: {order.payment_method.toUpperCase()}</p><p className="mt-1 break-all text-xs">Order ID: {order.id}</p></div></div>
                {order.status === "pending" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy === order.id} onClick={() => void updateOrder(order.id, "approved")} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 className="h-5 w-5" />{busy === order.id ? "Processing…" : "APPROVE PAYMENT"}</button>
                    <button type="button" disabled={busy === order.id} onClick={() => void updateOrder(order.id, "rejected")} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-red-500/50 px-5 py-3 text-sm font-bold text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"><XCircle className="h-5 w-5" />{busy === order.id ? "Processing…" : "REJECT PAYMENT"}</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl glass p-5 sm:p-6">
        <h2 className="text-xl font-bold">Account-management requests</h2>
        <p className="mt-1 text-sm text-muted-foreground">Customer account details are shown without exposing the stored investor password.</p>
        {requests.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">No account requests found.</p> : (
          <div className="mt-4 space-y-3">
            {requests.map((request) => (
              <article key={request.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{request.full_name} · {request.broker_name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">WhatsApp: {request.whatsapp_number}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Server: {request.trading_server} · Login: {request.mt5_login_id}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Balance: ${Number(request.account_balance).toFixed(2)} · {new Date(request.created_at).toLocaleString()}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${request.status === "approved" ? "bg-emerald-500/10 text-emerald-400" : request.status === "rejected" ? "bg-red-500/10 text-red-400" : "bg-amber-500/10 text-amber-400"}`}>{request.status.toUpperCase()}</span>
                </div>
                {request.status === "pending" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy === request.id} onClick={() => void updateRequest(request.id, "approved")} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><CheckCircle2 className="h-4 w-4" />Approve request</button>
                    <button type="button" disabled={busy === request.id} onClick={() => void updateRequest(request.id, "rejected")} className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 px-3 py-2 text-xs font-semibold text-red-400 disabled:opacity-50"><XCircle className="h-4 w-4" />Reject</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
