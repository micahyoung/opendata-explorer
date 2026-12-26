# LFM3 replacement trial

**Outcome: keep Qwen FP16 as the production default.** LFM3-1.7B (q4f16 and FP16) did not beat it on this suite, and its eval-only support code has been removed. It lives in git history: commit `4eb25d9` ("Make the evals model-agnostic and add the LFM3 trial harness") has the worker, adapter, smoke test and `VITE_EVAL_MODEL` selector, and `git revert` of the removal commit restores them.

## Setup

Chrome 158, WebGPU, Apple M1 with 16 GiB unified memory, Transformers.js 4.3.2. The same system prompt, tool schemas, graders and tool fixtures for both models, greedy decoding, thinking off, each model on its own chat template. LFM3 used the ONNX revision `65693412fd6c53fe9bddcebf5e0a99fa08f2a870`. Latencies are generation times, not download or initialization times. Everything is one machine and single runs.

## What the measurements showed

| | Qwen FP16 | LFM3 `q4f16` | LFM3 FP16 |
| --- | ---: | ---: | ---: |
| ONNX weights (approximate) | 5.45 GB | 1.09 GB | 3.56 GB |
| Cases passed (7 incl. the warm loop) | 3/7 | 2/7 | 4/7, then 3/7 on a rerun |
| Median cold generation | 46.3 s | 73.9 s | 76.4 s |
| Median cold prefill | 37.1 s | 69.0 s | 63.4 s |
| Warm loop total | 85.3 s | 94.9 s | 99.5 s |
| Warm loop: follow-ups reusing the KV cache | 4/4 | 7/7 | 7/7 |

- **Qwen reproduces.** A rerun matched within about 2% (3/7, 45.7 s cold generation, 36.4 s cold prefill, 85.2 s warm loop, 4/4 reuse).
- **LFM3 is slower on a cold prompt**: its first prefill of about 8k tokens takes 55 to 69 s against about 36 s for Qwen, roughly 1.7x. This is the main reason to stay with Qwen.
- **Accuracy is a tie at this sample size.** FP16 scored 4/7 and then 3/7 because the Camden Yards bounding-box case flipped: both runs repeated the `where` parameter in the XML, and the parser keeps the last one, which happened to differ. One pass of difference on seven single-run cases is not evidence.
- **Every model skips geocoding a named landmark first** (Qwen, `q4f16`, FP16, in every run), even though the system prompt says to geocode first. That is a prompt or tool-description question, not a reason to pick a model.
- **Neither LFM3 variant wrote a summary in the warm loop**: after the fetch they kept calling read tools the fixture does not serve. Qwen hit the same unserved calls and still wrote a grounded summary. Whether that is model behavior or a fixture limitation was not settled.
- The `q4f16` cold cases were not rerun after the case histories were corrected.

## Two lessons that apply to any model

1. **Reuse the model's raw output for earlier turns.** The first LFM3 adapter re-rendered the whole history through the chat template every step. That turns earlier tool calls back into parsed form and did not reproduce the tokens the model had generated (for example when it repeated a parameter), so the prefix check failed and a roughly 9k-token prompt was prefilled again, three times (about 200 s). It made LFM3 look 3.6x slower on the warm loop and as if it only reused its cache 4/7 times. Keeping each turn's raw output and splicing it back in, as the Qwen engine does, fixed it with no change to Transformers.js.
2. **Check a case's setup before blaming the model.** The summary case lacked the details turn the system prompt requires before a fetch, and it graded a single generation although the failure it was written for (repeating the same fetch until the step cap) only shows up over several steps. With a realistic history Qwen and LFM3 both called `readActiveResults` first, a harmless read. The case was dropped; the warm loop covers that behavior.

## Reproducing the Qwen baseline

```sh
npm run eval -- --run evals/coverage.eval.ts evals/warmLoop.eval.ts
```

Open the printed URL in a visible WebGPU Chrome tab and keep it open until the report is written (`evals/results/qwen-fp16.transformers-<version>.json`). See the [README](../README.md#evaluating-the-on-device-model).
