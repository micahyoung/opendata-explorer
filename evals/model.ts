import { MAX_OUTPUT_TOKENS, MAX_TOOL_RESULT_CHARS, MODEL_ID } from "../src/config/localModel";
import type { LanguageModelPrompt } from "../src/lib/ai/localModel/aiTypes";
import { engineClient } from "../src/lib/ai/localModel/engineClient";
import { createQwenLanguageModel } from "../src/lib/ai/localModel/qwenModel";
import type { GenerateResult, LocalEngine } from "../src/lib/ai/localModel/types";
import { generateWithTimeout } from "./generateWithTimeout";
import { classify, qwenMessages } from "./prompt";

export const resetSelected = () => engineClient.reset();

export async function decision(prompt: LanguageModelPrompt, timeoutMs: number, maxTokens = MAX_OUTPUT_TOKENS, reset = true) {
  if (reset) await resetSelected();
  const result = await generateWithTimeout(engineClient, { messages: qwenMessages(prompt), thinking: false, maxTokens }, timeoutMs);
  return { ...result, outcome: classify(result.raw) };
}

export type Observe = (result: GenerateResult, callsForbidden?: boolean) => void;
export function selectedLanguageModel(timeoutMs: number, observe: Observe) {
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