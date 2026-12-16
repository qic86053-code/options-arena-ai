# OptionsArena AI — Multi-Agent Options Risk & Simulation Terminal

**OptionsArena AI** is an interactive, client-side Multi-Agent Options Risk & Simulation Terminal built for **Zyrelyx Global AI Hackathon** (`https://zyrelyx-global-ai-hackathon.devpost.com/`).

It combines an authentic institutional **SSE/SZSE-style short-option margin and risk engine** with **three explainable, stateful AI Co-Pilot Agents** and a full **Agent Trace** inspector — running 100% deterministically in the browser with optional BYOK (Bring Your Own Key) OpenAI-compatible LLM narrative enhancement.

> ⚠️ **Educational & Research Simulation Disclaimer**: OptionsArena AI uses synthetic intraday market scenarios generated locally via deterministic jump-diffusion + Black-Scholes option pricing models. No live brokerage execution, real market data feeds, or financial advice are provided.

---

## Key Capabilities

### 1. Institutional Options Margin & Risk Engine (`src/lib/bsPricing.ts`, `src/lib/simEngine.ts`)
- **Authentic Short-Option Margin Formula** (SSE/SZSE institutional methodology with 1.05 broker safety factor):
  $$\text{Margin}_{\text{short}} = \left[ P_{\text{opt}} + \max(0.12 \cdot S - \text{OTM},\; 0.07 \cdot K_{\text{ref}}) \right] \times M \times 1.05$$
  where $K_{\text{ref}} = S$ for Calls and $K$ for Puts, Put margin is capped at $K \times M \times 1.05$, and long options carry zero maintenance margin.
- **Two-Layer Risk Controls**:
  - **80% Opening Cap**: Pre-trade preview and hard block if projected initial margin / net equity exceeds `80%`.
  - **85% / 95% Intraday Risk Tiers**: Short opening is blocked above `85%`; forced liquidation is triggered above `95%` (or simulated net equity $\le 0$).
- **Zero Look-Ahead Execution**:
  - Orders submitted at minute $t$ stay pending until minute $t+1$ opens, simulating realistic next-minute midpoint/slippage fills and transaction fees.
- **14:55 EOD Decision Pause**:
  - If open positions exist at `14:55`, simulation pauses cleanly so the trader can flatten before close (`Flatten All`) or carry overnight with AI risk stress feedback. If the account is already flat, simulation auto-completes seamlessly at `15:00`.
- **Blind-Date Mode**:
  - Hides scenario titles during replay so traders train on price action, Greeks, and risk ratios rather than hindsight.

### 2. Multi-Agent Co-Pilot Architecture (`src/lib/agents.ts`)
Three specialized agents inspect every staged basket, market tick, and completed fill, emitting structured tool-call logs visible inside the **Trace** tab:

1. **Risk Sentinel (`Risk Sentinel`)**
   - Computes real-time portfolio net Delta ($\Delta$), Gamma ($\Gamma$), Theta ($\Theta$), and Vega ($\nu$).
   - Runs a **9-cell Spot $\times$ IV Shock Matrix** (`-3% / 0% / +3%` Spot $\times$ `-5% / 0% / +5%` IV) across existing + staged positions and projects post-shock risk ratios and margin breaches.
2. **EOD Strategist (`EOD Strategist`)**
   - Activates near the `14:55` tail window or elevated risk regimes to evaluate overnight gap exposure, Theta harvest vs. Gamma convexity, and concrete risk-reduction legs (e.g., partial trim or tail hedge).
3. **Behavioral Coach (`Behavioral Coach`)**
   - Evaluates the session across **4 quantitative behavioral dimensions** (`0–100`):
     - `Discipline` (respecting opening caps and limit discipline)
     - `Risk Control` (peak risk ratio and drawdown containment)
     - `Timing` (clean entry/exit spacing and avoiding revenge overtrading)
     - `Greeks Balance` (Delta neutrality and Vega/Gamma hygiene)
   - Supports optional **BYOK OpenAI-compatible LLM coaching** (`src/lib/agents.ts` → `enhanceCoachWithLLM`) directly from browser settings (`localStorage`-free or explicit user key entry, never bundled).

### 3. Five Synthetic Copyright-Free Stress Scenarios (`src/lib/scenarios.ts`)
- **Black Swan Flash Crash** (`flash_crash_boss`) — sudden intraday -4.5% liquidity air pocket + IV spike.
- **Theta Chop Range** (`theta_chop_day`) — mean-reverting rangebound tape ideal for disciplined short-vol harvesting.
- **Expiry Pin & Gamma Sprint** (`expiry_pin_sprint`) — late-session strike pin followed by high-Gamma whipsaw.
- **V-Reversal Whipsaw** (`v_reversal_whipsaw`) — morning selloff trapping short Calls/Puts followed by vertical afternoon squeeze.
- **Blind-Date Mystery Session** (`blind_random`) — deterministic hidden seed concealing scenario metadata until reveal.

### 4. Bilingual UI (`EN / 中文`) & Complete Audit Trail
- Instant `EN / 中文` switcher in the top bar.
- Downloadable execution fills CSV (`exportFillsCsv`) for external review.

---

## Tech Stack
- **Frontend**: React 18, TypeScript (`strict: true`), Tailwind CSS, Lucide Icons
- **Build & Test**: Vite (`base: './'` for static hosting on GitHub Pages / Cloudflare Pages / Vercel), Vitest (`npm test`)

---

## Quick Start

```bash
# Install dependencies
npm install

# Run unit tests (margin formula, execution, EOD pause, multi-agent traces)
npm test

# Type-check and build static bundle into dist/
npm run build

# Preview production build locally
npm run preview
```

---

## Project Structure

```text
src/
├── lib/
│   ├── types.ts          # Domain models (OptionLeg, Order, AgentTrace, BehavioralScores)
│   ├── bsPricing.ts      # Black-Scholes pricing, Greeks & SSE/SZSE short-option margin math
│   ├── scenarios.ts      # 5 synthetic scenarios, strike grids & option chain builder
│   ├── simEngine.ts      # Stateful intraday engine (next-min fills, 80%/85%/95% tiers, 14:55 pause)
│   ├── agents.ts         # Risk Sentinel, EOD Strategist, Behavioral Coach + optional BYOK LLM
│   └── __tests__/
│       └── engine.test.ts
├── components/           # Terminal UI (AccountStrip, PriceChart, OptionChainTable, OrderBasket, AgentCoPilotPanel, Modals)
├── App.tsx
└── main.tsx
```

---

## License
Released under the [MIT License](./LICENSE).
