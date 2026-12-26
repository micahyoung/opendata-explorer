/** Pure helpers shared by the browser seeder and the Node tooling; nothing here touches the DOM or the file system. */
export type EvalModel = "qwen-fp16" | "lfm3-q4f16" | "lfm3-fp16";

export interface WeightEntry {
  /** The exact URL transformers.js caches the file under (Cache API key). */
  url: string;
  bytes: number;
  type: string;
  models: EvalModel[];
}

/** The eval dev server serves the gitignored weights directory read-only under this prefix. */
export const WEIGHTS_ROUTE = "/__eval_weights__/";
export const CACHE_NAME = "transformers-cache";

export const entriesFor = (manifest: readonly WeightEntry[], model: EvalModel) => manifest.filter((e) => e.models.includes(model));

/** `https://host/a/b` becomes `host/a/b`: the file's path under the weights directory, and under WEIGHTS_ROUTE. */
export function relativePath(url: string): string {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error(`Only https weight URLs are supported: ${url}`);
  return u.host + u.pathname;
}
