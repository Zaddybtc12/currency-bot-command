import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LockKeyhole, RefreshCw, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Database } from "@/integrations/supabase/types";

type AccountRequest = Pick<
  Database["public"]["Tables"]["account_requests"]["Row"],
  "id" | "full_name" | "whatsapp_number" | "broker_name" | "trading_server" |
  "mt5_login_id" | "account_balance" | "status" | "created_at"
>;

const blank = { full_name: "", whatsapp_number: "", broker_name: "", trading_server: "", mt5_login_id: "", account_balance: "" };

export const Route = createFileRoute("/_authenticated/account-management")({
  head: () => ({ meta: [{ title: "Account Management — Forex AI" }, { name: "description", content: "Submit and track a forex account-management request." }] }),
  component: AccountManagementPage,
});

function AccountManagementPage() {
  const { user, profile } = useAuth();
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [form, setForm] = useState({ ...blank, full_name: profile?.full_name ?? "" });
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from("account_requests")
      .select("id,full_name,whatsapp_number,broker_name,trading_server,mt5_login_id,account_balance,status,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (queryError) setError(queryError.message);
    else setRequests((data ?? []) as AccountRequest[]);
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const balance = form.account_balance.trim() ? Number(form.account_balance) : 0;
    if (!Number.isFinite(balance) || balance < 0) {
      setError("Enter a valid account balance.");
      return;
    }
    setSending(true);
    setError("");
    setNotice("");
    const { error: insertError } = await supabase.from("account_requests").insert({
      user_id: user.id,
      full_name: form.full_name.trim(),
      whatsapp_number: form.whatsapp_number.trim(),
      broker_name: form.broker_name.trim(),
      trading_server: form.trading_server.trim(),
      mt5_login_id: form.mt5_login_id.trim(),
      account_balance: balance,
      // The legacy schema requires this column. Keep it empty rather than
      // collecting or storing a customer's MT5 password in plaintext.
      mt5_investor_password: "",
      status: "pending",
    });
    if (insertError) setError(insertError.message);
    else {
      setNotice("Your request has been submitted. Please contact the admin through the official support channel to arrange account management and secure account access.");
      setForm({ ...blank, full_name: profile?.full_name ?? "" });
      await load();
    }
    setSending(false);
  }

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <header><p className="text-sm font-medium text-primary">Personal trading support</p><h1 className="mt-1 text-3xl font-bold sm:text-4xl">Account Management</h1><p className="mt-2 text-sm text-muted-foreground">Submit your broker account details so the team can review your request.</p></header>
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" /><div><p className="font-semibold">Important: contact the admin after submitting this form</p><p className="mt-1 text-muted-foreground">Once you submit your account details, contact the admin through the official support channel to arrange account management and any required access securely. Do not enter your MT5 password, email password or broker security codes in this form.</p></div></div>
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p>}
      <form onSubmit={submit} className="rounded-2xl glass p-5 sm:p-6">
        <h2 className="text-xl font-bold">Submit account details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {([["full_name", "Full name"], ["whatsapp_number", "WhatsApp number"], ["broker_name", "Broker name"], ["trading_server", "Trading server"], ["mt5_login_id", "MT5 account / login ID"], ["account_balance", "Current account balance (USD)"]] as const).map(([key, label]) => <label key={key} className="space-y-2 text-sm"><span>{label}</span><input required={key !== "account_balance"} type={key === "account_balance" ? "number" : "text"} min={key === "account_balance" ? "0" : undefined} step={key === "account_balance" ? "0.01" : undefined} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-3" placeholder={key === "whatsapp_number" ? "+234…" : undefined} /></label>)}
        </div>
        <button type="submit" disabled={sending} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50"><Send className="h-4 w-4" />{sending ? "Submitting…" : "Submit request"}</button>
      </form>
      <section className="rounded-2xl glass p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">My requests</h2><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs"><RefreshCw className="h-3.5 w-3.5" />Refresh</button></div>
        {loading ? <p className="mt-4 text-sm text-muted-foreground">Loading your requests…</p> : requests.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">You have not submitted an account-management request.</p> : <div className="mt-4 space-y-3">{requests.map((request) => <article key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div><p className="font-semibold">{request.broker_name} · {request.mt5_login_id}</p><p className="mt-1 text-xs text-muted-foreground">{request.trading_server} · {new Date(request.created_at).toLocaleString()}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${request.status === "approved" ? "bg-emerald-500/10 text-emerald-400" : request.status === "rejected" ? "bg-red-500/10 text-red-400" : "bg-amber-500/10 text-amber-400"}`}>{request.status.toUpperCase()}</span></article>)}</div>}
      </section>
    </section>
  );
}
