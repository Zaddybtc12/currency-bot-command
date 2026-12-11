
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Copy, Loader2, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PAYMENT_METHODS, findProduct } from "@/lib/catalog";
import { usePrices } from "@/hooks/useStore";

export const Route = createFileRoute("/_authenticated/payment")({
  validateSearch: (s: Record<string, unknown>) => ({
    productId: typeof s.productId === "string" ? s.productId : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Payment — Forex AI" },
      { name: "description", content: "Complete your Forex AI plan payment." },
    ],
  }),
  component: PaymentPage,
});

function PaymentPage() {
  const { productId } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: prices = {} } = usePrices();
  const product = productId ? findProduct(productId) : undefined;
  const amount = product ? (prices[product.id] ?? product.price) : 0;
  const methods = PAYMENT_METHODS.filter(
    (m) => m.id === "usdt" || m.id === "btc"
  );

  const [methodId, setMethodId] = useState("usdt");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const method = methods.find((m) => m.id === methodId) ?? methods[0];

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(method.copyValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Copy is unavailable. Press and hold the wallet address to copy it.");
    }
  }

  async function submit() {
    if (!product || !reference.trim()) return;

    setBusy(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error("Please sign in again.");

      const { error: insertError } = await supabase.from("orders").insert({
        user_id: user.id,
        product_id: product.id,
        product_name: product.name,
        product_type: product.type,
        amount,
        payment_method: method.id,
        note: reference.trim(),
        status: "pending",
      });

      if (insertError) throw insertError;
      await queryClient.invalidateQueries({ queryKey: ["orders", "mine", user.id] });
      setDone(true);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Payment submission failed. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  if (!product) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl glass p-6">
        <h1 className="text-2xl font-bold">Choose a plan first</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a plan before continuing to payment.
        </p>
        <button
          className="mt-5 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground"
          onClick={() => navigate({ to: "/bots" })}
        >
          View plans
        </button>
      </section>
    );
  }

  if (done) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl glass p-6 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h1 className="mt-4 text-2xl font-bold">Payment submitted</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your {product.name} order is pending administrator verification.
          Your plan will activate only after the payment is confirmed.
        </p>
        <div className="mt-5 rounded-xl border border-border p-4 text-left text-sm">
          <p>Amount: ${amount.toFixed(2)} USD</p>
          <p className="mt-1 break-all">Reference: {reference.trim()}</p>
          <p className="mt-1">Status: Pending review</p>
        </div>
        <button
          className="mt-5 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground"
          onClick={() =>
            navigate({
              to:
                product.type === "bot"
                  ? "/bots"
                  : product.type === "signal"
                    ? "/signals"
                    : "/mentorship",
            })
          }
        >
          Return to your dashboard
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="text-sm font-medium text-primary">
          Manual crypto payment
        </p>
        <h1 className="mt-1 text-3xl font-bold">Complete your payment</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Send the amount shown, then submit your transaction hash for review.
        </p>
      </header>

      <div className="rounded-2xl glass p-5">
        <p className="text-sm text-muted-foreground">Selected plan</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{product.name}</h2>
          <p className="text-2xl font-bold">
            ${amount.toFixed(2)}{" "}
            <span className="text-sm text-muted-foreground">USD</span>
          </p>
        </div>
      </div>

      <div className="rounded-2xl glass p-5">
        <h2 className="text-lg font-semibold">1. Choose payment method</h2>

        <div className="mt-4 grid grid-cols-2 gap-3">
          {methods.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMethodId(m.id)}
              className={`rounded-xl border p-4 text-left ${
                methodId === m.id
                  ? "border-primary bg-primary/10"
                  : "border-border"
              }`}
            >
              <Wallet className="mb-2 h-5 w-5" />
              <span className="block font-semibold">{m.short}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {m.network}
              </span>
            </button>
          ))}
        </div>

        <h2 className="mt-6 text-lg font-semibold">
          2. Send payment to this wallet
        </h2>

        <div className="mt-3 rounded-xl border border-border p-4">
          <p className="text-xs text-muted-foreground">
            {method.network} wallet address
          </p>
          <p className="mt-2 break-all font-mono text-sm">
            {method.display}
          </p>
          <button
            type="button"
            onClick={copyAddress}
            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
          >
            <Copy className="h-4 w-4" />
            {copied ? "Copied" : "Copy address"}
          </button>
          {method.warning && (
            <p className="mt-3 text-xs text-amber-500">{method.warning}</p>
          )}
        </div>

        <p className="mt-3 text-sm text-muted-foreground">
          Send exactly ${amount.toFixed(2)} USD worth of{" "}
          {method.id === "btc" ? "BTC" : "USDT"}. Check the network carefully
          before sending.
        </p>
      </div>

      <div className="rounded-2xl glass p-5">
        <h2 className="text-lg font-semibold">
          3. Submit transaction reference
        </h2>

        <label
          htmlFor="payment-reference"
          className="mt-4 block text-sm font-medium"
        >
          Transaction ID / Hash
        </label>

        <textarea
          id="payment-reference"
          rows={3}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="Paste your transaction hash here"
          className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"
        />

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-500">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={busy || !reference.trim()}
          onClick={submit}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting…
            </>
          ) : (
            "Submit payment for verification"
          )}
        </button>

        <p className="mt-3 text-xs text-muted-foreground">
          Submitting a reference does not activate your plan. Access is granted
          only after an administrator verifies the payment.
        </p>
      </div>
    </section>
  );
}
