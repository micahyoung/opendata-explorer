import type { FunctionTool, LanguageModelPrompt } from "../../src/lib/ai/localModel/aiTypes";
import { capResult, parseQwenOutput, resultText } from "../../src/lib/ai/localModel/qwenPrompt";

type TemplateMessage = { role: string; content: string; tool_call_id?: string; tool_calls?: { function: { name: string; arguments: unknown } }[] };

/** Structured chat and tool definitions for the tokenizer's shipped LFM3 Jinja template. */
export function lfmMessages(prompt: LanguageModelPrompt, maxChars: number): TemplateMessage[] {
  return prompt.flatMap<TemplateMessage>((m) => {
    if (m.role === "system") return [{ role: m.role, content: m.content }];
    if (m.role === "tool") return m.content.flatMap((p) => p.type === "tool-result" ? [
      { role: "tool", tool_call_id: p.toolCallId, content: capResult(resultText(p.output), maxChars) },
    ] : []);
    const content = m.content.map((p) => p.type === "text" ? p.text : "").join("");
    if (m.role === "user") return [{ role: m.role, content }];
    const tool_calls = m.content.flatMap((p) => p.type === "tool-call" ? [
      { function: { name: p.toolName, arguments: typeof p.input === "string" ? JSON.parse(p.input) : p.input } },
    ] : []);
    return [{ role: m.role, content, ...(tool_calls.length ? { tool_calls } : {}) }];
  });
}

export const lfmTools = (tools: FunctionTool[]) => tools.map((t) => ({
  type: "function", function: { name: t.name, description: t.description ?? "", parameters: t.inputSchema },
}));

// The pinned LFM3 template uses the same XML call and parameter tags as Qwen, but a native tool role for results.
export const parseLfmOutput = (raw: string, tools: FunctionTool[]) => parseQwenOutput(raw, tools);