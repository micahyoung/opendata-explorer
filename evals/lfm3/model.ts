import type { LanguageModelV3 } from "@ai-sdk/provider";
import { MAX_OUTPUT_TOKENS, MAX_TOOL_RESULT_CHARS } from "../../src/config/localModel";
import type { FunctionTool, LanguageModelPrompt } from "../../src/lib/ai/localModel/aiTypes";
import type { GenerateResult } from "../../src/lib/ai/localModel/types";
import { LFM_ID } from "./config";
import type { LfmRequest } from "./engine";
import { lfmMessages, lfmTools, parseLfmOutput } from "./prompt";

export const lfmRequest = (prompt: LanguageModelPrompt, tools: FunctionTool[], maxTokens = MAX_OUTPUT_TOKENS, forbidToolCalls = false): LfmRequest => ({
  messages: lfmMessages(prompt, MAX_TOOL_RESULT_CHARS), tools: lfmTools(tools), maxTokens, forbidToolCalls,
});

/** Eval-only AI SDK adapter: the benchmark uses generate, not the streaming chat UI. */
export function createLfmLanguageModel(generate: (req: LfmRequest, signal?: AbortSignal) => Promise<GenerateResult>): LanguageModelV3 {
  let callSeq = 0;
  return {
    specificationVersion: "v3", modelId: LFM_ID, provider: "local-lfm3", supportedUrls: {},
    async doGenerate(options) {
      const tools = (options.tools ?? []).filter((t): t is FunctionTool => t.type === "function");
      const result = await generate(lfmRequest(options.prompt, tools, options.maxOutputTokens, options.toolChoice?.type === "none"), options.abortSignal);
      const { text, calls } = parseLfmOutput(result.raw, tools);
      return {
        content: [
          ...(text ? [{ type: "text" as const, text }] : []),
          ...calls.map((c) => ({ type: "tool-call" as const, toolName: c.name, input: JSON.stringify(c.input), toolCallId: `call_${++callSeq}` })),
        ],
        usage: {
          inputTokens: { total: result.promptTokens, noCache: result.trace?.fedTokens, cacheRead: result.trace?.reusedTokens, cacheWrite: undefined },
          outputTokens: { total: result.completionTokens, text: result.completionTokens, reasoning: undefined },
        },
        finishReason: { unified: calls.length ? "tool-calls" : result.finish, raw: result.finish },
        warnings: [],
      };
    },
    async doStream() { throw new Error("The eval-only LFM3 adapter supports doGenerate only."); },
  };
}
