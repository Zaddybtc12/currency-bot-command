import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCard } from "@/components/app/AuthCard";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Set a new password — Forex AI" }, { name: "description", content: "Choose a new password for your Forex AI account." },
    { property: "og:title", content: "Set a new password — Forex AI" }, { property: "og:description", content: "Choose a new password for your Forex AI account." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Reset,
});
function Reset() {
  const navigate = useNavigate();
  const [pw, setPw] = useState(""); const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (pw.length < 8) return setErr("Password must be at least 8 characters.");
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setErr(error.message || "Failed to reset password");
    navigate({ to: "/bots" });
  };
  return (
    <AuthCard title="Set a new password" subtitle="Enter your new password below">
      <form onSubmit={submit} className="space-y-4">
        {err && <p className="rounded-lg bg-destructive/15 p-3 text-sm text-destructive">{err}</p>}
        <div className="space-y-1.5"><Label htmlFor="pw">New password</Label><Input id="pw" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <Button type="submit" variant="hero" size="xl" className="w-full">Update password</Button>
      </form>
    </AuthCard>
  );
}
