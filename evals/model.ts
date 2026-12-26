import { MAX_OUTPUT_TOKENS, MAX_TOOL_RESULT_CHARS, MODEL_ID } from "../src/config/localModel";
import type { LanguageModelPrompt } from "../src/lib/ai/localModel/aiTypes";
import { engineClient } from "../src/lib/ai/localModel/engineClient";
import { createQwenLanguageModel } from "../src/lib/ai/localModel/qwenModel";
import type { GenerateResult, LocalEngine } from "../src/lib/ai/localModel/types";
import { generateWithTimeout } from "./generateWithTimeout";
import { createLfmClient } from "./lfm3/client";
import { selectModel } from "./lfm3/config";
import { createLfmLanguageModel, lfmRequest } from "./lfm3/model";
import { classify, functionTools, qwenMessages } from "./prompt";

export const selection = selectModel(import.meta.env.VITE_EVAL_MODEL);
let lfm: ReturnType<typeof createLfmClient> | undefined;

export async function loadSelectedLfm() {
  lfm = createLfmClient();
  await lfm.load(selection === "lfm3-fp16" ? "fp16" : "q4f16");
}

export function disposeSelectedLfm() {
  lfm?.dispose();
  lfm = undefined;
}

export const resetSelected = () => lfm ? lfm.reset() : engineClient.reset();

export async function decision(prompt: LanguageModelPrompt, timeoutMs: number, maxTokens = MAX_OUTPUT_TOKENS, reset = true) {
  if (reset) await resetSelected();
  const result = lfm
    ? await generateWithTimeout(lfm, lfmRequest(prompt, functionTools, maxTokens), timeoutMs)
    : await generateWithTimeout(engineClient, { messages: qwenMessages(prompt), thinking: false, maxTokens }, timeoutMs);
  // Both native templates use the same XML tool tags and the same argument schemas.
  return { ...result, outcome: classify(result.raw) };
}

export type Observe = (result: GenerateResult, callsForbidden?: boolean) => void;
export function selectedLanguageModel(timeoutMs: number, observe: Observe) {
  if (lfm) {
    const engine = lfm;
    return createLfmLanguageModel(async (req, signal) => {
      const result = await generateWithTimeout(engine, req, timeoutMs, signal);
      observe(result, req.forbidToolCalls);
      return result;
    });
  }
  return qwenEvalModel(engineClient, timeoutMs, observe);
}

export function qwenEvalModel(engine: LocalEngine, timeoutMs: number, observe: Observe) {
  return createQwenLanguageModel({
    engine: { async generate(req, signal) {
      const result = await generateWithTimeout(engine, req, timeoutMs, signal);
      observe(result, req.forbidToolCalls);
      return result;
    } },
    modelId: MODEL_ID, maxTokens: MAX_OUTPUT_TOKENS, maxToolResultChars: MAX_TOOL_RESULT_CHARS,
  });
}