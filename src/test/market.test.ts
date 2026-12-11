import { describe, expect, it } from "vitest";
import {
  INSTRUMENTS,
  bestPlan,
  checkExit,
  levels,
  lotSize,
  pipValue,
  rsi,
  sma,
  tradePnl,
  type Candle,
} from "@/lib/market";

const eurUsd = INSTRUMENTS.find((item) => item.symbol === "EUR/USD")!;

describe("market calculations", () => {
  it("calculates a simple moving average", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toBe(4);
    expect(sma([1, 2], 3)).toBeNull();
  });

  it("returns neutral RSI for a flat market", () => {
    expect(rsi(Array(16).fill(1), 14)).toBe(50);
  });

  it("returns 100 for only gains and 0 for only losses", () => {
    expect(rsi(Array.from({ length: 16 }, (_, i) => i + 1), 14)).toBe(100);
    expect(rsi(Array.from({ length: 16 }, (_, i) => 16 - i), 14)).toBe(0);
  });

  it("selects the highest approved bot plan", () => {
    expect(bestPlan(["starter-bot", "pro-bot"])).toBe("pro-bot");
    expect(bestPlan(["unknown-product"])).toBeNull();
  });

  it("calculates pip values for USD-quoted and USD-base pairs", () => {
    expect(pipValue(eurUsd, 1.1)).toBe(10);
    const usdJpy = INSTRUMENTS.find((item) => item.symbol === "USD/JPY")!;
    expect(pipValue(usdJpy, 150)).toBeCloseTo(6.6667, 3);
  });

  it("calculates position size from a fixed risk amount", () => {
    expect(lotSize(1000, 1, 20, 10)).toEqual({ risk: 10, lots: 0.05 });
    expect(lotSize(1000, 1, 0, 10)).toBeNull();
  });

  it("sets stop loss and take profit on the correct side", () => {
    const buy = levels("buy", 1.1, 10, 20, eurUsd);
    expect(buy.stopLoss).toBeCloseTo(1.099, 8);
    expect(buy.takeProfit).toBeCloseTo(1.102, 8);
    const sell = levels("sell", 1.1, 10, 20, eurUsd);
    expect(sell.stopLoss).toBeCloseTo(1.101, 8);
    expect(sell.takeProfit).toBeCloseTo(1.098, 8);
  });

  it("calculates signed paper-trade P/L", () => {
    expect(tradePnl("buy", 1.1, 1.101, 1, eurUsd)).toBe(100);
    expect(tradePnl("sell", 1.1, 1.101, 1, eurUsd)).toBe(-100);
  });

  it("uses stop loss first if one candle touches both exits", () => {
    const candle: Candle = { t: 1, o: 1.1, h: 1.103, l: 1.097, c: 1.101 };
    expect(checkExit("buy", 1.098, 1.102, [candle])).toEqual({
      price: 1.098,
      reason: "stop_loss",
      t: 1,
    });
  });
});
