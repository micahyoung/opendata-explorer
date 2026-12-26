import manifest from "./manifest.json";
import { CACHE_NAME, entriesFor, relativePath, WEIGHTS_ROUTE, type EvalModel, type WeightEntry } from "./select";

export interface SeedReport {
  seeded: string[];
  alreadyCached: string[];
  /** Not in the local weights directory; the engine downloads these itself as usual. */
  missing: string[];
}

/**
 * Eval bootstrap: fills this browser's `transformers-cache` for the selected model from the gitignored local weights directory, so a
 * fresh profile (a new devtools session, a new origin, a cleared cache) starts without a multi-GB download. Entries already cached at
 * the manifest's size are left alone; files the directory lacks are reported and left to the normal download path. Fetch it with
 * `npm run eval:weights`.
 */
export async function seedModelCache(model: EvalModel, log: (line: string) => void = console.log): Promise<SeedReport> {
  const report: SeedReport = { seeded: [], alreadyCached: [], missing: [] };
  const cache = await caches.open(CACHE_NAME);
  const cached = new Map<string, number>();
  for (const req of await cache.keys()) cached.set(req.url, Number((await cache.match(req))?.headers.get("content-length") ?? -1));

  for (const entry of entriesFor(manifest as WeightEntry[], model)) {
    if (cached.get(entry.url) === entry.bytes) {
      report.alreadyCached.push(entry.url);
      continue;
    }
    const res = await fetch(WEIGHTS_ROUTE + relativePath(entry.url));
    if (res.status === 404 || !res.body) {
      report.missing.push(entry.url);
      continue;
    }
    if (!res.ok) throw new Error(`Weights server returned ${res.status} for ${entry.url}`);
    const size = Number(res.headers.get("content-length"));
    if (size !== entry.bytes) {
      throw new Error(`Local weights file for ${entry.url} is ${size} bytes, expected ${entry.bytes}. Delete it and run \`npm run eval:weights\`.`);
    }
    // Streamed straight into Cache Storage: the multi-GB files are never held in memory.
    await cache.put(entry.url, new Response(res.body, { status: 200, headers: { "content-length": String(entry.bytes), "content-type": entry.type } }));
    report.seeded.push(entry.url);
  }
  log(`weights bootstrap (${model}): ${report.seeded.length} seeded, ${report.alreadyCached.length} already cached, ${report.missing.length} not in evals/.weights`);
  return report;
}
