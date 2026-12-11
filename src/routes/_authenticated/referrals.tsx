import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, Gift, Users, Share2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type Referral = { id: string; referred_user_id: string; referral_code: string; status: string; cash_reward: number | string; discount_percent: number | string; created_at: string };\ntype Commission = { id: string; order_amount: number | string; commission_amount: number | string; status: string; created_at: string };
export const Route = createFileRoute("/_authenticated/referrals")({ component: ReferralsPage });

function ReferralsPage() {
  const { user, profile } = useAuth();
  const [code, setCode] = useState("");
  const [referrals, setReferrals] = useState<Referral[]>([]);\n  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [cashReward, setCashReward] = useState(10);
  const [discountPercent, setDiscountPercent] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [trackingUnavailable, setTrackingUnavailable] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError("");
    // The referral code is deterministic and matches the database migration backfill.
    // Generate it from the authenticated user ID so copying the link works even before migrations run.
    setCode(user.id.replace(/-/g, "").slice(0, 10).toUpperCase());
    const [referralResult, settingsResult] = await Promise.all([
      (supabase as any).from("referrals").select("id,referred_user_id,referral_code,status,cash_reward,discount_percent,created_at").eq("referrer_user_id", user.id).order("created_at", { ascending: false }),
      (supabase as any).from("referral_settings").select("cash_reward,discount_percent").eq("id", true).maybeSingle(),
    ]);
    setTrackingUnavailable(Boolean(referralResult.error));
    setReferrals((referralResult.data || []) as Referral[]);
    if (settingsResult.data) { setCashReward(Number(settingsResult.data.cash_reward)); setDiscountPercent(Number(settingsResult.data.discount_percent)); }
    if (referralResult.error || settingsResult.error) setError("Your referral link is ready to copy. Referral tracking and reward settings will appear after the database update is applied.");
    setLoading(false);
  }, [user]);
  useEffect(() => { void load(); }, [load]);
  const inviteUrl = code && typeof window !== "undefined" ? window.location.origin + "/register?ref=" + encodeURIComponent(code) : "";
  const copyInvite = async () => {
    if (!inviteUrl) return;
    try { await navigator.clipboard.writeText(inviteUrl); setNotice("Your referral link has been copied."); }
    catch { setNotice("Copy unavailable on this device. Share this link: " + inviteUrl); }
  };
  const shareInvite = async () => {
    if (!inviteUrl) return;
    if (navigator.share) { try { await navigator.share({ title: "Join Financial Elevation Academy", text: "Create your account using my referral link.", url: inviteUrl }); } catch { /* Share sheet dismissed. */ } }
    else await copyInvite();
  };
  const qualified = referrals.filter((r) => r.status === "qualified" || r.status === "rewarded").length;\n  const totalCommission = commissions.reduce((sum, item) => sum + Number(item.commission_amount || 0), 0);\n  const paidCommission = commissions.filter((item) => item.status === "paid").reduce((sum, item) => sum + Number(item.commission_amount || 0), 0);
  return (
    <section className="space-y-6">
      <header><p className="text-sm font-medium text-primary">Invite friends</p><h1 className="text-3xl font-bold">Your referral program</h1><p className="mt-2 text-sm text-muted-foreground">Earn 10% of every approved purchase made by friends you refer, including bot plans and signal plans.</p></header>
      {error && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-500">{error}</p>}
      {notice && <p role="status" className="break-all rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">{notice}</p>}
      <div className="rounded-2xl glass p-5 sm:p-6"><div className="flex items-center gap-2"><Gift className="h-5 w-5 text-primary" /><h2 className="text-lg font-bold">Your personal referral link</h2></div>
        {loading ? <p className="mt-4 text-sm text-muted-foreground">Loading your referral code…</p> : code ? <><p className="mt-4 text-xs text-muted-foreground">YOUR UNIQUE CODE</p><p className="mt-1 text-2xl font-bold tracking-wider">{code}</p><div className="mt-4 break-all rounded-lg border border-border bg-background p-3 text-sm">{inviteUrl}</div><div className="mt-3 flex flex-wrap gap-2"><button onClick={() => void copyInvite()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"><Copy className="h-4 w-4" />Copy link</button><button onClick={() => void shareInvite()} className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-3 text-sm font-semibold"><Share2 className="h-4 w-4" />Share invite</button></div></> : <p className="mt-4 text-sm text-muted-foreground">Your referral code will appear after the referral database update is applied.</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Friends invited</p><p className="mt-2 text-2xl font-bold">{referrals.length}</p></div><div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Total 10% commissions</p><p className="mt-2 text-2xl font-bold">${totalCommission.toFixed(2)}</p></div><div className="rounded-2xl glass p-5"><p className="text-sm text-muted-foreground">Already paid</p><p className="mt-2 text-2xl font-bold">${paidCommission.toFixed(2)}</p><p className="text-xs text-muted-foreground">Unpaid commissions remain pending</p></div></div>
      <div className="rounded-2xl glass p-5 sm:p-6"><h2 className="text-lg font-bold">Purchase commissions</h2><p className="mt-1 text-sm text-muted-foreground">You earn 10% whenever a referred friend makes an approved plan purchase.</p>{commissions.length ? <div className="mt-4 space-y-3">{commissions.map((item) => <article key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-4"><div><p className="font-semibold">${Number(item.order_amount).toFixed(2)} purchase</p><p className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleDateString()} · 10% commission</p></div><div className="text-right"><p className="font-bold">${Number(item.commission_amount).toFixed(2)}</p><span className="text-xs capitalize text-muted-foreground">{item.status}</span></div></article>)}</div> : <p className="mt-4 text-sm text-muted-foreground">No approved referred purchases yet.</p>}</div>\n      <div className="rounded-2xl glass p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Your invited friends</h2><button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold"><RefreshCw className="h-3.5 w-3.5" />Refresh</button></div>
        {trackingUnavailable ? <p className="mt-4 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">Referral tracking will appear here after the database update is applied. Your personal link is already available above.</p> : referrals.length ? <div className="mt-4 space-y-3">{referrals.map((r) => <article key={r.id} className="rounded-xl border border-border p-4"><div className="flex items-center justify-between gap-3"><p className="font-semibold">Referral · {r.referred_user_id.slice(0, 8)}</p><span className="rounded-full bg-primary/10 px-3 py-1 text-xs">{r.status}</span></div><p className="mt-2 text-xs text-muted-foreground">Joined {new Date(r.created_at).toLocaleDateString()} · Reward ${Number(r.cash_reward).toFixed(2)} · Discount {r.discount_percent}%</p></article>)}</div> : <div className="mt-5 rounded-xl border border-dashed border-border p-6 text-center"><Users className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-2 text-sm text-muted-foreground">No friends have registered with your link yet. Share it to get started.</p></div>}
      </div>
    </section>
  );
}
