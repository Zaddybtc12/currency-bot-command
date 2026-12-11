import { useState } from "react";
import { Check, DollarSign, Shield } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Product } from "@/lib/catalog";

export function AdminPriceEditor({ items, prices, title = "Admin — Edit bot prices" }: { items: Product[]; prices: Record<string, number>; title?: string }) {
  const qc = useQueryClient();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const save = async (p: Product) => {
    const n = Number(vals[p.id] ?? prices[p.id] ?? p.price);
    if (!Number.isFinite(n) || n <= 0) return setErr("Enter a valid price greater than 0");
    setErr(""); setSaving(p.id);
    const { error } = await supabase.from("products").update({ price: n, updated_at: new Date().toISOString() }).eq("product_id", p.id);
    setSaving(null);
    if (error) return setErr(error.message);
    await qc.invalidateQueries({ queryKey: ["products"] });
    setSaved(p.id); setTimeout(() => setSaved(null), 1500);
  };
  return (
    <div className="mb-6 rounded-2xl border border-accent/30 bg-accent/5 p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-accent"><Shield className="h-4 w-4" />{title}</div>
      <div className="grid gap-3 sm:grid-cols-3">
        {items.map((p) => (
          <div key={p.id} className="rounded-xl glass p-3">
            <p className="mb-2 text-sm font-medium">{p.name}</p>
            <div className="flex items-center gap-2">
              <div className="relative flex-1"><DollarSign className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input type="number" min="1" className="pl-7" value={vals[p.id] ?? String(prices[p.id] ?? p.price)} onChange={(e) => setVals({ ...vals, [p.id]: e.target.value })} aria-label={`${p.name} price`} /></div>
              <Button size="sm" disabled={saving === p.id} onClick={() => save(p)}>{saving === p.id ? "..." : saved === p.id ? <Check /> : "Save"}</Button>
            </div>
          </div>
        ))}
      </div>
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      <p className="mt-2 text-xs text-muted-foreground">Only admins can change prices. Updates show instantly to everyone.</p>
    </div>
  );
}
