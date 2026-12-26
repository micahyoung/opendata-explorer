# LFM3 replacement trial

**Recommendation: keep Qwen FP16 as the production default.** LFM3 FP16 scored 3 to 4 of 7 against Qwen's 3 (the difference is within run-to-run variation), still skipped landmark geocoding, never produced a summary in the warm loop, and prefilled a cold prompt about 1.7× slower than Qwen on this device. LFM3 `q4f16` was smaller still, but regressed on two GIS decisions Qwen got right. Cache reuse in the warm loop is not a differentiator: an earlier version of this comparison blamed LFM3 for losing its KV cache, but that was the eval adapter re-rendering earlier turns (see [Cache reuse](#cache-reuse)).

## Setup

- Chrome 158, WebGPU, Apple M1 with 16 GiB unified memory, Transformers.js 4.3.2. Latencies below are measured generation times, not model download or initialization times.
- Same system instructions, tool schemas, cases, graders and tool fixtures. Both models decode greedily with thinking off; each uses its own chat template. LFM3 uses the ONNX revision pinned in [`lfm3/config.ts`](lfm3/config.ts).
- Cold cases reset the engine for each decision. The warm case starts cold and runs an AI SDK tool loop without a case reset between steps. Qwen results are from the existing post-grader-fix run on this browser; a rerun reproduced them within 2% (3/7, 45.7 s cold generation, 36.4 s cold prefill, 85.2 s warm loop, 4/4 reuse). The warm-loop rows for LFM3 are from runs after the cache fix below; its cold-case rows and the Qwen rows are unaffected by it.

## Seven-case baseline

| Case | Qwen FP16 | LFM3 `q4f16` | LFM3 FP16 |
| --- | --- | --- | --- |
| Brooklyn dataset routing | Fail: extra Oakland dataset | Fail: skipped details and used the ArcGIS tool on a Socrata dataset | Pass |
| Geocode Wrigley Field first | Fail | Fail | Fail: queried Chicago 311 without geocoding |
| Pass Camden Yards bounding box through | Pass | Fail: encoded bounds in `where` rather than bbox arguments | Pass after parsing; raw output repeated `where` |
| Recover Queens noise query | Pass | Fail: looked up the dataset again instead of correcting the query | Pass |
| Answer in text with the camera count | Fail: repeated fetch | Pass on the count-only grader | Fail: called `readActiveResults` |
| Read active results after view change | Pass | Pass | Pass |
| Warm Baltimore details → fetch → summary | Fail: unexpected tool path, correct final count | Fail: unexpected tool path, no final summary | Fail: reached eight steps without summarizing |
| **Total** | **3/7** | **2/7** | **4/7** first run, **3/7** rerun (bbox case flipped) |

| Measurement | Qwen FP16 | LFM3 `q4f16` | LFM3 FP16 |
| --- | ---: | ---: | ---: |
| ONNX weights (approximate, not GPU memory) | 5.45 GB | 1.09 GB | 3.56 GB |
| Median cold generation, six cases | 46.3 s | 73.9 s | 76.4 s |
| Median cold prefill, six cases | 37.1 s | 69.0 s | 63.4 s |
| Warm loop: time to first correct tool call | 47.0 s | 76.2 s | 63.2 s |
| Warm loop total | 85.3 s | 94.9 s | 99.5 s |
| Warm follow-ups with any KV cache reuse | 4/4 | 7/7 | 7/7 |

The LFM3 smoke test called a simple tool, consumed its fixture output and answered with the correct count. It reused 155 of 175 prompt tokens in the second step. In the full warm case, LFM3 keeps calling result-reading tools the fixture does not serve. The guard catches repeats of **successful** calls, so it did not intervene. Neither warm run establishes that the live UI follows the preferred tool sequence, and the summary grade does not check every claim.

## LFM3 FP16 findings

The full run reproduced all three passes from the targeted FP16 control: Brooklyn routing, bbox pass-through, and Queens noise recovery. Their `q4f16` failures are consistent with quantization sensitivity on those prompts. The bbox pass has a caveat: the XML repeated `where` and the parser kept the last value (`1=1`), so the parsed call passed despite the malformed raw output.

In the warm case, FP16 started with the correct dataset details call and eventually got the fixture fetch result, but then queried result-reading and listing tools that the fixture does not serve. It ended at the eight-step cap without giving the count; `q4f16` behaved the same way (seven calls, four of them `readActiveResults`, then an empty reply). The repeat-call guard did not fire. This establishes a failure of the tested details → fetch → summary path, not how the model responds to successful live result-reading calls.

## Cache reuse

The first version of this comparison reported 4/7 warm follow-ups with cache reuse for LFM3 and a warm loop of 317 s (FP16) and 365 s (`q4f16`), against 85 s for Qwen. That was an eval-adapter artifact. The LFM3 adapter rendered the whole history through LFM3's chat template every step, which re-rendered earlier assistant turns from parsed tool calls and did not reproduce the tokens the model generated (for example when it repeated a parameter). The prefix check then failed and a roughly 9k-token prompt was prefilled again, three times (about 200 s). Qwen's app code avoids this by reusing the model's raw output for earlier turns. The LFM3 adapter now does the same (`lfm3/render.ts`), with no change to Transformers.js.

With that fix every follow-up in the warm loop reuses the cache for both variants (7/7), and the loop takes 99.5 s (FP16) and 94.9 s (`q4f16`), about the same as Qwen's 85 s. Warm prefill is 0.8 to 5 s per step. The remaining cold-start gap is real: the first prefill of about 8k tokens takes 55 to 59 s for LFM3 against about 34 s for Qwen. The warm-loop failure, no summary, is unchanged by the fix.

## Run-to-run variation

A rerun of the full FP16 suite scored 3/7, not 4/7. The Camden Yards bounding-box case flipped: both runs repeated the `where` parameter in the XML, and the parser keeps the last one, which was `1=1` in the first run and a filter on nonexistent columns in the second. With seven cases and single greedy runs, one pass of difference is not evidence of a better model.

The full run finished in 13m 16s including setup, with no timeouts. If we pursue LFM3 further, test a fixture with successful result-reading calls separately from the strict warm case and broaden the routing fixtures before revisiting the default.

## Reproduction

Start each runner separately, open its printed URL in the same visible Chrome tab, and leave the tab open until the report is written. See the [README](../README.md#evaluating-the-on-device-model) for setup.

```sh
npm run eval -- --run evals/coverage.eval.ts evals/warmLoop.eval.ts
VITE_EVAL_MODEL=lfm3-q4f16 EVAL_SMOKE=1 npm run eval -- --run
VITE_EVAL_MODEL=lfm3-q4f16 npm run eval -- --run evals/coverage.eval.ts evals/warmLoop.eval.ts
VITE_EVAL_MODEL=lfm3-fp16 npm run eval -- --run evals/coverage.eval.ts -t 'route/|bounding box|recovery/'
```

For the full FP16 suite, run `VITE_EVAL_MODEL=lfm3-fp16 npm run eval -- --run evals/coverage.eval.ts evals/warmLoop.eval.ts`.

Reports are local and ignored by Git. The full FP16 report is `evals/results/lfm3-fp16.transformers-4.3.2.json`, and the earlier targeted run is archived as `evals/results/lfm3-fp16.transformers-4.3.2.control.json`. Other reports are named `evals/results/<model>.transformers-4.3.2[.smoke].json`.
