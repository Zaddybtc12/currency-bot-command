import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
interface AuthState { session: Session | null; user: User | null; profile: Profile | null; isAdmin: boolean; loading: boolean; refresh: () => Promise<void>; logout: () => Promise<void> }
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async (s: Session | null) => {
    setSession(s);
    if (!s) {
      setProfile(null);
      setIsAdmin(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: p }, { data: r }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", s.user.id),
      ]);
      setProfile(p ?? null);
      setIsAdmin(!!r?.some((x) => x.role === "admin"));
    } catch (error) {
      // A temporary profile/role lookup failure must not crash protected pages.
      console.error("Could not load the signed-in user's profile and role.", error);
      setProfile(null);
      setIsAdmin(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      // Defer Supabase profile queries until the auth callback releases its lock.
      setTimeout(() => { if (active) void load(s); }, 0);
    });
    supabase.auth.getSession()
      .then(({ data }) => { if (active) return load(data.session); })
      .catch((error) => {
        console.error("Could not restore the saved sign-in session.", error);
        if (active) {
          setSession(null);
          setProfile(null);
          setIsAdmin(false);
          setLoading(false);
        }
      });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <Ctx.Provider value={{
      session, user: session?.user ?? null, profile, isAdmin, loading,
      refresh: async () => {
        try {
          const { data } = await supabase.auth.getSession();
          await load(data.session);
        } catch (error) {
          console.error("Could not refresh the signed-in session.", error);
          setLoading(false);
        }
      },
      logout: async () => { await supabase.auth.signOut(); },
    }}>{children}</Ctx.Provider>
  );
}
export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
