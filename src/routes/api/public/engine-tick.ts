import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Scheduled engine pass for all running bots (protected by the cron secret).
export const Route = createFileRoute("/api/public/engine-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { tickBots } = await import("@/server/engine.server");
        const { data: bots } = await supabaseAdmin.from("bots").select("*").eq("status", "running").limit(200);
        const ticked = await tickBots(supabaseAdmin, bots ?? []);
        return Response.json({ ticked });
      },
    },
  },
});
