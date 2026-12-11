import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Bot, Brain, Calculator, ChevronDown, GraduationCap, LineChart, LogIn, Radar, Shield, Sparkles, Target, TrendingUp, Users, Zap, Activity, Newspaper, Wallet, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CandleBackground } from "@/components/app/CandleBackground";
import { SocialButtons } from "@/components/app/SocialIcons";
import { Logo } from "@/components/app/Logo";
import { useAuth } from "@/hooks/useAuth";
import { MarketTicker, SeasonalGreeting } from "@/components/app/MarketTicker";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Financial Elevation Academy — Elevate Your Financial Future." },
      { name: "description", content: "Real-time AI market predictions, Forex signals, trading bots and account management." },
      { property: "og:title", content: "Financial Elevation Academy — Elevate Your Financial Future." },
      { property: "og:description", content: "Real-time AI market predictions, Forex signals, trading bots and account management." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STATS = [
  { value: 24, suffix: "/7", label: "AI Market Scanning" },
  { value: 95, suffix: "%", label: "Prediction Accuracy" },
  { value: 5000, suffix: "+", label: "Active Traders" },
  { value: 50, suffix: "+", label: "Countries Served" },
];
const FEATURES = [
  { title: "AI News Predictions", desc: "Real-time predictions for major economic events", to: "/news", icon: Newspaper, cls: "bg-primary/15 text-primary" },
  { title: "AI Trading Bots", desc: "Automated bots that trade 24/7", to: "/bots", icon: Bot, cls: "bg-accent/15 text-accent" },
  { title: "Forex Signals", desc: "High-probability VIP signals daily", to: "/signals", icon: LineChart, cls: "bg-violet/15 text-violet" },
  { title: "Account Management", desc: "50/50 profit-sharing managed accounts", to: "/account-management", icon: Wallet, cls: "bg-amber/15 text-amber" },
  { title: "Mentorship", desc: "1-on-1 coaching from pro traders", to: "/mentorship", icon: GraduationCap, cls: "bg-success/15 text-success" },
  { title: "Risk Calculator", desc: "Calculate position size & risk-reward", to: "/risk-calculator", icon: Calculator, cls: "bg-primary/15 text-primary" },
] as const;
const WHY = [
  { t: "AI Scans Markets 24/7", d: "Our AI never sleeps, constantly analyzing global markets for opportunities.", icon: Radar },
  { t: "Live News Predictions", d: "Get AI-driven predictions before major economic events move the markets.", icon: Zap },
  { t: "High-Probability Signals", d: "Expertly analyzed forex signals with strict risk-reward ratios.", icon: Target },
  { t: "Automated Trading Bots", d: "Let AI bots execute trades automatically based on proven strategies.", icon: Bot },
  { t: "Beginner-Friendly Trading", d: "Easy-to-use platform with mentorship for traders at every level.", icon: Users },
  { t: "Powered by AI Analysis", d: "Every signal and prediction is backed by advanced AI models.", icon: Brain },
  { t: "Real-time Market Monitoring", d: "Live data feeds ensure you never miss a trading opportunity.", icon: Activity },
  { t: "Secure Trading Experience", d: "Your data and funds are protected with enterprise-grade security.", icon: Shield },
];
const FAQ = [
  ["What is Financial Elevation Academy?", "Financial Elevation Academy is an AI-powered trading platform that provides real-time market predictions, automated trading bots, VIP forex signals, and managed accounts with profit-sharing."],
  ["How do AI predictions work?", "Our AI analyzes macroeconomic data, market sentiment, and technical indicators to generate high-confidence trading predictions before major economic events."],
  ["Are the trading bots automated?", "Yes. Once you purchase a bot plan, our AI bots execute trades automatically based on proven strategies, 24/7."],
  ["How does account management work?", "Submit your MT5 account details through the Account Management page. Once approved, our team trades on your behalf with a 50/50 profit-sharing model."],
  ["What payment methods are accepted?", "We accept Mobile Money, Centenary Bank transfers, and Bybit USDT (TRC20). Submit your proof of payment via WhatsApp for verification."],
  ["Is Financial Elevation Academy beginner-friendly?", "Absolutely. Our platform includes mentorship programs, educational resources, and an intuitive interface designed for traders at every level."],
  ["How accurate are the AI signals?", "Our AI achieves high accuracy by combining real-time web data, sentiment analysis, and technical patterns. However, all trading carries risk."],
];

function Counter({ value, suffix }: { value: number; suffix: string }) {
  const [n, setN] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (t: number) => { const p = Math.min((t - start) / 1500, 1); setN(Math.round(value * p)); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    io.observe(el); return () => io.disconnect();
  }, [value]);
  return <div ref={ref} className="text-3xl font-bold text-gradient sm:text-4xl">{n.toLocaleString()}{suffix}</div>;
}

function Index() {
  const { user } = useAuth();
  const [open, setOpen] = useState<number | null>(0);
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3"><button type="button" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} className="flex h-10 w-10 items-center justify-center rounded-xl glass text-foreground hover:bg-secondary/70">{menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button><Logo /></div>
          <div className="flex items-center gap-2">
            <div className="hidden sm:block"><SocialButtons /></div>
            {user ? (
              <Button asChild variant="hero" size="sm"><Link to="/bots">Dashboard <ArrowRight /></Link></Button>
            ) : (
              <>
                <Button asChild variant="glass" size="sm"><Link to="/login" search={{ returnTo: undefined }}><LogIn /> Login</Link></Button>
                <Button asChild variant="hero" size="sm"><Link to="/register">Get Started <ArrowRight /></Link></Button>
              </>
            )}
          </div>
        </div>
      </header>
      {menuOpen && <><button aria-label="Close navigation menu" className="fixed inset-0 z-40 bg-black/40" onClick={() => setMenuOpen(false)} /><nav className="fixed left-0 top-[65px] z-50 max-h-[calc(100vh-65px)] w-72 overflow-y-auto rounded-br-2xl border border-border bg-background/95 p-4 shadow-2xl backdrop-blur"><p className="mb-3 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Explore platform</p>{[{label:"Home",to:"/"},{label:"AI Trading Bots",to:"/bots"},{label:"Forex Signals",to:"/signals"},{label:"AI News Predictions",to:"/news"},{label:"Live AI",to:"/live-predictions"},{label:"Account Management",to:"/account-management"},{label:"Mentorship",to:"/mentorship"},{label:"Risk Calculator",to:"/risk-calculator"}].map((item) => <Link key={item.to} to={item.to} onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-primary/10 hover:text-primary">{item.label}</Link>)}</nav></>}

      <div className="mx-auto max-w-6xl px-4 pt-3"><MarketTicker /><SeasonalGreeting /></div>

      <section className="relative flex min-h-[80vh] items-center justify-center overflow-hidden px-4">
        <CandleBackground />
        <div className="relative z-10 mx-auto max-w-2xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full glass px-3 py-1.5 text-xs font-medium text-accent"><Sparkles className="h-3.5 w-3.5" /> AI-Powered Trading Platform</div>
          <h1 className="text-4xl font-black tracking-tight text-gradient sm:text-5xl">FINANCIAL ELEVATION ACADEMY</h1>
          <p className="mt-4 text-xl font-bold sm:text-2xl">Trade Smarter. Powered by AI.</p>
          <p className="mx-auto mt-4 max-w-lg text-muted-foreground">Real-time AI market predictions, Forex signals, trading bots and account management.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild variant="hero" size="xl"><Link to={user ? "/bots" : "/register"}>Get Started <ArrowRight /></Link></Button>
            {!user && <Button asChild variant="glass" size="xl"><Link to="/login" search={{ returnTo: undefined }}><LogIn /> Login</Link></Button>}
          </div>
          <div className="mt-6 flex justify-center sm:hidden"><SocialButtons /></div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="rounded-2xl glass p-5 text-center"><Counter value={s.value} suffix={s.suffix} /><p className="mt-1 text-sm text-muted-foreground">{s.label}</p></div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="text-center text-3xl font-bold">Platform Features</h2>
        <p className="mt-2 text-center text-muted-foreground">Everything you need to trade like a pro</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Link key={f.title} to={f.to} className="rounded-2xl glass card-hover p-6">
              <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${f.cls}`}><f.icon className="h-6 w-6" /></div>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="py-12">
        <h2 className="text-center text-3xl font-bold">Why Choose Financial Elevation Academy</h2>
        <p className="mt-2 text-center text-muted-foreground">The smartest way to trade the markets</p>
        <div className="mt-8 overflow-hidden">
          <div className="flex w-max animate-[marquee_40s_linear_infinite] gap-4 px-4">
            {[...WHY.slice(0, 5), ...WHY.slice(0, 5)].map((w, i) => (
              <div key={i} className="w-72 shrink-0 rounded-2xl glass p-5">
                <w.icon className="mb-3 h-6 w-6 text-primary" />
                <h3 className="font-semibold">{w.t}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{w.d}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="mx-auto mt-4 grid max-w-6xl gap-4 px-4 sm:grid-cols-3">
          {WHY.slice(5).map((w) => (
            <div key={w.t} className="rounded-2xl glass p-5"><w.icon className="mb-3 h-6 w-6 text-accent" /><h3 className="font-semibold">{w.t}</h3><p className="mt-1 text-sm text-muted-foreground">{w.d}</p></div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-center text-xs font-semibold uppercase tracking-widest text-accent">FAQ</p>
        <h2 className="mt-2 text-center text-3xl font-bold">Frequently Asked Questions</h2>
        <p className="mt-2 text-center text-muted-foreground">Everything you need to know about Financial Elevation Academy</p>
        <div className="mt-8 space-y-3">
          {FAQ.map(([q, a], i) => (
            <div key={q} className="rounded-2xl glass">
              <button className="flex w-full items-center justify-between gap-3 p-5 text-left font-medium" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                {q}<ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open === i ? "rotate-180" : ""}`} />
              </button>
              {open === i && <p className="px-5 pb-5 text-sm text-muted-foreground">{a}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-16">
        <div className="rounded-3xl glass p-10 text-center">
          <TrendingUp className="mx-auto mb-4 h-10 w-10 text-accent" />
          <h2 className="text-3xl font-bold">Ready to Trade Smarter?</h2>
          <p className="mt-2 text-muted-foreground">Join thousands of traders using AI to power their decisions.</p>
          <Button asChild variant="hero" size="xl" className="mt-6"><Link to={user ? "/bots" : "/register"}>Get Started <ArrowRight /></Link></Button>
        </div>
      </section>
      <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Financial Elevation Academy · Trading involves risk. Past performance does not guarantee future results.
      </footer>
    </div>
  );
}
