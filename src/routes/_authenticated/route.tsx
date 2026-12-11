import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/app/AppLayout";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // This route runs in the browser. Read the persisted session locally instead
    // of making a network request to Auth on every protected-page navigation.
    // A transient Auth API outage should not crash the entire route tree.
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session?.user) {
        throw redirect({ to: "/login", search: { returnTo: location.href } });
      }
    } catch (error) {
      if (error && typeof error === "object" && "isRedirect" in error) throw error;
      throw redirect({ to: "/login", search: { returnTo: location.href } });
    }
  },
  component: () => <AppLayout><Outlet /></AppLayout>,
});
