import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Bot, Brain, GraduationCap, House, LogOut, Newspaper, Send, Shield, User, Zap, LineChart, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { NotificationBell } from "./NotificationBell";
import { MarketTicker, SeasonalGreeting } from "./MarketTicker";

const NAV = [
  { label: "Home", path: "/", icon: House },
  { label: "Bots", path: "/bots", icon: Bot },
  { label: "Signals", path: "/signals", icon: LineChart },
  { label: "Mentorship", path: "/mentorship", icon: GraduationCap },
  { label: "News", path: "/news", icon: Newspaper },
  { label: "Live AI", path: "/live-predictions", icon: Brain },
  { label: "Account", path: "/account-management", icon: User },
] as const;
const ADMIN = [
  { label: "Admin", mobile: "Admin", path: "/admin", icon: Shield },
  { label: "Broadcast", mobile: "Broadcast", path: "/signal-broadcast", icon: Send },
  { label: "Predictions", mobile: "Predict", path: "/manual-prediction", icon: Zap },
] as const;

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, profile, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const onLogout = async () => { await logout(); navigate({ to: "/login", search: { returnTo: undefined } }); };
  const active = (p: string) => pathname === p;

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar p-4 lg:flex">
        <Link to="/" className="mb-8 flex items-center gap-2.5 px-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-primary font-bold text-primary-foreground">F</span>
          <span className="text-sm font-bold text-gradient sm:text-base">Financial Elevation Academy</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {NAV.map((n) => (
            <Link key={n.path} to={n.path} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${active(n.path) ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"}`}>
              <n.icon style={{ width: 18, height: 18 }} />{n.label}
            </Link>
          ))}
          {isAdmin && ADMIN.map((n) => (
            <Link key={n.path} to={n.path} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${active(n.path) ? (n.path === "/admin" ? "bg-accent/15 text-accent" : "bg-primary/15 text-primary") : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"}`}>
              <n.icon style={{ width: 18, height: 18 }} />{n.label}
            </Link>
          ))}
        </nav>
        <button onClick={toggleTheme} aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"} className="mb-4 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground">
          {theme === "light" ? <Moon style={{ width: 18, height: 18 }} /> : <Sun style={{ width: 18, height: 18 }} />}
          {theme === "light" ? "Dark theme" : "Light theme"}
        </button>
        <div className="border-t border-sidebar-border pt-4">
          <div className="mb-3 flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{profile?.full_name || user?.email}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <NotificationBell />
          </div>
          <button onClick={onLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary/60 hover:text-destructive">
            <LogOut style={{ width: 18, height: 18 }} /> Logout
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/80 px-4 py-3 backdrop-blur lg:hidden">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary text-sm font-bold text-primary-foreground">F</span>
            <span className="font-bold text-gradient">Financial Elevation Academy</span>
          </Link>
          <div className="flex items-center gap-2">
            <button onClick={toggleTheme} aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"} className="flex h-9 w-9 items-center justify-center rounded-lg glass text-muted-foreground" title={theme === "light" ? "Dark theme" : "Light theme"}>
              {theme === "light" ? <Moon style={{ width: 18, height: 18 }} /> : <Sun style={{ width: 18, height: 18 }} />}
            </button>
            <NotificationBell />
            <button onClick={onLogout} aria-label="Logout" className="flex h-9 w-9 items-center justify-center rounded-lg glass text-muted-foreground"><LogOut style={{ width: 18, height: 18 }} /></button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-10"><SeasonalGreeting /><MarketTicker />{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 backdrop-blur lg:hidden">
        <div className="flex gap-1 overflow-x-auto px-2 py-2">
          {NAV.map((n) => (
            <Link key={n.path} to={n.path} className={`flex shrink-0 flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 transition-colors ${active(n.path) ? "text-primary" : "text-muted-foreground"}`}>
              <n.icon style={{ width: 20, height: 20 }} /><span className="text-[10px] font-medium">{n.label}</span>
            </Link>
          ))}
          {isAdmin && ADMIN.map((n) => (
            <Link key={n.path} to={n.path} className={`flex shrink-0 flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 transition-colors ${active(n.path) ? (n.path === "/admin" ? "text-accent" : "text-primary") : "text-muted-foreground"}`}>
              <n.icon style={{ width: 20, height: 20 }} /><span className="text-[10px] font-medium">{n.mobile}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function PageHeader({ badge, icon: Icon, title, subtitle, tone = "primary" }: { badge: string; icon: React.ComponentType<{ className?: string }>; title: string; subtitle: string; tone?: "primary" | "accent" | "violet" }) {
  const toneCls = tone === "accent" ? "text-accent" : tone === "violet" ? "text-violet" : "text-primary";
  return (
    <div className="mb-6">
      <div className={`mb-3 inline-flex items-center gap-2 rounded-full glass px-3 py-1.5 text-xs font-medium ${toneCls}`}><Icon className="h-3.5 w-3.5" /> {badge}</div>
      <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
      <p className="mt-2 text-muted-foreground">{subtitle}</p>
    </div>
  );
}
