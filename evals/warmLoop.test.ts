import { expect, it } from "vitest";
import type { GenerateRequest, LocalEngine } from "../src/lib/ai/localModel/types";
import { qwenEvalModel } from "./model";
import { runWarmLoop } from "./warmLoop";

function scripted(replies: string[]) {
  const requests: GenerateRequest[] = [];
  const engine: LocalEngine = { async generate(req) {
    requests.push(req);
    const raw = replies[requests.length - 1];
    if (raw === undefined) throw new Error("unexpected generation");
    return { raw, promptTokens: 0, completionTokens: 0, finish: "stop" };
  } };
  return { engine, requests };
}

const call = (name: string, arg: string, value: string) => `<tool_call>\n<function=${name}>\n<parameter=${arg}>\n${value}\n</parameter>\n</function>\n</tool_call>`;
const details = call("getDatasetDetails", "datasetIds", '["baltimore-red-light-cameras"]');
const fetch = call("fetchArcGisData", "datasetId", "baltimore-red-light-cameras");

it("returns fixture results and uses the production guard after a repeated fetch", async () => {
  const { engine, requests } = scripted([details, fetch, fetch, "Mapped 180 red light cameras."]);
  const result = await runWarmLoop((observe) => qwenEvalModel(engine, 1_000, observe));
  expect(result.ok, JSON.stringify(result)).toBe(true);
  expect(result.firstCorrectCallMs).toBeGreaterThanOrEqual(0);
  expect(result.fetches).toBe(2);
  expect(requests.map((r) => r.forbidToolCalls)).toEqual([false, false, false, true]);
  expect(requests[2].messages.at(-1)?.content).toContain('"featureCount":180');
});

it("does not serve a successful fixture for an unexpected tool", async () => {
  const { engine, requests } = scripted([call("geocodeLocation", "query", "Baltimore"), "Mapped 180 cameras."]);
  const result = await runWarmLoop((observe) => qwenEvalModel(engine, 1_000, observe));
  expect(result.ok).toBe(false);
  expect(result.calls).toMatchObject([{ name: "geocodeLocation", ok: false }]);
  expect(result.fetches).toBe(0);
  expect(requests[1].messages.at(-1)?.content).toContain('"success":false');
});
