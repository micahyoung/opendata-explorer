import { generateText, stepCountIs, tool } from "ai";
import { expect, it } from "vitest";
import { z } from "zod";
import { baltimoreResult } from "./fixtures/baltimoreRedLightCameras";
import { STEP_TIMEOUT_MS, logToPage } from "./harness";
import { resetSelected, selectedLanguageModel, selection } from "./model";
import type { StepTrace } from "../src/lib/ai/localModel/types";

it("LFM3 native tool call → fixture result → warm answer", async ({ annotate, task }) => {
  expect(selection).not.toBe("qwen-fp16");
  await resetSelected();
  const traces: (StepTrace | undefined)[] = [];
  const result = await generateText({
    model: selectedLanguageModel(STEP_TIMEOUT_MS, (r) => traces.push(r.trace)),
    system: "To answer questions about camera counts, call countCameras once. After receiving its result, answer with the count in plain text.",
    prompt: "How many red light cameras are in Baltimore?",
    tools: { countCameras: tool({
      description: "Get the count of Baltimore red light cameras.",
      inputSchema: z.object({ city: z.literal("Baltimore") }),
      execute: async () => ({ count: baltimoreResult.featureCount }),
    }) },
    maxOutputTokens: 128,
    maxRetries: 0,
    stopWhen: stepCountIs(2),
    abortSignal: AbortSignal.timeout(2 * STEP_TIMEOUT_MS),
  });
  const steps = result.steps.map((s) => ({ calls: s.toolCalls.map((c) => c.toolName), results: s.toolResults.map((r) => r.output), text: s.text }));
  const ok = steps.length === 2 && steps[0].calls.length === 1 && steps[0].calls[0] === "countCameras"
    && steps[0].results.length === 1 && steps[1].calls.length === 0 && /\b180\b/.test(steps[1].text) && (traces[1]?.reusedTokens ?? 0) > 0;
  const measurement = { steps, traces };
  Object.assign(task.meta, { eval: measurement });
  const detail = JSON.stringify(measurement);
  await annotate(detail);
  logToPage("lfm3/smoke", ok, detail);
  expect(ok, detail).toBe(true);
}, 900_000);
