import { createReadStream, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { WEIGHTS_ROUTE, type WeightEntry } from "./select.ts";

/** Gitignored. Mirrors `<host>/<path>` of every cached URL, e.g. huggingface.co/onnx-community/<repo>/resolve/<rev>/onnx/<file>. */
export const WEIGHTS_DIR = fileURLToPath(new URL("../.weights/", import.meta.url));

export const readManifest = (): WeightEntry[] =>
  JSON.parse(readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));

/** Maps a request path under WEIGHTS_ROUTE to a regular file inside `root`, or undefined for anything else (traversal, directories, missing). */
export function resolveWeightFile(root: string, requestPath: string): string | undefined {
  let rel: string;
  try {
    rel = decodeURIComponent(requestPath.split("?")[0]).replace(/^\/+/, "");
  } catch {
    return undefined;
  }
  const file = path.resolve(root, rel);
  if (!file.startsWith(path.resolve(root) + path.sep)) return undefined;
  try {
    return statSync(file).isFile() ? file : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Serves WEIGHTS_DIR read-only to the eval page so its bootstrap can fill the browser's Cache Storage without downloading.
 * Dev-server only, GET/HEAD only, and confined to the directory: the server listens on the LAN.
 */
export function evalWeights(root = WEIGHTS_DIR): Plugin {
  return {
    name: "eval-weights",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(WEIGHTS_ROUTE, (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        const file = resolveWeightFile(root, req.url ?? "");
        if (!file) {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader("content-length", statSync(file).size);
        res.setHeader("content-type", "application/octet-stream");
        res.setHeader("cache-control", "no-store");
        if (req.method === "HEAD") return res.end();
        createReadStream(file).on("error", () => res.destroy()).pipe(res);
      });
    },
  };
}
