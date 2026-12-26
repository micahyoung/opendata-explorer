import { expect, it } from "vitest";
import { logToPage, STEP_TIMEOUT_MS } from "./harness";
import { resetSelected, selectedLanguageModel } from "./model";
import { runWarmLoop } from "./warmLoop";

const timeoutMs = 900_000;
it("warm/Baltimore details → fixture fetch → grounded count", async ({ annotate, task }) => {
  await resetSelected();
  try {
    const result = await runWarmLoop(
      (observe) => selectedLanguageModel(STEP_TIMEOUT_MS, observe), AbortSignal.timeout(timeoutMs - 20_000),
    );
    const { ok, traces, ...rest } = result;
    const measurement = {
      ok,
      ...rest,
      steps: traces.map(({ trace, callsForbidden }) => ({
        callsForbidden, ms: trace?.ms, prefillMs: trace?.prefillMs, decodeMs: trace?.decodeMs,
        reusedTokens: trace?.reusedTokens, fedTokens: trace?.fedTokens, coldReason: trace?.coldReason,
      })),
    };
    Object.assign(task.meta, { eval: measurement });
    const detail = JSON.stringify(measurement);
    await annotate(detail);
    logToPage("warm/Baltimore", ok, detail);
    expect(ok, detail).toBe(true);
  } finally {
    await resetSelected();
  }
}, timeoutMs);
