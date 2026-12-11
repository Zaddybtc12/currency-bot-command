import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCard, GoogleButton } from "@/components/app/AuthCard";
import { useAuth } from "@/hooks/useAuth";

const safePath = (p?: string) => (p && p.startsWith("/") && !p.startsWith("//") ? p : "/bots");

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>) => ({ returnTo: typeof s["returnTo"] === "string" ? (s["returnTo"] as string) : undefined }),
  head: () => ({ meta: [
    { title: "Log in — Forex AI" }, { name: "description", content: "Log in to your Forex AI account." },
    { property: "og:title", content: "Log in — Forex AI" }, { property: "og:description", content: "Log in to your Forex AI account." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Login,
});

function Login() {
  const { returnTo } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) navigate({ to: safePath(returnTo) }); }, [user, returnTo, navigate]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setErr(error.message);
  };
  return (
    <AuthCard title="Welcome back" subtitle="Log in to your Forex AI account">
      <GoogleButton />
      <form onSubmit={submit} className="space-y-4">
        {err && <p className="rounded-lg bg-destructive/15 p-3 text-sm text-destructive">{err}</p>}
        <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between"><Label htmlFor="password">Password</Label><Link to="/forgot-password" className="text-xs text-primary hover:underline">Forgot password?</Link></div>
          <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Log in</Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">Don't have an account? <Link to="/register" className="text-primary hover:underline">Register with email and password</Link></p>
    </AuthCard>
  );
}
