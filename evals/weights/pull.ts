// Downloads the eval model weights into the gitignored evals/.weights directory (resumable; files already complete are skipped).
//   npm run eval:weights                      the model selected by VITE_EVAL_MODEL (default qwen-fp16)
//   npm run eval:weights -- all               every model (about 10 GB)
//   npm run eval:weights -- lfm3-q4f16 --match tokenizer     only entries whose URL contains the text
import { createWriteStream, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { readManifest, WEIGHTS_DIR } from "./node.ts";
import { entriesFor, relativePath, type EvalModel } from "./select.ts";

const MODELS: EvalModel[] = ["qwen-fp16", "lfm3-q4f16", "lfm3-fp16"];
const args = process.argv.slice(2);
const matchAt = args.indexOf("--match");
const match = matchAt >= 0 ? args[matchAt + 1] : undefined;
const target = args.find((a, i) => !a.startsWith("--") && (matchAt < 0 || i !== matchAt + 1)) ?? process.env.VITE_EVAL_MODEL ?? "qwen-fp16";
if (target !== "all" && !MODELS.includes(target as EvalModel)) {
  console.error(`Unknown model ${target}; use all, ${MODELS.join(", ")}.`);
  process.exit(1);
}

const manifest = readManifest();
const wanted = new Map(
  (target === "all" ? MODELS : [target as EvalModel]).flatMap((m) => entriesFor(manifest, m)).map((e) => [e.url, e] as const),
);
const sizeOf = (file: string) => { try { return statSync(file).size; } catch { return 0; } };

for (const entry of wanted.values()) {
  if (match && !entry.url.includes(match)) continue;
  const dest = path.join(WEIGHTS_DIR, relativePath(entry.url));
  const name = path.basename(dest);
  if (sizeOf(dest) === entry.bytes) { console.log(`have     ${name}`); continue; }
  mkdirSync(path.dirname(dest), { recursive: true });
  const part = `${dest}.part`;
  let have = sizeOf(part);
  if (have > entry.bytes) have = 0;
  const res = await fetch(entry.url, { headers: have ? { range: `bytes=${have}-` } : {} });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${res.statusText} for ${entry.url}`);
  const resumed = res.status === 206;
  console.log(`${resumed ? "resume  " : "download"} ${name} (${(entry.bytes / 1e6).toFixed(1)} MB)`);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(part, { flags: resumed ? "a" : "w" }));
  if (sizeOf(part) !== entry.bytes) throw new Error(`${name}: got ${sizeOf(part)} bytes, expected ${entry.bytes}. Run again to resume.`);
  renameSync(part, dest);
}
console.log(`done: ${WEIGHTS_DIR}`);
