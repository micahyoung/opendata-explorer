export const IM_END = "<|im_end|>";
const ASSISTANT = "<|im_start|>assistant\n";

export type ColdReason = "new conversation" | "assistant turn count mismatch" | "prefix mismatch";

export interface RenderPlan {
  text: string;
  /** Set when the cached tokens cannot be extended and the whole prompt must be prefilled. */
  cold?: ColdReason;
}

/** Assistant turns already in the rendered history (the trailing generation header is not one). */
export function assistantTurns(rendered: string): number {
  return Math.max(0, rendered.split(ASSISTANT).length - 2);
}

/**
 * Replaces each earlier assistant turn the template re-rendered from parsed tool calls with the raw text the model actually
 * produced for it (`gens`, in order; `undefined` keeps the template's version). Re-rendering would not reproduce the cached
 * tokens exactly (parameter order, repeated parameters, spacing), which forces a full prefill.
 */
export function spliceGenerations(rendered: string, gens: readonly (string | undefined)[]): string {
  const at = rendered.lastIndexOf(ASSISTANT);
  const header = rendered.slice(at);
  const [head, ...turns] = rendered.slice(0, at).split(ASSISTANT);
  return head + turns.map((turn, k) => {
    const raw = gens[k];
    if (raw === undefined) return ASSISTANT + turn;
    const end = turn.indexOf(IM_END);
    if (end < 0) return ASSISTANT + turn;
    return header + raw + (raw.endsWith(IM_END) ? "" : IM_END) + turn.slice(end + IM_END.length);
  }).join("") + header;
}

/** Decides how to serve a request: warm only when the spliced prompt starts with exactly the text the KV cache covers. */
export function planRender(rendered: string, gens: readonly (string | undefined)[], cachedText: string | undefined): RenderPlan {
  const turns = assistantTurns(rendered);
  if (turns === 0) return { text: rendered, cold: "new conversation" };
  if (turns !== gens.length) return { text: rendered, cold: "assistant turn count mismatch" };
  const text = spliceGenerations(rendered, gens);
  if (cachedText === undefined || !text.startsWith(cachedText)) return { text: rendered, cold: "prefix mismatch" };
  return { text };
}
