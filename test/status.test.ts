import { describe, expect, it } from "vitest";
import { trainingStatus, type StatusInput } from "../src/lib/engine/status";

const base: StatusInput = { week: 6, sessions: 15, done: 15, pctAsked: 98, missedRecent: 0, missedLongRecent: false, marginS: 20, acwr: 1.0, down: false };

describe("training status", () => {
  it("on track: near the km asked, nothing missed", () => expect(trainingStatus(base).key).toBe("ontrack"));
  it("too early in the first weeks", () => expect(trainingStatus({ ...base, week: 2 }).key).toBe("early"));
  it("ahead only with the km and a prediction clearly under the goal", () => {
    expect(trainingStatus({ ...base, marginS: 90 }).key).toBe("ahead");
    expect(trainingStatus({ ...base, marginS: 90, pctAsked: 90 }).key).toBe("ontrack");
    expect(trainingStatus({ ...base, marginS: 90, missedRecent: 1 }).key).toBe("ontrack");
  });
  it("behind: short on km, several runs or a long run missed", () => {
    expect(trainingStatus({ ...base, pctAsked: 75 }).key).toBe("behind");
    expect(trainingStatus({ ...base, missedRecent: 3 }).key).toBe("behind");
    expect(trainingStatus({ ...base, missedRecent: 1, missedLongRecent: true }).advice).toMatch(/^1 run missed/);
  });
  it("a down week's lower km isn't a shortfall", () => expect(trainingStatus({ ...base, pctAsked: 75, down: true }).key).toBe("ontrack"));
  it("ease off on a high load ratio or too many km, even early", () => {
    expect(trainingStatus({ ...base, acwr: 1.4 }).key).toBe("ease");
    expect(trainingStatus({ ...base, week: 1, pctAsked: 130 }).key).toBe("ease");
  });
});
