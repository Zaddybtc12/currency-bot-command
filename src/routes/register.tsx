import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCard, GoogleButton } from "@/components/app/AuthCard";

export const Route = createFileRoute("/register")({
  head: () => ({ meta: [
    { title: "Create your account — Forex AI" }, { name: "description", content: "Join Forex AI and start trading smarter." },
    { property: "og:title", content: "Create your account — Forex AI" }, { property: "og:description", content: "Join Forex AI and start trading smarter." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Register,
});

function Register() {
  const [f, setF] = useState({ full_name: "", email: "", phone: "", country: "", password: "", confirm: "" });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (f.password.length < 8) return setErr("Password must be at least 8 characters.");
    if (f.password !== f.confirm) return setErr("Passwords do not match.");
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: f.email, password: f.password,
      options: { emailRedirectTo: window.location.origin, data: { full_name: f.full_name, phone: f.phone, country: f.country, referral_code: (new URLSearchParams(window.location.search).get("ref") || "").trim().toUpperCase() } },
    });
    setBusy(false);
    if (error) return setErr(error.message);
    if (!data.session) setSent(true);
  };
  if (sent) return (
    <AuthCard title="Check your email" subtitle={`We sent a confirmation link to ${f.email}.`}>
      <div className="flex flex-col items-center gap-4 text-center"><MailCheck className="h-12 w-12 text-accent" /><p className="text-sm text-muted-foreground">Click the link to activate your account, then log in.</p>
        <Button asChild variant="hero" className="w-full"><Link to="/login" search={{ returnTo: undefined }}>Log in</Link></Button></div>
    </AuthCard>
  );
  const fields: Array<[keyof typeof f, string, string]> = [["full_name", "Full Name", "text"], ["email", "Email", "email"], ["phone", "Phone Number", "tel"], ["country", "Country", "text"], ["password", "Password", "password"], ["confirm", "Confirm Password", "password"]];
  return (
    <AuthCard title="Create your account" subtitle="Join Forex AI and start trading smarter">
      <GoogleButton />
      <form onSubmit={submit} className="space-y-4">
        {err && <p className="rounded-lg bg-destructive/15 p-3 text-sm text-destructive">{err}</p>}
        {fields.map(([k, label, type]) => (
          <div key={k} className="space-y-1.5"><Label htmlFor={k}>{label}</Label><Input id={k} type={type} required value={f[k]} onChange={set(k)} /></div>
        ))}
        <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Create account</Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">Already have an account? <Link to="/login" search={{ returnTo: undefined }} className="text-primary hover:underline">Log in</Link></p>
    </AuthCard>
  );
}
