# OptionsArena AI — Open Agentic Multi-Agent Options Trading & Risk Cockpit

**OptionsArena AI** is a browser-native **Open Agentic Website** conforming to the **Worldwide Agentic Web MVP Spec** (`cognizant-ai-labs/agentic-web`) for the **[Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)** (\$10,000 cash pool, hosted by Cognizant, MIT Media Lab's NANDA, Mozilla Otari, and AWS).

It combines an authentic institutional **SSE/SZSE-style short-option margin and zero-look-ahead intraday simulator** (single-screen cockpit with `1m/5m/10m/15m/30m/60m` Minute K-lines, `IV Daily K`, live `+IV` dynamics from `09:30`, and `20m/30m/1h/2h/4h` full-day replay compression) with **two layers of explainable multi-agent AI**:
1. **Built-in Deterministic Co-Pilot Panel** (`Risk Sentinel`, `EOD Strategist`, `Behavioral Coach`, and live `Trace` tool-call audit log) — works 100% offline with zero latency.
2. **Official Open Agentic Web Browser Runtime (`public/runtime/`, `agent-manifest.json`, `options_arena.network.json`, `bridge/`)** — executes a 3-agent JSON network (`options_arena_coordinator`, `risk_sentinel_specialist`, `behavioral_coach_specialist`) locally in the visitor's browser using BYOK credentials (Otari, OpenRouter, or OpenAI-compatible providers), with cross-origin read-only action sharing via `bridge/action-bridge.html`.

> **Educational & Research Simulation Disclaimer**: OptionsArena AI uses synthetic intraday market scenarios generated locally via deterministic jump-diffusion + Black-Scholes option pricing models. No live brokerage execution, real market data feeds, or financial advice are provided.

---

## Open Agentic Web Endpoints & Architecture

Published statically from `public/` (copied cleanly into `dist/` with CORS headers configured via `vercel.json`):
- **`/agent-manifest.json`** — Machine-readable index of the `options_arena` network, front coordinator, BYOK router (`https://api.otari.ai/api/v1`), and registered `actions.agentTools`.
- **`/options_arena.network.json`** — Compiled 3-agent network definition built from `public/options_arena.hocon` via the official `build_network.mjs` script.
- **`/agent-mcp.json`** & **`/.well-known/nsdeploy.json`**, **`/.well-known/nsdeploy-agent.json`** — Standard discovery manifests.
- **`/bridge/action-bridge.html`** & **`/bridge/bridge-actions.js`** — Cross-origin bridge sharing public read-only `get_market_state` and `run_stress_test` actions (`callerOrigins: ["*"]`) with external agentic sites.
- **`/site-actions.js`** — Page-local actions wired directly to `window.__OPTIONS_ARENA_API__`:
  - `website_get_market_state` (`read`)
  - `website_run_stress_test` (`read`)
  - `website_stage_option_leg` (`write`)
  - `website_clear_basket` (`write`)
  - `website_step_simulation` (`write`)
  - `website_submit_order_basket` (`irreversible` — requires `expectedVersion` and browser confirmation dialog)
- **`/runtime/`** — Unmodified official browser runtime from `cognizant-ai-labs/agentic-web`.

> **Privacy Note**: Messages sent in the Open Agentic Web chat舱 and the simulated trading data read by its tools are sent strictly to the LLM provider you configure in **AI model settings**. The host never stores or pays for your API key.

---

## Core Trading Cockpit Capabilities

- **Single-Screen Institutional Cockpit**: Row 1 pairs the Minute K-Line / IV Chart with the Options T-Quote Chain (`ATM` markers + Front/Next DTE). Row 2 pairs the Order Basket / Live Positions strip with the deterministic Multi-Agent Co-Pilot. Below Row 2 sits the Open Agentic Web BYOK Chat Runtime.
- **Full-Day Replay Compression**: Compress 240 intraday trading minutes into `20m (5s/bar)`, `30m (7.5s/bar)`, `1h (15s/bar)`, `2h (30s/bar)`, or `4h Real-Time (60s/bar)` for realistic decision pacing.
- **Authentic Short-Option Margin Formula**: SSE/SZSE maintenance margin with `1.05` broker safety factor, `80%` pre-trade opening cap, `85%` short-open block, and `95%` forced-liquidation threshold.
- **Minute K-Lines & Live Intraday IV Dynamics**: `1m / 5m / 10m / 15m / 30m / 60m` candlesticks, `Intraday` line, `Daily` 30D backdrop, `IV Daily K`, live `+IV` overlay reacting to returns, range, and leverage asymmetry starting at `09:30`, and `Bare` candlestick mode.
- **Bilingual UI (`EN / 中文`)**: Instant switcher across quotes, charts, risk alerts, and agent diagnostics.

---

## Quick Start & Conformance Check

```bash
# Install dependencies
npm install

# Run unit tests (margin formula, execution, EOD pause, replay compression, IV dynamics)
npm test

# Type-check and build static bundle into dist/
npm run build

# Verify Open Agentic Web conformance locally (requires Node.js 22+ and Chrome)
node <agentic-web>/skills/agentify-website/scripts/serve_site.mjs ./dist --host 127.0.0.1 --port 8089
node <agentic-web>/conformance/check_site.mjs http://127.0.0.1:8089/ --local-site --scripted-only
```

---

## License
Released under the [MIT License](./LICENSE).
