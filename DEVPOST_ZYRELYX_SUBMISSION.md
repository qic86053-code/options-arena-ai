# Devpost Submission Kit — Zyrelyx Global AI Hackathon

> **Target Hackathon**: [Zyrelyx Global AI Hackathon](https://zyrelyx-global-ai-hackathon.devpost.com/)  
> **Prize Pool**: $15,000 Cash  
> **Deadline**: December 31, 2026  

---

## Project Name
**OptionsArena AI**

## Elevator Pitch (<= 200 characters)
A browser-native multi-agent options trading terminal combining an institutional SSE/SZSE margin & zero-look-ahead simulator with real-time Spot×IV stress-test, EOD, and behavioral coach agents.

---

## About the Project (Inspiration, What It Does, How We Built It)

### Inspiration
Retail and aspiring quantitative traders rarely get a safe sandbox to experience how nonlinear options Greeks, sudden implied-volatility spikes, and exchange margin calls interact intraday—without risking real capital or inheriting look-ahead bias from static backtests. Even fewer platforms pair real-time risk simulation with transparent AI agents whose exact mathematical reasoning and tool calls can be audited step by step.

### What It Does
**OptionsArena AI** is a pure browser-based institutional options risk simulator and Multi-Agent Co-Pilot:
- **Authentic Options Risk Engine**: Implements the SSE/SZSE short-option maintenance margin formula with a `1.05` broker safety factor, an `80%` pre-trade opening margin cap, an `85%` short-open block, and a `95%` forced-liquidation circuit breaker.
- **Zero Look-Ahead Intraday Execution**: Orders placed at minute $t$ execute cleanly at minute $t+1$ with synthetic Black-Scholes bid/ask slippage and contract commissions.
- **Five Synthetic Stress Scenarios & Blind-Date Mode**: Practice across a *Black Swan Flash Crash*, *Theta Chop Range*, *Expiry Pin & Gamma Sprint*, *V-Reversal Whipsaw*, or hidden *Blind-Date Mystery Session*.
- **14:55 EOD Decision Gate**: Automatically pauses open accounts 5 minutes before close so traders must weigh flattening overnight gap risk vs. holding into expiry.
- **Three Auditable Co-Pilot Agents + Agent Trace**:
  1. **Risk Sentinel** — Computes net portfolio $\Delta, \Gamma, \Theta, \nu$ and runs a live 9-cell Spot (`-3% / 0% / +3%`) × IV (`-5% / 0% / +5%`) margin & P&L stress matrix across both live holdings and staged basket legs.
  2. **EOD Strategist** — Generates tail-window exposure recommendations (`Flatten All`, `Trim 50%`, or `Hold with Alert`) grounded in live Gamma/Theta ratios.
  3. **Behavioral Coach** — Scores every session from `0–100` across *Discipline*, *Risk Control*, *Timing*, and *Greeks Balance*, with optional BYOK (Bring Your Own Key) OpenAI-compatible LLM narrative feedback.

### How We Built It
- **Frontend & Engine**: React 18, TypeScript (`strict: true`), Tailwind CSS, Vite (`base: './'` static output), and Vitest unit tests.
- **Deterministic Pricing & Simulation**: Pure TypeScript Black-Scholes pricing (`src/lib/bsPricing.ts`), deterministic synthetic intraday path generators (`src/lib/scenarios.ts`), and stateful minute-by-minute order/margin ledger (`src/lib/simEngine.ts`).
- **Explainable Agent Bus**: Every agent evaluation records structured inputs, computed metrics, and conclusions into a live **Agent Trace** inspector (`src/lib/agents.ts`, `src/components/AgentCoPilotPanel.tsx`).

### Challenges We Ran Into
1. **Preventing Pre-Trade Blind Spots**: Traders often discover margin spikes only *after* a fill. We integrated pre-trade margin projection into both the Order Basket and the Risk Sentinel's 9-cell Spot × IV matrix so traders see breach scenarios *before* clicking Submit.
2. **Keeping AI Co-Pilots Deterministic & Fast**: Running 9 Black-Scholes portfolio re-pricings on every staged leg edit needed sub-millisecond performance with zero network latency; we separated deterministic quantitative tools from optional BYOK LLM prose so core risk telemetry works 100% offline.

### Accomplishments We're Proud Of
- Zero proprietary market data dependencies—runs completely client-side with reproducible synthetic scenarios.
- Bilingual **EN / 中文** switching across quotes, charts, risk alerts, and agent diagnostics.
- Verified with Vitest unit tests covering margin math, next-minute execution, 80% opening cap enforcement, 14:55 decision gate behavior, and multi-agent traces.

### What's Next for OptionsArena AI
- Multi-expiry calendar spread & strangle templates inside the T-Quote chain.
- Scenario authoring studio for educators and prop-desk training cohorts.
- Automated post-session replay heatmaps highlighting peak Gamma/margin turning points.

---

## Built With
`typescript` `react` `tailwindcss` `vite` `vitest` `black-scholes` `multi-agent-systems` `fintech`

---

## 2-Minute Demo Video Script
- **0:00–0:20 — Hook & Problem**: Show the dark institutional terminal (`OptionsArena AI`) and explain why options traders blow up on hidden Gamma/IV margin spikes rather than direction alone.
- **0:20–0:50 — Staging & Risk Sentinel**: Click Sell (`S`) on Put & Call legs in the T-Quote chain; show the **Order Basket** projected margin vs. the `80%` opening cap and **Risk Sentinel**'s live 9-cell Spot × IV matrix warning about `-3% Spot / +5% IV`.
- **0:50–1:25 — Intraday Replay & 14:55 EOD Strategist**: Submit the basket, step forward with `+1m` / `Play` into the *Black Swan Flash Crash*, watch the next-minute fill, live risk meter climbing, and hit the `14:55` EOD pause where **EOD Strategist** recommends flattening vs. carrying overnight.
- **1:25–1:50 — Behavioral Coach & Agent Trace**: Open **Coach** to show the 4-dimension scorecard (*Discipline*, *Risk Control*, *Timing*, *Greeks Balance*), then switch to **Trace** to prove every AI insight is backed by deterministic tool telemetry. Mention optional BYOK LLM enhancement and `EN / 中文` toggle.
- **1:50–2:00 — Close**: Show CSV export and static single-bundle architecture ready for anyone to practice risk-first options trading in the browser.

---

## Submission Checklist Before Dec 31, 2026
- [ ] Push `projects/options-arena-ai` to a **public GitHub repository** (`MIT` license included).
- [ ] Deploy `dist/` (via GitHub Pages, Cloudflare Pages, or Vercel — `vite.config.ts` uses `base: './'`).
- [ ] Record a 2-minute screen-capture demo video following the script above and upload to YouTube/Vimeo.
- [ ] Paste the sections above into [Zyrelyx Global AI Hackathon on Devpost](https://zyrelyx-global-ai-hackathon.devpost.com/) with screenshots and submit before **Dec 31, 2026**.
