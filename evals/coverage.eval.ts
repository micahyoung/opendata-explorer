import { describe, expect, it } from "vitest";
import { cases } from "./cases";
import { logToPage, STEP_TIMEOUT_MS } from "./harness";
import { decision } from "./model";
import { describeOutcome } from "./prompt";

/** One generation per case, graded structurally (evals/grade.ts). */
describe("agent loop decision points", () => {
  for (const c of cases) {
    it(c.id, async ({ annotate, task }) => {
      const result = await decision(c.prompt(), STEP_TIMEOUT_MS, c.maxTokens);
      const grade = c.grade(result.outcome);
      const outcome = describeOutcome(result.outcome);
      const measurement = { ...result.trace, outcome: result.outcome, grade };
      Object.assign(task.meta, { eval: measurement });
      await annotate(JSON.stringify(measurement));
      logToPage(c.id, grade.ok, grade.ok ? outcome : `${grade.detail} -> ${outcome}`);
      expect(grade.ok, `${c.id}: ${grade.detail}`).toBe(true);
    });
  }
});
