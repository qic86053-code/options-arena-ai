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

## About the Project (Inspiration, What It Does, How I Built It)

### Inspiration
I've been trading Chinese ETF options with my own money since 2024. This year I started automating some of my strategies using QMT.

On December 4th, I lost over 50,000 RMB in a single trading day. I was running two strategies. They had different entry rules, but both were selling puts on the same ETF. By the time my stop-loss kicked in, the ETF had already fallen about 4% from my entry.

When I went through the trades that evening, I kept coming back to one question. What would have happened if I had opened half the position?

I can backtest a strategy over a thousand trading days, but that's quite different from sitting in front of a screen, watching a position move against me and having to decide what to do next.

I wanted a place to practice that part of trading without paying for every mistake.

### What it does
OptionsArena AI is a browser-based options trading simulator built around the way I trade.

You can pick an ETF, sell a few options, and see how much margin the position takes up. Before placing the order, you can check what happens if the ETF drops another 3% or implied volatility jumps.

Try selling 18 puts in the demo, then try 9. The difference in risk is much easier to understand when you can see the numbers side by side.

You can also replay a full trading day in 20 minutes. You only see the market up to the current minute, and your orders are filled on the next one.

I connected AI agents to the simulator so you can ask questions about your positions, test different scenarios and review your decisions after the session. The calculations are done by the trading engine. The AI explains the results. If you want to try the risk workflow without entering an API key, click the **No-Key Guided Demo** buttons above the chat to run the exact same live browser engine.

Other agentic websites can also call the risk analysis tools directly.

Everything runs on simulated market data. No brokerage account is needed.

### How I built it
- **Simulator & Risk Engine**: React 18, TypeScript (`strict: true`), Tailwind CSS, Vite, and Vitest (`8/8` tests passing). Black-Scholes pricing (`src/lib/bsPricing.ts`), synthetic 1-minute price and intraday IV paths (`src/lib/scenarios.ts`), and a zero-look-ahead minute-by-minute ledger (`src/lib/simEngine.ts`).
- **Margin & Guardrails**: Implements the SSE/SZSE short-option maintenance margin formula (put margin capped at strike, `1.05` safety factor, `80%` opening cap, `85%` short-open block, `95%` forced-liquidation threshold, and `14:55` end-of-day decision pause).
- **Open Agentic Web Layer**: Official browser runtime (`public/runtime/`), HOCON network (`public/options_arena.hocon`) compiled into `options_arena.network.json`, `agent-manifest.json`, `.well-known/`, and `site-actions.js` exposing 6 page tools (`get_market_state`, `run_stress_test`, `stage_option_leg`, `clear_basket`, `step_simulation`, and confirmation-gated `submit_order_basket`) across 3 agents (`options_arena_coordinator`, `risk_sentinel_specialist`, `behavioral_coach_specialist`).
- **Cross-Origin Bridge**: `bridge/action-bridge.html` and `bridge/bridge-actions.js` (`callerOrigins: ["*"]`) share read-only `get_market_state` and `run_stress_test` using the same deterministic Black-Scholes and SSE/SZSE margin math as the main terminal, while rejecting unsupported contract IDs explicitly.
- **Zero-Key Guided Demo**: Added one-click preset prompts inside `#assistant` that clearly separate the pre-scripted prompt from the live browser engine calculation, so visitors can inspect the 18-lot vs. 9-lot risk math before connecting their own BYOK key.

### Challenges I ran into
1. **Keeping cross-origin bridge math identical to the live terminal**: An early version of `bridge-actions.js` used simplified sample numbers that diverged from the cockpit (reporting 73.4% instead of 82.02% opening risk on 18 short puts). I aligned the bridge to the exact same Black-Scholes and previous-close opening margin formulas and added automated parity tests to keep them locked together.
2. **Keeping human clicks and agent tool calls in sync**: I routed both UI actions and agent tool calls through a single `window.__OPTIONS_ARENA_API__` facade with a `basket.version` check, and added a preflight margin check before the browser confirmation dialog opens on `submit_order_basket`.
3. **Preserving batch multipliers in hypothetical stress tests**: When stress-testing an additional hypothetical leg on top of a multi-batch basket, resetting the batch count dropped existing quantities. I extracted a pure helper (`composeHypotheticalStressLegs`) with a regression test so the staged basket is never altered or undercounted.

### Accomplishments I'm proud of
- Turning a painful live trading mistake into a practical simulator anyone can run in the browser with zero server cost and zero brokerage credentials.
- Passing `build_network.mjs --check` (0 errors, 0 warnings), `8/8` Vitest engine and bridge-parity tests, and the official Stage 1 conformance check (`conformance/check_site.mjs`: `PASS`).

### What's next for OptionsArena AI
- Linking with a peer open agentic website that publishes volatility-regime diagnostics so agents can coordinate across sites.
- Adding a multi-leg strategy scanner (comparing naked puts against defined-risk credit spreads) with interactive CRUSE comparison cards.
- Adding more intraday regimes based on real expiry-week pin risk and IV crush scenarios.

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
