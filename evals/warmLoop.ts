import { Experimental_Agent as ToolLoopAgent, stepCountIs } from "ai";
import type { LanguageModelV3 } from "@ai-sdk/provider";
import type { StepTrace } from "../src/lib/ai/localModel/types";
import { isRepeatedCall } from "../src/lib/ai/loopGuard";
import { buildSystemPrompt } from "../src/lib/ai/systemPrompt";
import { lookupDatasetDetails, tools } from "../src/lib/ai/tools";
import { baltimoreResult } from "./fixtures/baltimoreRedLightCameras";
import type { Observe } from "./model";
import { gradeFetchById, gradeResultCount, gradeRoute, type Outcome } from "./grade";

const datasetId = baltimoreResult.datasetId;

/** Same AI SDK loop and model adapter as chat, but all tool execution is local and fixture-backed. */
export async function runWarmLoop(createModel: (observe: Observe) => LanguageModelV3, signal?: AbortSignal) {
  const traces: { trace?: StepTrace; callsForbidden: boolean }[] = [];
  const calls: { name: string; ok: boolean; detail: string }[] = [];
  let firstCorrectCallMs: number | undefined;
  let routed = false;
  let fetches = 0;
  const start = performance.now();
  const fixtureTools = Object.fromEntries(Object.entries(tools).map(([name, tool]) => [name, {
    ...tool,
    execute: async (input: Record<string, unknown>) => {
      const outcome: Outcome = { kind: "tool_call", name, input };
      const invalidFetch = name === "fetchArcGisData" && (
        !routed || (typeof input.where === "string" && !/^\s*1\s*=\s*1\s*$/.test(input.where)) ||
        ["minLat", "minLon", "maxLat", "maxLon"].some((k) => input[k] !== undefined) ||
        (typeof input.resultRecordCount === "number" && input.resultRecordCount < baltimoreResult.featureCount)
      );
      const grade = name === "getDatasetDetails" ? gradeRoute(datasetId, outcome)
        : invalidFetch ? { ok: false, detail: "expected an unfiltered Baltimore fetch after dataset details" }
        : gradeFetchById(datasetId, outcome);
      calls.push({ name, ...grade });
      if (!grade.ok) return { success: false, error: grade.detail };
      firstCorrectCallMs ??= Math.round(performance.now() - start);
      if (name === "getDatasetDetails") {
        routed = true;
        return lookupDatasetDetails([datasetId]);
      }
      return { ...baltimoreResult, resultSetId: `call_${++fetches}` };
    },
  }]));

  const agent = new ToolLoopAgent({
    model: createModel((result, callsForbidden) => traces.push({ trace: result.trace, callsForbidden: callsForbidden === true })),
    instructions: buildSystemPrompt(),
    tools: fixtureTools,
    maxRetries: 0,
    stopWhen: stepCountIs(8),
    prepareStep: ({ steps }) => (isRepeatedCall(steps) ? { toolChoice: "none" } : undefined),
  });
  const result = await agent.generate({ prompt: "All red light cameras in Baltimore", abortSignal: signal });
  const last = result.steps.at(-1);
  const text = last?.text ?? "";
  const summary = gradeResultCount(baltimoreResult.featureCount, !text || last?.toolCalls.length ? { kind: "empty" } : { kind: "text", text });
  return {
    ok: routed && fetches > 0 && calls.every((c) => c.ok) && !result.steps.some((s) => s.content.some((p) => p.type === "tool-error")) && summary.ok,
    firstCorrectCallMs, fetches, calls, traces, summary, text,
    ms: Math.round(performance.now() - start),
  };
}
