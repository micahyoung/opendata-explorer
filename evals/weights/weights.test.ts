import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readManifest, resolveWeightFile } from "./node";
import { entriesFor, relativePath } from "./select";

describe("manifest", () => {
  const manifest = readManifest();
  const bytes = (model: Parameters<typeof entriesFor>[1]) => entriesFor(manifest, model).reduce((n, e) => n + e.bytes, 0);

  it("selects only the files a model loads", () => {
    const urls = (m: Parameters<typeof entriesFor>[1]) => entriesFor(manifest, m).map((e) => e.url);
    expect(urls("qwen-fp16").every((u) => u.includes("Qwen3.5") || u.includes("cdn.jsdelivr.net"))).toBe(true);
    expect(urls("lfm3-q4f16").some((u) => u.includes("model_fp16"))).toBe(false);
    expect(urls("lfm3-fp16").some((u) => u.includes("model_q4f16"))).toBe(false);
    expect(urls("lfm3-q4f16").some((u) => u.endsWith("tokenizer.json"))).toBe(true);
    expect(urls("lfm3-fp16").some((u) => u.endsWith("tokenizer.json"))).toBe(true);
  });

  it("sizes match the documented weights", () => {
    expect(bytes("lfm3-q4f16") / 1e9).toBeGreaterThan(1.0);
    expect(bytes("lfm3-q4f16") / 1e9).toBeLessThan(1.3);
    expect(bytes("lfm3-fp16") / 1e9).toBeGreaterThan(3.5);
    expect(bytes("qwen-fp16") / 1e9).toBeGreaterThan(5.4);
  });

  it("has unique URLs that map to unique, host-rooted paths", () => {
    const paths = manifest.map((e) => relativePath(e.url));
    expect(new Set(paths).size).toBe(manifest.length);
    expect(paths.every((p) => !p.startsWith("/") && !p.includes(".."))).toBe(true);
  });
});

describe("relativePath", () => {
  it("roots the path at the host and refuses non-https URLs", () => {
    expect(relativePath("https://huggingface.co/a/b/resolve/main/x.onnx")).toBe("huggingface.co/a/b/resolve/main/x.onnx");
    expect(() => relativePath("http://huggingface.co/a")).toThrow();
  });
});

describe("resolveWeightFile", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "weights-"));
  mkdirSync(path.join(root, "host.test/dir"), { recursive: true });
  writeFileSync(path.join(root, "host.test/dir/file.bin"), "x");
  writeFileSync(path.join(path.dirname(root), "outside-secret.txt"), "secret");

  it("serves regular files under the root", () => {
    expect(resolveWeightFile(root, "/host.test/dir/file.bin")).toBe(path.join(root, "host.test/dir/file.bin"));
    expect(resolveWeightFile(root, "/host.test/dir/file.bin?x=1")).toBeDefined();
  });

  it("refuses traversal, directories, missing files and bad encodings", () => {
    expect(resolveWeightFile(root, "/../outside-secret.txt")).toBeUndefined();
    expect(resolveWeightFile(root, "/%2e%2e/outside-secret.txt")).toBeUndefined();
    expect(resolveWeightFile(root, "/host.test/dir")).toBeUndefined();
    expect(resolveWeightFile(root, "/host.test/nope")).toBeUndefined();
    expect(resolveWeightFile(root, "/%E0%A4%A")).toBeUndefined();
  });
});
