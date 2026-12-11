import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/notifications")({
  validateSearch: (s: Record<string, unknown>) => ({ productId: typeof s["productId"] === "string" ? (s["productId"] as string) : undefined }),
  head: () => ({ meta: [{ title: "Notifications — Forex AI" }, { name: "description", content: "Notifications on Forex AI." }, { property: "og:title", content: "Notifications — Forex AI" }, { property: "og:description", content: "Notifications on Forex AI." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (<div className="rounded-2xl glass p-8"><h1 className="text-2xl font-bold">Notifications</h1><p className="mt-2 text-sm text-muted-foreground">This page is not finished yet.</p></div>),
});
