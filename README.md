# Currency Bot Command

Recreate the existing Forex AI website at https://forex-ai202.base44.app as faithfully as possible.

IMPORTANT REQUIREMENTS:

Inspect the reference website and reproduce its existing design, layout, branding, colours, typography, navigation, pages, buttons, forms and user workflows.

Do not redesign, simplify, rename, remove or replace existing features.

Recreate every publicly accessible page and its responsive mobile layout.

Recreate authentication, user profiles, dashboards, bot management, trading history, notifications and admin functionality.

Reproduce the original bot names, strategies, configurations and controls exactly where they can be verified.

Implement persistent database storage and proper backend functions.

Implement real market-data connectivity and a modular trading execution engine.

Implement bot start, stop, pause, resume, monitoring and trade management.

Include proper risk controls, stop loss, take profit, trade logs and error handling.

Never simulate live trades or display fabricated profits as real results.

Use paper trading until a verified broker integration has been configured and tested.

Preserve all original wording and workflows wherever accessible.

Test every page, button, form, database operation and bot control.

First inspect the reference and produce a complete inventory of its pages, features, database entities and integrations. Then implement the recreation in stages without silently omitting functionality.

Do not claim completion until the implemented features have been tested.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://currency-bot-command.lovable.app

## Pyth BTC signals

The BTC live-signal scanner uses the hosted Pyth Pro MCP server from the server runtime:

- Endpoint: `https://mcp.pyth.network/mcp`
- Server secret: `PYTH_PRO_API_KEY`
- Feed: `Crypto.BTC/USD`
- Analysis: closed 15-minute trend candles plus closed 5-minute entry candles
- Output: BUY / SELL / WAIT with entry, ATR-based stop loss and a 2R take-profit
- Execution: signals only; this feature never submits broker orders

Add `PYTH_PRO_API_KEY` to the server-side environment of the deployed app. Do not put the key in Git, a browser variable, or a committed `.env` file. A Pyth Pro entitlement is required for price and candle tools. If the key is absent or the feed is not entitled, the scanner fails closed and does not invent prices or signals.

The Pyth scanner is rule-based, not an AI-generated prediction. Its setup score measures rule confluence and is not a win-rate estimate. Verify quotes against your broker before acting because data sources can differ.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/3a803c7c-d21f-4d4a-b7a0-595e3977fd96).

- **Ship faster**: describe what you need to build and the project handles it.
- **Stay in sync**: commits to the connected branch sync back to the project.
- **Full ownership**: the code is yours.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
