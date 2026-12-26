import { AutoTokenizer, InterruptableStoppingCriteria, Lfm3ForCausalLM, Tensor } from "@huggingface/transformers";
import { createStepTimer } from "../../src/lib/ai/localModel/stepTiming";
import { abortedWith, type GenerateResult } from "../../src/lib/ai/localModel/types";
import { LFM_ID, LFM_REVISION, type LfmDtype } from "./config";
import type { lfmMessages, lfmTools } from "./prompt";
import { assistantTurns, planRender } from "./render";

export interface LfmRequest {
  messages: ReturnType<typeof lfmMessages>;
  tools: ReturnType<typeof lfmTools>;
  maxTokens: number;
  forbidToolCalls?: boolean;
}

interface Cache { dispose(): Promise<void>; get_seq_length(): number }
const eos = "<|im_end|>";
const tensor = (ids: bigint[]) => new Tensor("int64", BigInt64Array.from(ids), [1, ids.length]);

export async function loadLfm(dtype: LfmDtype) {
  const options = { revision: LFM_REVISION };
  const tokenizer = await AutoTokenizer.from_pretrained(LFM_ID, options);
  const model = await Lfm3ForCausalLM.from_pretrained(LFM_ID, { ...options, dtype, device: "webgpu" });
  const encode = (text: string) => (tokenizer(text, { add_special_tokens: false }).input_ids.tolist() as bigint[][])[0];
  const decode = (ids: bigint[]) => tokenizer.decode(ids, { skip_special_tokens: false });
  const eosId = BigInt(tokenizer.convert_tokens_to_ids(eos));
  const badWords = ["<tool_call>", "<function="].map((word) => encode(word).map(Number));
  // `ids` is every token of the last step (prompt and generated); the cache covers the first `cached` of them. `text` is what `ids` decode
  // to, and `gens` holds the raw output of each assistant turn so the next prompt can reuse it verbatim (see render.ts).
  let previous: { ids: bigint[]; cached: number; text: string; cache: Cache } | undefined;
  let gens: (string | undefined)[] = [];
  let step = 0;

  async function reset() {
    const old = previous;
    previous = undefined;
    gens = [];
    step = 0;
    await old?.cache.dispose();
  }

  async function generate(req: LfmRequest, signal: AbortSignal): Promise<GenerateResult> {
    signal.throwIfAborted();
    const started = new Date();
    const templateOptions = { tools: req.tools, tokenize: false as const, add_generation_prompt: true, enable_thinking: false };
    const rendered = tokenizer.apply_chat_template(req.messages, templateOptions);
    const plan = planRender(rendered, gens, previous?.text);
    const warm = previous && !plan.cold ? previous : undefined;
    // Warm: keep every token the cache holds and tokenize only the new text after it, so token boundaries inside it cannot drift.
    const ids = warm ? [...warm.ids, ...encode(plan.text.slice(warm.text.length))] : encode(plan.text);
    const reusedTokens = warm && ids.length > warm.cached ? warm.cached : 0;
    const coldReason = plan.cold ?? "prefix mismatch";
    if (!reusedTokens) {
      await reset();
      gens = Array<string | undefined>(assistantTurns(rendered)).fill(undefined);
    }
    const timing = createStepTimer();
    const stopping = new InterruptableStoppingCriteria();
    const abort = () => stopping.interrupt();
    signal.addEventListener("abort", abort, { once: true });
    try {
      const out = await model.generate({
        input_ids: tensor(ids),
        attention_mask: tensor(Array<bigint>(ids.length).fill(1n)),
        ...(reusedTokens && previous ? { past_key_values: previous.cache as never } : {}),
        max_new_tokens: req.maxTokens, do_sample: false,
        ...(req.forbidToolCalls ? { bad_words_ids: badWords } : {}),
        return_dict_in_generate: true, stopping_criteria: stopping, streamer: timing.streamer as never,
      }) as { sequences: Tensor; past_key_values: Cache };
      const sequence = (out.sequences.tolist() as bigint[][])[0];
      const generated = sequence.slice(ids.length);
      const raw = decode(generated);
      const { prefillMs, decodeMs, phase } = timing.result();
      const cacheLength = out.past_key_values.get_seq_length();
      previous = { ids: sequence, cached: cacheLength, text: plan.text + raw, cache: out.past_key_values };
      gens.push(raw);
      if (signal.aborted) throw abortedWith({ phase, elapsedMs: prefillMs + decodeMs, prefillMs, tokens: generated.length, partial: raw });
      const finish = generated.at(-1) === eosId ? "stop" : "length";
      const counts = { promptTokens: ids.length, completionTokens: generated.length, finish } as const;
      return {
        ...counts, raw: raw.endsWith(eos) ? raw.slice(0, -eos.length) : raw,
        trace: { ...counts, step: ++step, startedAt: started.toISOString(), ms: Date.now() - started.getTime(),
          prefillMs, decodeMs, reusedTokens, fedTokens: ids.length - reusedTokens, rawOutput: raw,
          ...(!reusedTokens ? { coldReason } : {}),
        },
      };
    } catch (error) {
      await reset();
      throw error;
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }
  return { generate, reset };
}
