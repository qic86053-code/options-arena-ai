# Devpost Submission Kit — Zyrelyx Global AI Hackathon

> **Target Hackathon**: [Zyrelyx Global AI Hackathon](https://zyrelyx-global-ai-hackathon.devpost.com/)  
> **Prize Pool**: $15,000 Cash  
> **Deadline**: December 31, 2026  

---

## Project Name
**OptionsArena AI**

## Elevator Pitch (<= 200 characters)
Browser-native multi-agent options trading & risk simulator with SSE/SZSE margin rules, live Spot×IV stress testing, and auditable agent traces.

---

## About the Project (Inspiration, What It Does, How We Built It)

### Inspiration
Retail and aspiring quantitative traders rarely get a safe sandbox to experience how nonlinear options Greeks, sudden implied-volatility spikes, and exchange margin calls interact intraday—without risking real capital or inheriting look-ahead bias from static backtests. Even fewer platforms pair real-time risk simulation with transparent AI agents whose exact mathematical reasoning and tool calls can be audited step by step.

### What It Does
**OptionsArena AI** is a pure browser-based institutional options risk simulator and Multi-Agent Co-Pilot organized as a **single-screen trading cockpit** (Minute K-line/IV chart + Options T-Quote Chain side-by-side on Row 1; Order Basket/Live Positions + Multi-Agent Co-Pilot side-by-side on Row 2):
- **Authentic Options Risk Engine**: Implements the SSE/SZSE short-option maintenance margin formula with a `1.05` broker safety factor, an `80%` pre-trade opening margin cap, an `85%` short-open block, and a `95%` forced-liquidation circuit breaker.
- **Zero Look-Ahead Intraday Execution & Full-Day Replay Compression**: Orders placed at minute $t$ execute cleanly at minute $t+1$ with synthetic Black-Scholes bid/ask slippage and contract commissions. Traders can compress a full 240-minute trading day into `20m (5s/bar)`, `30m (7.5s/bar)`, `1h (15s/bar)`, `2h (30s/bar)`, or `4h Real-Time (60s/bar)` for realistic decision pacing.
- **Minute K-Lines & Live Intraday IV Dynamics**: Supports `1m / 5m / 10m / 15m / 30m / 60m` candlesticks, `Intraday` line, `Daily` 30D backdrop, `IV Daily K` candlesticks, live `+IV` amber overlay starting from `09:30` with leverage-effect and range-driven fluctuations, and a `Bare` candlestick toggle.
- **Five Synthetic Stress Scenarios & Blind-Date Mode**: Practice across a *Black Swan Flash Crash*, *Theta Chop Range*, *Expiry Pin & Gamma Sprint*, *V-Reversal Whipsaw*, or hidden *Blind-Date Mystery Session*.
- **14:55 EOD Decision Gate**: Automatically pauses open accounts 5 minutes before close so traders must weigh flattening overnight gap risk vs. holding into expiry.
- **Three Auditable Co-Pilot Agents + Agent Trace**:
  1. **Risk Sentinel** — Computes net portfolio $\Delta, \Gamma, \Theta, \nu$ and runs a live **5-row Spot (`-5% / -3% / 0% / +3% / +5%`) × IV (`+8v / +4v / 0v / +2v`) stress matrix** across both live holdings and staged basket legs, blocking oversized orders before submission.
  2. **EOD Strategist** — Generates tail-window exposure recommendations (`Flatten All`, `Trim 50%`, or `Hold with Alert`) grounded in live Gamma/Theta ratios.
  3. **Behavioral Coach** — Scores every session from `0–100` across *Risk Discipline*, *Slippage Efficiency*, *Drawdown Control*, and *Decision Tempo*, with optional BYOK (Bring Your Own Key) OpenAI-compatible LLM narrative feedback.

### How We Built It
- **Frontend & Engine**: React 18, TypeScript (`strict: true`), Tailwind CSS, Vite (`base: './'` static output), and Vitest unit tests (`6/6` passing).
- **Deterministic Pricing & Simulation**: Pure TypeScript Black-Scholes pricing (`src/lib/bsPricing.ts`), deterministic synthetic intraday path & minute-by-minute IV dynamics (`src/lib/scenarios.ts`), and stateful minute-by-minute order/margin ledger (`src/lib/simEngine.ts`).
- **Explainable Agent Bus**: Every agent evaluation records structured inputs, computed metrics, and conclusions into a live **Agent Trace** inspector (`src/lib/agents.ts`, `src/components/AgentCoPilotPanel.tsx`).

### Challenges We Ran Into
1. **Preventing Pre-Trade Blind Spots**: Traders often discover margin spikes only *after* a fill. We integrated pre-trade margin projection into both the Order Basket and the Risk Sentinel's 5-row Spot × IV matrix so traders see breach scenarios *before* clicking Submit.
2. **Making Intraday IV Feel Real**: Early synthetic sessions kept IV flat during morning drifts; we added a dedicated deterministic IV process incorporating leverage asymmetry (sharper IV expansion on red bars), candle-range sensitivity, and microstructure noise from `09:30`.
3. **Keeping AI Co-Pilots Deterministic & Fast**: Re-pricing the portfolio across 5 Spot × IV shocks on every staged leg edit needed sub-millisecond performance with zero network latency; we separated deterministic quantitative tools from optional BYOK LLM prose so core risk telemetry works 100% offline.

### Accomplishments We're Proud Of
- Zero proprietary market data dependencies—runs completely client-side with reproducible synthetic scenarios.
- Single-screen cockpit displaying live K-lines + IV overlay, T-Quote Chain with `ATM` markers, Order Basket + Live Positions strip, and Multi-Agent Co-Pilot simultaneously.
- Bilingual **EN / 中文** switching across quotes, charts, risk alerts, and agent diagnostics.
- Verified with Vitest unit tests (`6/6`) covering margin math, next-minute execution, 80% opening cap enforcement, 14:55 decision gate behavior, replay compression presets, and intraday IV dynamics.

### What's Next for OptionsArena AI
- Multi-expiry calendar spread & strangle templates inside the T-Quote chain.
- Scenario authoring studio for educators and prop-desk training cohorts.
- Automated post-session replay heatmaps highlighting peak Gamma/margin turning points.

---

## Built With
`typescript` `react` `tailwindcss` `vite` `vitest` `black-scholes` `multi-agent-systems` `fintech`

---

## Links & Media
- **GitHub Repository**: https://github.com/qic86053-code/options-arena-ai
- **Demo Video (2:00)**: https://youtu.be/YkW2BLnv0TI
- **Gallery Screenshots**:
  - `screenshots/1_risk_sentinel_danger.png` — Pre-trade 18-lot Sell Put blocked by Risk Sentinel (`82.02% > 80%` cap & Spot/IV stress matrix)
  - `screenshots/2_live_cockpit_coach.png` — Live `1m` K-line + dynamic `+IV` curve + `Positions (1)` + Behavioral Coach 4-dimension scorecard
  - `screenshots/3_agent_trace_audit.png` — Deterministic Multi-Agent `Trace (3)` JSON tool-call audit log
- **Submission Page**: https://zyrelyx-global-ai-hackathon.devpost.com/

---

## Submission Checklist Before Dec 31, 2026
- [x] Push `projects/options-arena-ai` to a **public GitHub repository** (`MIT` license included).
- [x] Deploy `dist/` to Vercel.
- [x] Record a 2-minute demo video and upload to YouTube (`https://youtu.be/YkW2BLnv0TI`).
- [x] Extract 3 high-resolution PNG screenshots (`screenshots/`).
- [ ] Paste the sections above + Vercel live URL into [Zyrelyx Global AI Hackathon on Devpost](https://zyrelyx-global-ai-hackathon.devpost.com/) and submit before **Dec 31, 2026**.
