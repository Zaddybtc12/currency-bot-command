import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/news")({
  validateSearch: (s: Record<string, unknown>) => ({ productId: typeof s["productId"] === "string" ? (s["productId"] as string) : undefined }),
  head: () => ({ meta: [{ title: "AI News Center — Forex AI" }, { name: "description", content: "AI News Center on Forex AI." }, { property: "og:title", content: "AI News Center — Forex AI" }, { property: "og:description", content: "AI News Center on Forex AI." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (<div className="rounded-2xl glass p-8"><h1 className="text-2xl font-bold">AI News Center</h1><p className="mt-2 text-sm text-muted-foreground">This page is not finished yet.</p></div>),
});
