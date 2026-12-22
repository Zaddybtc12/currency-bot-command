import { describe, expect, it } from "vitest";
import { calculateAtr, calculateRsi, evaluateBtcSignal, movingAverage, type BtcCandle } from "@/lib/pyth-btc-strategy";

function makeCandles(count: number, intervalMs: number, start: number, slope: number): BtcCandle[] {
  return Array.from({ length: count }, (_, index) => {
    const close = start + index * slope;
    return {
      t: Date.UTC(2026, 0, 1) + index * intervalMs,
      o: close - slope * 0.25,
      h: close + Math.abs(slope) * 0.5 + 2,
      l: close - Math.abs(slope) * 0.5 - 2,
      c: close,
    };
  });
}

describe("Pyth BTC signal calculations", () => {
  it("calculates moving averages and RSI", () => {
    expect(movingAverage([1, 2, 3, 4], 3)).toBe(3);
    expect(movingAverage([1, 2], 3)).toBeNull();
    expect(calculateRsi(Array.from({ length: 16 }, (_, index) => index + 1))).toBe(100);
  });

  it("calculates ATR from true ranges", () => {
    const candles = makeCandles(20, 300_000, 90_000, 10);
    expect(calculateAtr(candles)).toBeGreaterThan(0);
  });

  it("never emits a signal when the Pyth quote is stale", () => {
    const now = Date.UTC(2026, 0, 2);
    const candles5m = makeCandles(80, 300_000, 90_000, 10);
    const candles15m = makeCandles(80, 900_000, 90_000, 10);
    const result = evaluateBtcSignal({
      candles5m,
      candles15m,
      price: 100_000,
      marketTime: now - 120_000,
      now,
    });
    expect(result.direction).toBe("WAIT");
    expect(result.entry).toBeNull();
    expect(result.stopLoss).toBeNull();
  });

  it("never emits a signal without sufficient closed candles", () => {
    const now = Date.UTC(2026, 0, 2);
    const result = evaluateBtcSignal({
      candles5m: makeCandles(20, 300_000, 90_000, 10),
      candles15m: makeCandles(20, 900_000, 90_000, 10),
      price: 100_000,
      marketTime: now,
      now,
    });
    expect(result.direction).toBe("WAIT");
  });
});
