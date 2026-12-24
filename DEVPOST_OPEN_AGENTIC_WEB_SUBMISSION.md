# Devpost Submission Kit — Open Agentic Web Challenge

> **Target Hackathon**: [Open Agentic Web Challenge (Cognizant + MIT Media Lab NANDA + AWS + Mozilla)](https://cognizant-agenticweb.devpost.com/)  
> **Prize Pool**: $10,000 Cash ($5k / $3k / $2k) + Mozilla Otari Credits  
> **Deadline**: January 11, 2027 (8:00 AM PT)  
> **Eligibility**: Open globally to adults, professionals, teams & organizations (non-students eligible; China NOT excluded).  

---

## Project Name
**OptionsArena AI**

## Tagline / Elevator Pitch
An open agentic options trading & risk cockpit running a 3-agent browser runtime with SSE/SZSE margin rules, live Spot×IV stress testing, zero-look-ahead replay, and cross-origin bridge tools.

---

## About the Project (Inspiration, What It Does, How We Built It)

### Inspiration
Most AI trading demos either wrap a black-box chatbot around static prices or hide their logic behind closed servers that pay for API calls and cannot interoperate with other agents. We built **OptionsArena AI** to bring **institutional options risk education** onto the **Open Agentic Web**: a transparent, browser-native multi-agent cockpit where every visitor brings their own LLM key, audits deterministic financial math step by step, and lets external agentic websites safely query our public margin/scenario tools over standard HTTPS and CORS.

### What It Does
**OptionsArena AI** combines a single-screen institutional options trading terminal with a fully conformant **Open Agentic Web** multi-agent runtime:
- **Authentic Options Risk Engine**: Implements the SSE/SZSE short-option maintenance margin formula with a `1.05` broker safety factor, an `80%` pre-trade opening margin cap, an `85%` short-open block, and a `95%` forced-liquidation circuit breaker.
- **Zero Look-Ahead Intraday Execution & Full-Day Replay Compression**: Orders placed at minute t execute strictly at minute t+1 with synthetic Black-Scholes slippage and commissions. Compress a 240-minute trading day into `20m (5s/bar)`, `30m (7.5s/bar)`, `1h (15s/bar)`, `2h (30s/bar)`, or `4h Real-Time (60s/bar)` for realistic decision pacing.
- **Single-Screen Cockpit & Live Intraday IV Dynamics**: Row 1 pairs `1m/5m/10m/15m/30m/60m` Minute K-lines, `Intraday` line, `Daily` 30D backdrop, `IV Daily K`, and a live `+IV` overlay starting at `09:30` with the Options T-Quote Chain (`ATM` markers). Row 2 pairs the Order Basket + Live Positions strip with our instant deterministic Multi-Agent Co-Pilot (`Risk Sentinel`, `EOD Strategist`, `Behavioral Coach`, and live `Trace` log).
- **Open Agentic Web Multi-Agent Network (`options_arena.network.json`)**:
  - `options_arena_coordinator` — Front coordinator managing 6 page-local `website_*` actions (`get_market_state`, `run_stress_test`, `stage_option_leg`, `clear_basket`, `step_simulation`, and irreversible confirmation-gated `submit_order_basket`).
  - `risk_sentinel_specialist` — Evaluates portfolio Greeks, SSE/SZSE margin utilization, and 5-row Spot×IV shock matrices (`-5%/+8v` to `+5%/+2v`).
  - `behavioral_coach_specialist` — Explains the 4-dimension Behavioral Coach scorecard (*Risk Discipline*, *Slippage Efficiency*, *Drawdown Control*, *Decision Tempo*).
- **Cross-Origin Action Bridge (`bridge/action-bridge.html`)**: Publishes read-only `get_market_state` and `run_stress_test` actions (`callerOrigins: ["*"]`) so other Open Agentic Websites can query our scenario catalog and deterministic margin math without spinning up a backend.
- **Bilingual UI (`EN / 中文`)** and **100% Synthetic Data** (zero proprietary market feeds, zero brokerage credentials, zero server-side LLM spend).

### How We Built It
- **Trading Cockpit & Quantitative Engine**: React 18, TypeScript (`strict: true`), Tailwind CSS, Vite (`base: './'`), Vitest (`6/6` tests passing), deterministic Black-Scholes pricing (`src/lib/bsPricing.ts`), synthetic intraday price & IV path generators (`src/lib/scenarios.ts`), and minute-by-minute ledger (`src/lib/simEngine.ts`).
- **Open Agentic Web Layer**: Official browser runtime (`public/runtime/`), HOCON network source (`public/options_arena.hocon`) compiled with `build_network.mjs` into `public/options_arena.network.json`, `public/agent-manifest.json`, `public/agent-mcp.json`, `public/.well-known/`, `public/site-actions.js`, `public/bridge/bridge-actions.js`, and `public/site.js`, plus `vercel.json` CORS headers for static cross-origin discovery.

### Challenges We Ran Into
1. **Syncing React State With External Browser Runtime**: We bridged live simulator state through a single-source-of-truth `window.__OPTIONS_ARENA_API__` ref facade with optimistic `basket.version` checks so human clicks and agent tool calls never collide or submit stale baskets.
2. **Irreversible Action Safety**: `submit_order_basket` executes a read-only preflight margin check (`checkSubmitBasket`) before opening the browser confirmation dialog displaying legs, net premium, post-trade risk%, and worst Spot×IV shock.
3. **Making Intraday IV Realistic**: We replaced flat morning IV drifts with a dedicated deterministic process capturing leverage asymmetry, candle-range sensitivity, and microstructure jitter right from `09:30`.

### Accomplishments We're Proud Of
- Passes official `build_network.mjs --check` with **zero errors and zero warnings**.
- Passes official `conformance/check_site.mjs` browser and manifest verification.
- Zero server infrastructure required — static Vite bundle + BYOK browser runtime + CORS-enabled cross-origin bridge.

### What's Next for OptionsArena AI
- Peer-to-peer linking with external macroeconomic news and volatility-surface agentic websites.
- Multi-expiry calendar spread & strangle builder templates.
- Scenario authoring studio for educators and prop-desk training cohorts.

---

## Built With
`typescript` `react` `tailwindcss` `vite` `vitest` `open-agentic-web` `multi-agent-systems` `black-scholes` `fintech`

---

## Links & Media
- **GitHub Repository**: https://github.com/qic86053-code/options-arena-ai
- **Demo Video (1:55, Public & Human-Narrated)**: https://youtu.be/8DiEPPhp-ek
- **Gallery Screenshots**:
  - `screenshots/1_risk_sentinel_danger.png`
  - `screenshots/2_live_cockpit_coach.png`
  - `screenshots/3_agent_trace_audit.png`
  - `screenshots/4_agentic_web_live_chat.png`
- **Live Website (Vercel)**: https://options-arena-ai.vercel.app/
