import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bell, CheckCheck, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Database } from "@/integrations/supabase/types";

type Notification = Database["public"]["Tables"]["notifications"]["Row"];

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — Forex AI" },
      { name: "description", content: "Your Forex AI account notifications." },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (queryError) setError(queryError.message);
    else setItems((data ?? []) as Notification[]);
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  async function markRead(id: string) {
    if (!user) return;
    setBusy(id);
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read: true })
      .eq("id", id)
      .eq("user_id", user.id);
    if (updateError) setError(updateError.message);
    else setItems((current) => current.map((item) => item.id === id ? { ...item, read: true } : item));
    setBusy(null);
  }

  async function markAllRead() {
    if (!user) return;
    setBusy("all");
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read: true })
      .eq("user_id", user.id)
      .eq("read", false);
    if (updateError) setError(updateError.message);
    else setItems((current) => current.map((item) => ({ ...item, read: true })));
    setBusy(null);
  }

  async function remove(id: string) {
    if (!user) return;
    setBusy(id);
    const { error: deleteError } = await supabase
      .from("notifications")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);
    if (deleteError) setError(deleteError.message);
    else setItems((current) => current.filter((item) => item.id !== id));
    setBusy(null);
  }

  const unread = items.filter((item) => !item.read).length;

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Your account</p>
          <h1 className="text-3xl font-bold">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">{unread} unread notification{unread === 1 ? "" : "s"}.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary"><RefreshCw className="h-4 w-4" />Refresh</button>
          <button type="button" onClick={() => void markAllRead()} disabled={unread === 0 || busy === "all"} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"><CheckCheck className="h-4 w-4" />Mark all read</button>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      <div className="rounded-2xl glass p-4 sm:p-6">
        {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading notifications…</p> :
          items.length === 0 ? (
            <div className="py-12 text-center">
              <Bell className="mx-auto h-10 w-10 text-muted-foreground" />
              <h2 className="mt-3 font-semibold">You're all caught up</h2>
              <p className="mt-1 text-sm text-muted-foreground">Payment updates, account updates and new signals will appear here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <article key={item.id} className={`rounded-xl border p-4 ${item.read ? "border-border bg-background/30" : "border-primary/30 bg-primary/5"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold">{item.title}</h2>
                        {!item.read && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">New</span>}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.body}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString()}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {!item.read && <button type="button" aria-label="Mark as read" title="Mark as read" disabled={busy === item.id} onClick={() => void markRead(item.id)} className="rounded-lg p-2 text-primary hover:bg-primary/10 disabled:opacity-50"><CheckCheck className="h-4 w-4" /></button>}
                      <button type="button" aria-label="Delete notification" title="Delete notification" disabled={busy === item.id} onClick={() => void remove(item.id)} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
      </div>
    </section>
  );
}
