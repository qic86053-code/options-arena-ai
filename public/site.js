// Mounts the Open Agentic Web browser runtime inside OptionsArena AI.
// Shares live simulator state & validation with React via window.__OPTIONS_ARENA_API__.
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING =
    "Welcome to OptionsArena AI! I can inspect the live synthetic option chain and Greeks, run the Risk Sentinel Spot×IV stress matrix, explain your Behavioral Coach scorecard, stage legs into the Order Basket, step the intraday clock forward, or queue a simulated order after your confirmation.";

  static DIALOGS = {
    submit_order_basket: {
      title: "Queue this simulated option order?",
      sentence:
        "This submits the staged basket for simulated next-minute execution (zero look-ahead) with synthetic slippage and commission. No real money or brokerage account is connected.",
      confirm: "Submit simulated order",
      decline: "Keep editing basket",
    },
  };

  static engine = null;
  static booting = false;

  static async start() {
    if (AssistantMount.engine || AssistantMount.booting) {
      return AssistantMount.engine;
    }
    AssistantMount.booting = true;
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      const appEl = document.querySelector("#agent-app");
      if (appEl) {
        ChatFollow.start(appEl);
      }
      const needsKey = AssistantMount.needsKey(booted.engine);
      if (status) {
        status.textContent = needsKey
          ? "Runtime ready. Add your Otari / OpenRouter / OpenAI-compatible API key in AI model settings below to chat."
          : "Assistant connected to the live OptionsArena AI terminal.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent =
          "The assistant runtime could not load. You can still trade directly in the simulator above.";
      }
      console.error("OptionsArena AI assistant startup failed:", error);
      return null;
    } finally {
      AssistantMount.booting = false;
    }
  }

  static needsKey(engine) {
    return (
      !engine.mockLLM &&
      !engine.publisherFundedLLM &&
      (!engine.byokKey || engine.byokKey === "demo")
    );
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    const pageOrigin = new URL(document.URL).origin;
    const list = Array.isArray(items) ? items : [];
    const customItems = list.filter(
      (item) => item.origin === pageOrigin && AssistantMount.DIALOGS[item.action]
    );
    if (customItems.length === 0) {
      return AssistantMount.defaultReview ? AssistantMount.defaultReview(items) : false;
    }
    if (list.length !== 1) {
      throw new Error("Order submission must be confirmed on its own, not bundled with other actions.");
    }
    const item = customItems[0];
    const api = window.__OPTIONS_ARENA_API__;
    const check = api ? api.checkSubmitBasket(item.arguments || {}) : { ok: false, reason: "Simulator API unavailable." };
    if (!check.ok) {
      throw new Error(check.reason || "Order failed preflight margin check.");
    }
    const details = {
      "Staged Legs": check.legsSummary,
      "Net Premium Cash Flow": String(check.netPremiumCashFlow),
      "Post Opening Risk": `${check.postOpeningRiskPct}% (cap 80%)`,
      "Post Live Risk": `${check.postLiveRiskPct}% (85% block / 95% liq)`,
      "Risk Sentinel Verdict": check.sentinelLevel,
      "Worst Spot×IV Shock": check.worstStressScenario,
    };
    return await new Promise((resolve) => {
      const copy = AssistantMount.DIALOGS[item.action];
      const dialog = document.createElement("dialog");
      dialog.className = "assistant-review";
      dialog.setAttribute("aria-labelledby", "assistant-review-title");

      const heading = document.createElement("h2");
      heading.id = "assistant-review-title";
      heading.textContent = copy.title;
      heading.tabIndex = -1;
      heading.autofocus = true;

      const sentence = document.createElement("p");
      sentence.textContent = copy.sentence;

      const dl = document.createElement("dl");
      for (const [label, value] of Object.entries(details)) {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = String(value);
        dl.append(dt, dd);
      }

      const tech = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Technical details";
      const pre = document.createElement("pre");
      pre.textContent = `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`;
      tech.append(summary, pre);

      const confirmBtn = document.createElement("button");
      confirmBtn.textContent = copy.confirm;
      confirmBtn.style.cssText =
        "background:#0891b2;color:#fff;border:none;border-radius:8px;padding:7px 14px;font-weight:600;cursor:pointer;";
      confirmBtn.addEventListener("click", () => dialog.close("confirm"));

      const declineBtn = document.createElement("button");
      declineBtn.className = "assistant-decline";
      declineBtn.textContent = copy.decline;
      declineBtn.style.cursor = "pointer";
      declineBtn.addEventListener("click", () => dialog.close("decline"));

      dialog.addEventListener("close", () => {
        const ok = dialog.returnValue === "confirm";
        dialog.remove();
        resolve(ok);
        if (document.activeElement === document.body || document.activeElement === null) {
          document.querySelector("#ns-input")?.focus();
        }
      });

      dialog.append(heading, sentence, dl, tech, confirmBtn, declineBtn);
      document.body.append(dialog);
      dialog.showModal();
    });
  }
}
