import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCard } from "@/components/app/AuthCard";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [
    { title: "Reset password — Forex AI" }, { name: "description", content: "Reset your Forex AI password." },
    { property: "og:title", content: "Reset password — Forex AI" }, { property: "og:description", content: "Reset your Forex AI password." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Forgot,
});
function Forgot() {
  const [email, setEmail] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false); setDone(true);
  };
  return (
    <AuthCard title="Forgot password?" subtitle="Enter your email and we'll send you a reset link">
      {done ? <p className="text-sm text-muted-foreground">If an account exists with that email, you'll receive a password reset link shortly.</p> : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy}>Send reset link</Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm"><Link to="/login" search={{ returnTo: undefined }} className="text-primary hover:underline">Back to log in</Link></p>
    </AuthCard>
  );
}
