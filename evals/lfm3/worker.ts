import { progressOf, type GenerateResult, type StepProgress } from "../../src/lib/ai/localModel/types";
import type { LfmDtype } from "./config";
import { loadLfm, type LfmRequest } from "./engine";

type Command = { type: "load"; dtype: LfmDtype } | { type: "generate"; req: LfmRequest } | { type: "reset" };
export type Request = { id: number } & (Command | { type: "abort" });
export type Response = { id: number; result?: GenerateResult; error?: string; aborted?: boolean; progress?: StepProgress };

let engine: Awaited<ReturnType<typeof loadLfm>> | undefined;
let generation: { id: number; controller: AbortController } | undefined;
const reply = (response: Response) => self.postMessage(response);

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  if (data.type === "abort") {
    if (data.id === generation?.id) generation.controller.abort();
    return;
  }
  const { id } = data;
  const controller = new AbortController();
  try {
    if (generation) throw new Error("LFM3 is already generating.");
    if (data.type === "load") {
      engine = await loadLfm(data.dtype);
      reply({ id });
    } else {
      if (!engine) throw new Error("LFM3 is not loaded.");
      if (data.type === "reset") {
        await engine.reset();
        reply({ id });
      } else {
        generation = { id, controller };
        reply({ id, result: await engine.generate(data.req, controller.signal) });
      }
    }
  } catch (error) {
    reply({ id, error: error instanceof Error ? error.message : String(error), aborted: controller.signal.aborted, progress: progressOf(error) });
  } finally {
    if (id === generation?.id) generation = undefined;
  }
};
