import { describe, expect, it } from "vitest";
import { hedged } from "./hedge";

const after = <T,>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
const keepGoing = () => true;

describe("hedged model calls", () => {
  it("uses only the first candidate when it answers in time", async () => {
    const started: string[] = [];
    const result = await hedged(["a", "b"], (c) => (started.push(c), after(5, c)), { staggerMs: 50, onError: keepGoing });
    expect(result).toBe("a");
    expect(started).toEqual(["a"]);
  });

  it("does not wait for a slow candidate and aborts it", async () => {
    let aborted = false;
    const result = await hedged(
      ["slow", "fast"],
      (c, signal) => {
        if (c === "slow") signal.addEventListener("abort", () => { aborted = true; });
        return after(c === "slow" ? 500 : 5, c);
      },
      { staggerMs: 10, onError: keepGoing },
    );
    expect(result).toBe("fast");
    expect(aborted).toBe(true);
  });

  it("moves on at once after a failure and rejects when all fail", async () => {
    const started: string[] = [];
    const run = (c: string) => (started.push(c), Promise.reject(new Error(c)));
    await expect(hedged(["a", "b"], run, { staggerMs: 10_000, onError: keepGoing })).rejects.toThrow("b");
    expect(started).toEqual(["a", "b"]);
  });

  it("stops at a final error", async () => {
    const started: string[] = [];
    const run = (c: string) => (started.push(c), Promise.reject(new Error(c)));
    await expect(hedged(["a", "b"], run, { staggerMs: 10, onError: () => false })).rejects.toThrow("a");
    expect(started).toEqual(["a"]);
  });
});
