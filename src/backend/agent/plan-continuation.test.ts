import { describe, expect, it } from "vitest";
import { leavesWorkUndone, PlanContinuation, waitsForUser } from "./plan-continuation";

describe("waitsForUser", () => {
  it("matches a direct question followed by bulleted options the same as the question alone", () => {
    const question = "Which storage backend should I use?";
    const withOptions = `${question}\n\n- Postgres: better for relational queries\n- SQLite: simpler local setup`;
    expect(waitsForUser(question)).toBe(true);
    expect(waitsForUser(withOptions)).toBe(true);
    expect(waitsForUser(withOptions)).toBe(waitsForUser(question));
  });

  it("recognizes a question before explanatory bullets, numbered items, and formatted markdown", () => {
    const cases = [
      "Can I apply the migration?\n\n- It changes 40 rows\n- It takes 2 minutes",
      "**Which approach do you prefer?**\n\n* **Option A**: keep the existing schema\n* **Option B**: normalize into two tables",
      "### Which deployment target should I use?\n\n1. Staging (safe to test first)\n2. Production (live immediately)",
      "How should I handle the conflicts?\r\n\r\n1) Keep local changes\r\n2) Take incoming changes\r\n",
      "Which option works best?\n\n• Fast path\n\n• Safe path\n",
      "> Which plan should I pick?\n> * Basic\n> * Pro",
      "您想采用哪种方案？\n- 方案 A：保留原配置\n- 方案 B：迁移到新格式",
    ];
    for (const answer of cases) {
      expect(waitsForUser(answer), answer).toBe(true);
    }
  });

  it("still recognizes a question before a list in replies longer than UNDONE_WORK_ANSWER_MAX", () => {
    const longContext = `${"Background detail about the current setup. ".repeat(40)}\n\n`;
    const answer = `${longContext}Which option should I implement?\n\n- Option A: minimal patch\n- Option B: full refactor`;
    expect(answer.length).toBeGreaterThan(1200);
    expect(waitsForUser(answer)).toBe(true);
  });

  it("does not treat a permission-to-continue question before a list as waiting for the user", () => {
    const alone = "Shall I continue?";
    const withList = `${alone}\n\n- Update the tests\n- Run the build`;
    expect(waitsForUser(alone)).toBe(false);
    expect(waitsForUser(withList)).toBe(false);
    expect(waitsForUser("Should I continue with the remaining steps?\n- Step 2\n- Step 3")).toBe(false);
  });

  it("does not match non-question lists, earlier questions, or empty answers", () => {
    const cases = [
      undefined,
      "",
      "   \n  ",
      "- Option A\n- Option B",
      "I updated the following files:\n\n- src/a.ts\n- src/b.ts",
      "Did you see the error earlier?\n\nI fixed both issues:\n- Patched the parser\n- Added a regression test",
      "Why did the build fail?\nI found two causes and fixed both:\n- Missing import\n- Wrong type",
    ];
    for (const answer of cases) {
      expect(waitsForUser(answer), String(answer)).toBe(false);
    }
  });

  it("keeps leavesWorkUndone false and prevents automatic plan continuation when finishCheck is only", () => {
    const answer =
      "Which option should I use before I apply the migration?\n\n- Option A: backfill inline\n- Option B: run a separate script";
    expect(waitsForUser(answer)).toBe(true);
    expect(leavesWorkUndone(answer)).toBe(false);

    const continuation = new PlanContinuation();
    const result = continuation.consider({
      agentId: "agent-1",
      taskId: null,
      deliveryIds: ["delivery-1"],
      plan: {
        explanation: null,
        steps: [
          { id: "step-1", text: "Inspect schema", status: "completed" },
          { id: "step-2", text: "Apply migration", status: "pending" },
        ],
      },
      earlierPlan: null,
      answer,
      finishCheck: "only",
      nextStep: true,
      checkFirst: false,
      checkPlan: true,
      worked: true,
      evidence: [],
      briefedThread: false,
    });
    expect(result).toEqual({ kind: "check", continuations: 0, earlierGaps: [] });
  });
});
