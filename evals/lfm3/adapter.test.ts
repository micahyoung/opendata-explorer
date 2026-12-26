import { expect, it } from "vitest";
import { buildPrompt, functionTools } from "../prompt";
import { selectModel } from "./config";
import { createLfmLanguageModel, lfmRequest } from "./model";

it("preserves structured calls, native tool roles and shared schemas", () => {
  const request = lfmRequest(buildPrompt("Baltimore cameras", [{
    tool: "getDatasetDetails", input: { datasetIds: ["baltimore-red-light-cameras"] }, output: { success: true },
  }]), functionTools, 128);
  expect(request.messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "tool"]);
  expect(request.messages[2].tool_calls).toEqual([{
    function: { name: "getDatasetDetails", arguments: { datasetIds: ["baltimore-red-light-cameras"] } },
  }]);
  expect(request.messages[3]).toEqual({ role: "tool", tool_call_id: "call_1", content: '{"success":true}' });
  expect(request.tools.find((t) => t.function.name === "getDatasetDetails")?.function.parameters)
    .toEqual(functionTools.find((t) => t.name === "getDatasetDetails")?.inputSchema);
});

it("parses the LFM3 template's XML call into the SDK and forwards the tool ban", async () => {
  const model = createLfmLanguageModel(async (req) => {
    expect(req.forbidToolCalls).toBe(false);
    return {
      raw: '<tool_call>\n<function=getDatasetDetails>\n<parameter=datasetIds>\n["baltimore-red-light-cameras"]\n</parameter>\n</function>\n</tool_call>',
      promptTokens: 50, completionTokens: 15, finish: "stop",
    };
  });
  const result = await model.doGenerate({ prompt: buildPrompt("Baltimore cameras"), tools: functionTools });
  expect(result.finishReason.unified).toBe("tool-calls");
  expect(result.content).toEqual([{
    type: "tool-call", toolName: "getDatasetDetails", input: '{"datasetIds":["baltimore-red-light-cameras"]}', toolCallId: "call_1",
  }]);
  const guarded = createLfmLanguageModel(async (req) => {
    expect(req.forbidToolCalls).toBe(true);
    return { raw: "Mapped 180 cameras.", promptTokens: 50, completionTokens: 5, finish: "stop" };
  });
  expect((await guarded.doGenerate({ prompt: buildPrompt("Baltimore cameras"), toolChoice: { type: "none" } })).content)
    .toEqual([{ type: "text", text: "Mapped 180 cameras." }]);
});

it("rejects an unrecognized model selector instead of silently benchmarking the default", () => {
  expect(selectModel()).toBe("qwen-fp16");
  expect(selectModel("lfm3-fp16")).toBe("lfm3-fp16");
  expect(() => selectModel("lfm3-int4")).toThrow("Unknown eval model");
});
