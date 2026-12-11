// Decorative animated candlestick wave behind the hero (matches the original landing).
export function CandleBackground() {
  const candles = Array.from({ length: 140 }, (_, i) => {
    const base = 50 + Math.sin(i / 9) * 12 + Math.sin(i / 3.3) * 4;
    const up = Math.sin(i * 1.7) > -0.2;
    return { x: i * 14, y: base, h: 6 + Math.abs(Math.sin(i * 2.1)) * 10, up };
  });
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60" aria-hidden="true">
      <svg className="absolute left-0 top-1/2 h-64 w-[200%] -translate-y-1/2 animate-[candles_60s_linear_infinite]" viewBox="0 0 1960 100" preserveAspectRatio="none">
        {candles.map((c, i) => (
          <g key={i} className={c.up ? "text-success" : "text-destructive"} opacity={0.55}>
            <line x1={c.x + 3} x2={c.x + 3} y1={c.y - c.h} y2={c.y + c.h} stroke="currentColor" strokeWidth="0.6" />
            <rect x={c.x} y={c.y - c.h / 2} width="6" height={c.h} fill="currentColor" />
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 bg-gradient-to-b from-background via-transparent to-background" />
    </div>
  );
}
