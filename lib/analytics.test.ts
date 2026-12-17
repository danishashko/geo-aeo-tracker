import { test } from "node:test";
import assert from "node:assert/strict";
import { changes, gaps, history, historyExport, summary } from "./analytics";
import { DEMO_STATE } from "./demo-data";

const runs = DEMO_STATE.runs;

test("analytics: dashboard and CLI agree on the 107 historical demo answers", () => {
  const stats = summary(runs);
  assert.equal(stats.answers, 107);
  assert.equal(stats.visibility, 57);
  assert.equal(stats.mentions, 72);
  assert.equal(stats.sources, 335);
  assert.equal(stats.earlier, 43);
  assert.equal(stats.recent, 72);
  assert.equal(stats.byEngine.find((x) => x.id === "perplexity")?.answers, 26);
  assert.deepEqual(
    stats.trend.map((d) => d.visibility),
    [23, 35, 53, 62, 69, 68, 76, 74],
  );
  assert.equal(gaps(runs).length, 4);
});

test("analytics: use the two latest matching prompt and engine records, hiding mixed countries", () => {
  const same = changes(runs);
  assert.ok(same.every((r) => !r.crossCountry));
  assert.equal(same[0].delta, -70);
  assert.equal(same[0].current.visibilityScore, 19);
  assert.equal(same[0].previous.visibilityScore, 89);
  const first = changes(runs, true, "gains")[0];
  assert.equal(first.delta, 90);
  assert.equal(first.previous.country, "US");
  assert.equal(first.current.country, "GB");
  assert.ok(changes(runs, true, "drops").every((r) => r.delta < 0));
});

test("analytics: unanswered and single-answer histories have no invented comparison", () => {
  assert.equal(summary([]).visibility, null);
  assert.equal(summary([runs[0]]).earlier, null);
  assert.deepEqual(changes([runs[0]]), []);
});

test("analytics: domain counts deduplicate pages and ignore invalid links", () => {
  const one = {
    ...runs[0],
    brandMentions: [],
    sources: [
      "https://www.example.org/1",
      "https://example.org/2",
      "broken",
      "mailto:user@example.org",
    ],
  };
  const data = gaps([one, { ...one, brandMentions: ["Brand"] }]);
  assert.deepEqual(data, [{ domain: "example.org", count: 1, answers: [one] }]);
});

test("analytics: newest answers first, no mutation, and no extra workspace fields", () => {
  const original = [runs[runs.length - 1], runs[0]];
  const copied = [...original];
  const value = historyExport("Forkful", original);
  assert.deepEqual(value, { brand: "Forkful", runs: copied.reverse() });
  assert.equal(original[1], runs[0]);
  assert.equal(history(runs, "US", "chatgpt", "2026-02-14")[0], runs[0]);
});
