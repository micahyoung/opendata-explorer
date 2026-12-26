import { expect, it } from "vitest";
import { assistantTurns, IM_END, planRender, spliceGenerations } from "./render";

const head = "<|im_start|>system\nS<|im_end|>\n<|im_start|>user\nQ<|im_end|>\n";
const gen = "<|im_start|>assistant\n<think></think>";
const call = (p: string) => `<tool_call>\n<function=f>\n<parameter=where>\n${p}\n</parameter>\n</function>\n</tool_call>`;
const tool = "<|im_start|>tool\n<tool_response>\nR\n</tool_response><|im_end|>\n";
const turn1 = head + gen + call("a") + IM_END + "\n" + tool + gen;

it("counts earlier assistant turns, not the generation header", () => {
  expect(assistantTurns(head + gen)).toBe(0);
  expect(assistantTurns(turn1)).toBe(1);
});

it("puts the model's raw output back where the template re-rendered the parsed call", () => {
  const raw = call("a") + "\n" + call("b") + IM_END; // the model repeated a parameter; parsing kept only one
  expect(spliceGenerations(turn1, [raw])).toBe(head + gen + raw + "\n" + tool + gen);
  expect(spliceGenerations(turn1, [undefined])).toBe(turn1);
  expect(spliceGenerations(turn1, [call("a")])).toBe(turn1); // a raw output cut off before the end token gets one
});

it("is warm only when the spliced prompt extends the cached text exactly", () => {
  const raw = call("b") + IM_END;
  const cached = head + gen + raw;
  expect(planRender(turn1, [raw], cached).cold).toBeUndefined();
  expect(planRender(turn1, [raw], cached).text).toBe(head + gen + raw + "\n" + tool + gen);
  expect(planRender(turn1, [raw], undefined).cold).toBe("prefix mismatch");
  expect(planRender(turn1, [raw], head + "other").cold).toBe("prefix mismatch");
  expect(planRender(turn1, [], cached).cold).toBe("assistant turn count mismatch");
  expect(planRender(head + gen, [], undefined).cold).toBe("new conversation");
});
