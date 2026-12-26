import { abortedWith, type GenerateResult } from "../../src/lib/ai/localModel/types";
import type { LfmDtype } from "./config";
import type { LfmRequest } from "./engine";
import type { Request, Response } from "./worker";

type Command = Extract<Request, { type: "load" }> | Extract<Request, { type: "generate" }> | Extract<Request, { type: "reset" }>;

export function createLfmClient() {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  let next = 1;
  const pending = new Map<number, (response: Response) => void>();
  let fatal: string | undefined;
  worker.onmessage = ({ data }: MessageEvent<Response>) => pending.get(data.id)?.(data);
  function fail(message: string) {
    fatal = message;
    worker.terminate();
    for (const [id, finish] of pending) finish({ id, error: message });
  }
  worker.onerror = (e) => fail(e.message || "LFM3 worker crashed.");

  function send(msg: Omit<Extract<Command, { type: "load" }>, "id"> | Omit<Extract<Command, { type: "generate" }>, "id"> | { type: "reset" }, signal?: AbortSignal) {
    if (fatal) return Promise.reject(new Error(fatal));
    if (signal?.aborted) return Promise.reject(abortedWith());
    const id = next++;
    return new Promise<Response>((resolve, reject) => {
      const abort = () => worker.postMessage({ id, type: "abort" } satisfies Request);
      pending.set(id, (reply) => {
        pending.delete(id);
        signal?.removeEventListener("abort", abort);
        if (reply.aborted) reject(abortedWith(reply.progress));
        else if (reply.error !== undefined) reject(new Error(reply.error));
        else resolve(reply);
      });
      signal?.addEventListener("abort", abort, { once: true });
      worker.postMessage({ ...msg, id } satisfies Request);
    });
  }

  return {
    load: async (dtype: LfmDtype) => { await send({ type: "load", dtype }); },
    reset: async () => { await send({ type: "reset" }); },
    generate: async (req: LfmRequest, signal?: AbortSignal): Promise<GenerateResult> => (await send({ type: "generate", req }, signal)).result!,
    dispose: () => fail("LFM3 worker closed."),
  };
}