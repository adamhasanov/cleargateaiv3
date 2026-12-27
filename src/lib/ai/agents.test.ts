import { describe, expect, it } from "vitest";
import { agentRequest, hasIssues } from "./agents";
import { runCheck } from "@/lib/engine/compare";
import { computeRiskScore } from "@/lib/engine/risk";
import { SAMPLE_EXTRACTIONS } from "@/lib/sample";

const result = runCheck(SAMPLE_EXTRACTIONS);
const risk = computeRiskScore(result);

describe("Challenger and Fixer agents", () => {
  it("give the agent the Matcher's values and no file names", () => {
    const { user } = agentRequest("fixer", "en", result, risk);
    expect(user).toContain("1,200 kg");
    expect(user).toContain('"documents":{}');
  });

  it("write in the requested language", () => {
    expect(agentRequest("challenger", "ru", result, risk).system).toContain("Russian");
  });

  it("know when there is something to fix", () => {
    expect(hasIssues(result)).toBe(true);
  });
});
