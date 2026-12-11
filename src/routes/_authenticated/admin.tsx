import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>) => ({ productId: typeof s["productId"] === "string" ? (s["productId"] as string) : undefined }),
  head: () => ({ meta: [{ title: "Admin Dashboard — Forex AI" }, { name: "description", content: "Admin Dashboard on Forex AI." }, { property: "og:title", content: "Admin Dashboard — Forex AI" }, { property: "og:description", content: "Admin Dashboard on Forex AI." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (<div className="rounded-2xl glass p-8"><h1 className="text-2xl font-bold">Admin Dashboard</h1><p className="mt-2 text-sm text-muted-foreground">This page is not finished yet.</p></div>),
});
