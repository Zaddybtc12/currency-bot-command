const PYTH_MCP_URL = "https://mcp.pyth.network/mcp";
const MCP_PROTOCOL_VERSION = "2025-03-26";

type JsonRpcResponse = {
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
};

function parseSse(text: string): JsonRpcResponse | null {
  const messages = text.split(/\r?\n/).filter((line) => line.startsWith("data:"));
  for (let i = messages.length - 1; i >= 0; i--) {
    const raw = messages[i]!.slice(5).trim();
    if (!raw || raw === "[DONE]") continue;
    try {
      const parsed = JSON.parse(raw) as JsonRpcResponse;
      if (parsed.result !== undefined || parsed.error) return parsed;
    } catch {
      // Ignore non-JSON SSE events.
    }
  }
  return null;
}

async function readRpcResponse(response: Response): Promise<JsonRpcResponse | null> {
  const body = await response.text();
  if (!body) return null;
  if ((response.headers.get("content-type") ?? "").includes("text/event-stream")) {
    return parseSse(body);
  }
  try {
    return JSON.parse(body) as JsonRpcResponse;
  } catch {
    throw new Error("Pyth MCP returned an unreadable response.");
  }
}

function describeRpcError(response: JsonRpcResponse | null, status: number): string {
  const message = response?.error?.message;
  if (message?.toLowerCase().includes("token") || status === 401) {
    return "Pyth rejected the API key. Check PYTH_PRO_API_KEY and its Pro subscription.";
  }
  if (status === 403) return "Your Pyth Pro key is not entitled to the requested BTC feed.";
  return message || `Pyth MCP request failed (HTTP ${status}).`;
}

function parseToolPayload(value: unknown): unknown {
  if (!value || typeof value !== "object") throw new Error("Pyth returned an empty tool response.");
  const result = value as { isError?: boolean; structuredContent?: unknown; content?: Array<{ type?: string; text?: string }> };
  if (result.isError) {
    const message = result.content?.find((item) => item.type === "text")?.text;
    throw new Error(message || "Pyth market-data tool returned an error.");
  }
  if (result.structuredContent !== undefined) return result.structuredContent;
  const text = result.content?.find((item) => item.type === "text")?.text;
  if (!text) return result;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("Pyth returned an unexpected tool payload.");
  }
}

export async function createPythMcpClient(apiKey: string) {
  let sessionId: string | null = null;
  let nextId = 1;

  const headers = () => {
    const value: Record<string, string> = {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
    };
    if (sessionId) value["Mcp-Session-Id"] = sessionId;
    return value;
  };

  const post = async (payload: Record<string, unknown>, allowEmpty = false) => {
    const response = await fetch(PYTH_MCP_URL, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(payload),
    });
    sessionId = response.headers.get("mcp-session-id") ?? sessionId;
    const rpc = await readRpcResponse(response);
    if (!response.ok) throw new Error(describeRpcError(rpc, response.status));
    if (!allowEmpty && (!rpc || rpc.error)) {
      throw new Error(describeRpcError(rpc, response.status));
    }
    if (rpc?.error) throw new Error(describeRpcError(rpc, response.status));
    return rpc?.result;
  };

  await post({
    jsonrpc: "2.0",
    id: nextId++,
    method: "initialize",
    params: {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "financial-elevation-btc-signals", version: "1.0.0" },
    },
  });

  await post({
    jsonrpc: "2.0",
    method: "notifications/initialized",
  }, true);

  return {
    async callTool(name: string, args: Record<string, unknown>) {
      const result = await post({
        jsonrpc: "2.0",
        id: nextId++,
        method: "tools/call",
        params: { name, arguments: args },
      });
      return parseToolPayload(result);
    },
  };
}

export interface PythFeed {
  symbol: string;
  state?: string;
  entitled?: boolean;
  pyth_lazer_id?: number;
}

export interface PythCandleSet {
  candles: Array<{ t: number; o: number; h: number; l: number; c: number }>;
  latestCandleTime: number;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

export function findPythFeed(payload: unknown): PythFeed {
  const root = asObject(payload);
  const feeds = Array.isArray(root.feeds) ? root.feeds : [];
  const feed = feeds.map(asObject).find((item) =>
    item.symbol === "Crypto.BTC/USD" && item.state === "stable"
  );
  if (!feed) throw new Error("Pyth does not currently list a stable Crypto.BTC/USD feed.");
  if (feed.entitled === false) throw new Error("Your Pyth Pro plan is not entitled to Crypto.BTC/USD.");
  return feed as unknown as PythFeed;
}

function recordsFrom(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload.map(asObject);
  const root = asObject(payload);
  for (const key of ["prices", "data", "results", "price_feeds"]) {
    if (Array.isArray(root[key])) return (root[key] as unknown[]).map(asObject);
  }
  return [root];
}

function toTimestampMs(value: unknown): number | null {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return toTimestampMs(numeric);
    return null;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  if (value > 1e14) return value / 1000;
  if (value > 1e11) return value;
  return value * 1000;
}

export function parsePythLatestPrice(payload: unknown): { price: number; marketTime: number } {
  const records = recordsFrom(payload);
  const record = records.find((item) =>
    item.display_price !== undefined || item.displayPrice !== undefined || item.price !== undefined
  );
  if (!record) throw new Error("Pyth did not return a BTC price.");
  const display = Number(record.display_price ?? record.displayPrice);
  const raw = Number(record.price);
  const exponent = Number(record.exponent ?? 0);
  const price = Number.isFinite(display) && display > 0
    ? display
    : Number.isFinite(raw) && raw > 0
      ? raw * Math.pow(10, Number.isFinite(exponent) ? exponent : 0)
      : NaN;
  const marketTime = toTimestampMs(
    record.feed_update_timestamp ?? record.feedUpdateTimestamp ??
    record.timestamp_us ?? record.publish_time ?? record.timestamp
  );
  if (!Number.isFinite(price) || price <= 0 || !marketTime) {
    throw new Error("Pyth returned an invalid BTC quote or timestamp.");
  }
  return { price, marketTime };
}

export function parsePythCandles(payload: unknown): PythCandleSet {
  const root = asObject(payload);
  if (root.s !== "ok") {
    throw new Error(root.s === "no_data" ? "Pyth has no BTC candles for the requested period." : "Pyth returned an invalid BTC candle response.");
  }
  const t = Array.isArray(root.t) ? root.t : [];
  const o = Array.isArray(root.o) ? root.o : [];
  const h = Array.isArray(root.h) ? root.h : [];
  const l = Array.isArray(root.l) ? root.l : [];
  const c = Array.isArray(root.c) ? root.c : [];
  const candles = t.map((time, index) => ({
    t: Number(time) * 1000,
    o: Number(o[index]),
    h: Number(h[index]),
    l: Number(l[index]),
    c: Number(c[index]),
  })).filter((candle) =>
    Number.isFinite(candle.t) && candle.t > 0 &&
    [candle.o, candle.h, candle.l, candle.c].every((value) => Number.isFinite(value) && value > 0) &&
    candle.h >= Math.max(candle.o, candle.c, candle.l) &&
    candle.l <= Math.min(candle.o, candle.c, candle.h)
  );
  if (candles.length < 55) {
    throw new Error(`Pyth returned only ${candles.length} usable BTC candles; at least 55 are required.`);
  }
  return { candles, latestCandleTime: candles.at(-1)!.t };
}
