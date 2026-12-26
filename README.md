# Opendata Explorer

A zero-backend, conversational GIS for civic open data. Chat in plain language, and the app maps your request to a query against the right dataset's backend, fetches the data, and renders it live on a [MapLibre](https://maplibre.org/) map. There is no server: it's a static single-page app that runs a small language model on your own GPU (via WebGPU) and talks directly, from your browser, to each dataset's data portal.

Full product vision, architecture, and design rationale: [vision.md](vision.md).

## Datasets

The curated catalog lives in [`src/config/datasets/`](src/config/datasets/) — one file per dataset, each a `DatasetDefinition` (Socrata, ArcGIS, or CKAN) validated against [`datasets.schema.ts`](src/config/datasets/datasets.schema.ts). See [vision.md § Architectural Guardrails](vision.md#5-architectural-guardrails) for what qualifies a dataset for curation.

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Frontend framework | React (Vite) — static SPA, no server runtime |
| Chat component | [`assistant-ui`](https://www.assistant-ui.com/) |
| AI orchestration | Vercel AI SDK (`ai` + `@assistant-ui/react-ai-sdk`), with Qwen3.5 2B running in-browser via [Transformers.js](https://huggingface.co/docs/transformers.js) (WebGPU, in a Web Worker) |
| Data sources | Socrata Open Data (SODA API), ArcGIS Hub (FeatureServer REST), and CKAN (DataStore API) |
| Map engine | MapLibre GL JS + `react-map-gl` |
| Client persistence | `localStorage` (optional Socrata app tokens only) and the browser Cache API (model weights) |

## Quick start

```bash
npm install
npm run dev
```

Open the app and press **Download model** in the chat rail to fetch the on-device model (see below). The map works without it.

## On-device model

The assistant is [`onnx-community/Qwen3.5-2B-ONNX-OPT`](https://huggingface.co/onnx-community/Qwen3.5-2B-ONNX-OPT), run entirely in your browser with Transformers.js on WebGPU. Nothing you type is sent to a model provider, and there are no API keys.

Requirements:

- A desktop Chromium browser (Chrome or Edge) with **WebGPU** and the **`shader-f16`** feature. The chat rail runs a capability check and says what is missing.
- A **~5.5 GB one-time download** (fp16 weights), cached by the browser. It only starts when you press **Download model**; on later visits a cached model loads automatically.
- Roughly 5 GB or more of free GPU memory.

Known limits: the first message of a conversation takes about 30–40 seconds to process (later steps reuse the model's KV cache and take a few seconds); replies appear when a step finishes rather than streaming; decoding is greedy. Quantized (smaller) weights were measured to pick wrong datasets, so `fp16` is used until a better quantization is validated — the precision is one constant in [`src/config/localModel.ts`](src/config/localModel.ts). The model's runtime (ONNX Runtime WASM files) is loaded from a CDN.

The tool-calling prompt format and parser are in [`src/lib/ai/localModel/`](src/lib/ai/localModel/).

## Data access

Each dataset declares its own backend (`socrata`, `arcgis`, or `ckan`) — and, for Socrata, its portal `domain` — in its definition under [`src/config/datasets/`](src/config/datasets/). Because Socrata app tokens are portal-specific (a token issued for one portal won't raise rate limits on another), Settings shows one optional app token input per distinct Socrata domain used by the current catalog, derived automatically from the dataset list. It's not required to use the app.

The client enforces a hard cap on result size and a request timeout regardless of what the model requests, to keep the browser tab responsive.

## Privacy

Prompts and conversations never leave your device: the model runs locally. The only network calls are to the dataset portals you query, a one-time download of the model weights from Hugging Face (and the ONNX Runtime WASM files from a CDN), and map tiles. Optional Socrata app tokens are stored in plaintext in `localStorage`; clearing the site's data removes them and the cached model.

## Development

```bash
npm run dev      # start the dev server
npm run dev:lan  # same, but reachable from other machines on your LAN (see below)
npm run build     # typecheck + production build
npm run lint      # oxlint
npm test          # unit tests (offline)
npm run test:live # exemplar live-data regression suite (hits real Socrata/ArcGIS/CKAN endpoints)
npm run eval      # on-device model evals; needs a WebGPU browser pointed at it (see below)
```

### Testing from another machine on your LAN

`npm run dev:lan` binds to `0.0.0.0:5173`. Vite rejects unknown `Host` headers, so by default it also allows any `*.local` name; set `DEV_ALLOWED_HOSTS` (comma-separated) to allow specific hosts instead, e.g. `DEV_ALLOWED_HOSTS=my-mac.local npm run dev:lan`.

- **WebGPU needs a secure context.** `http://<host>.local:5173` isn't one, so on the other machine add that exact origin to `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, set it to Enabled, and relaunch Chrome.
- **The model cache is per-origin.** The ~5.5 GB cache belongs to the exact origin (scheme, host and port), so changing the hostname or port means downloading the model again.

`tests/exemplars.live.test.ts` (`npm run test:live`, run on a schedule by `.github/workflows/live-tests.yml` and kept out of `npm test` so upstream outages don't block CI) runs every hand-written example query from `src/config/datasets/*.ts` against its live backend and asserts each returns at least one feature. It's a smoke test, not a snapshot test — it catches upstream dataset/column renames, not content regressions.

### Evaluating the on-device model

Browser evals use the real on-device model and require WebGPU and cached weights. They are separate from `npm test` and CI. To run just the comparison baseline (not the prompt experiments), use `npm run eval -- --run evals/coverage.eval.ts evals/warmLoop.eval.ts`.

- [`evals/coverage.eval.ts`](evals/coverage.eval.ts) runs six independent cold steps with scripted prior turns. It checks exact dataset routing, geocoding first, bounding-box pass-through, recovery that preserves both query filters, the result count in a plain-text summary, and reading the changed view. It reports actual pass/fail, including known model failures. It also reports prefill and decode time; each step aborts 20 s before the test timeout (`VITE_EVAL_TIMEOUT_MS`, default 360 s).
- [`evals/warmLoop.eval.ts`](evals/warmLoop.eval.ts) runs the AI SDK loop with the selected model adapter and the production repeat-call guard, using local fixtures instead of live data or a map. It resets once, then records time to the first correct tool call, per-step cache reuse, whether the guard disabled tools, and whether the final text reports the fixture count.
- [`evals/summaryAfterResult.eval.ts`](evals/summaryAfterResult.eval.ts) contains separate Qwen prompt experiments, including expected failures. `npm run eval` without a file filter includes those experiments too.

1. Stop `dev:lan`. The eval server takes over port 5173 so the page has the same origin as `dev:lan`, which already has the secure-context flag and the cached model (see above). It uses the Vitest `preview` provider, so it opens no browser itself (`BROWSER=none`).
2. Start the desired eval command and copy the `Browser runner started at …` URL it prints. It includes a per-run `sessionId`.
3. On the GPU machine, open that URL with the LAN hostname in place of `localhost`, for example `http://vini.local:5173/__vitest_test__/?sessionId=…`, and keep the tab visible; Chrome stops painting hidden tabs. Results show in the Vitest UI, in the terminal, in `evals/results/<model>.transformers-<version>.json`, and as a plain log in `#eval-log` on that page.

**Weights bootstrap.** Every eval run starts by filling this browser's `transformers-cache` for the selected model from the gitignored directory `evals/.weights/` (`evals/weights/seed.ts`, called from `evals/setup.ts`), so a fresh Chrome profile, a new devtools session or a cleared cache doesn't mean a multi-GB download. The eval dev server serves that directory read-only under `/__eval_weights__/`; the page streams each file straight into Cache Storage, skipping entries already cached at the right size. Files the directory lacks are reported and fall back to the normal download. Fill the directory once with `npm run eval:weights` (the model chosen by `VITE_EVAL_MODEL`; `-- all` for every model, about 10 GB; resumable). `evals/weights/manifest.json` lists the exact cached URLs, sizes and which model needs each; the directory mirrors them as `<host>/<path>`.

Qwen FP16 is the default eval model and still uses the app’s cached weights (the bootstrap seeds them when they are missing). Setting `VITE_EVAL_MODEL=lfm3-q4f16` (or `lfm3-fp16` for the precision control) opts into a separate worker that downloads LFM3 from Hugging Face on first use. This does not change the app model. LFM3 uses its pinned tokenizer’s native tool template with thinking off, just as the Qwen baseline runs with thinking off. To test only LFM3’s tool round trip and warm cache, run `VITE_EVAL_MODEL=lfm3-q4f16 EVAL_SMOKE=1 npm run eval -- --run`; that writes a separate `.smoke.json` report. See the [LFM3 comparison](evals/LFM3-comparison.md) for measured results.

`evals/summaryAfterResult.eval.ts` is a separate exploration of the repeated-call loop after a successful fetch (which system-prompt changes stop it, and the `forbidToolCalls` guard); it has no expectation of its own beyond the cases marked `knownFailing`.

The pure parts (case generation, graders) have ordinary unit tests in `evals/*.test.ts` that run under `npm test` without a GPU; the graders are checked against every dataset exemplar, so they don't reject known-good queries.

## Adding a dataset

Add a new file under `src/config/datasets/`, export a `DatasetDefinition` matching one of the shapes in [`datasets.schema.ts`](src/config/datasets/datasets.schema.ts) (Socrata, ArcGIS, or CKAN), and register it in [`src/config/datasets/index.ts`](src/config/datasets/index.ts). The system prompt and the tool's dataset enum both derive from that index automatically. The dataset `id` is what the model types, so use a readable slug (`nyc-tree-census`), not an opaque one; for Socrata, put the 4x4 resource ID in `resourceId`. The on-device model never picked a dataset whose `id` was a bare 4x4 like `uvpi-gqnh`. See [vision.md § Schema Scope](vision.md#5-architectural-guardrails) for what qualifies a dataset for curation.
