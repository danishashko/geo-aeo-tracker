import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../../app/api/scrape/route";
import { engineCoverage, LIVE_ENGINES, restoreEngines } from "../engine-coverage";
import { runAiScraper } from "./brightdata-scraper";
import { PLATFORMS } from "./brightdata-platforms";
import {
  checkVisibility,
  defaultDatasetId,
  defaultScrape,
  listEngines,
} from "./visibility";

test("saved schedules never substitute an engine or undo a deselection", () => {
  for (const id of ["copilot", "grok", "perplexity", "unknown"]) {
    assert.deepEqual(restoreEngines(undefined, id, "US"), []);
  }
  assert.deepEqual(restoreEngines([], "gemini", "US"), []);
  assert.deepEqual(restoreEngines(undefined, undefined, "US"), ["chatgpt"]);
  assert.deepEqual(restoreEngines(undefined, "chatgpt", "HK"), []);
  assert.deepEqual(restoreEngines(undefined, "gemini", "HK"), ["gemini"]);
  assert.deepEqual(
    restoreEngines(["google_ai", "google_ai", "chatgpt"], "gemini", "CN"),
    ["google_ai"],
  );
});

test("country eligibility matches across dashboard, CLI, MCP and US SRO", () => {
  for (const country of ["US", "de", "HK", "cn", "zz"]) {
    const visible = engineCoverage(country);
    const server = listEngines(defaultDatasetId, country);
    assert.deepEqual(
      visible.engines.map(({ id }) => id),
      server.engines.map(({ id }) => id),
    );
    for (const skip of server.skipped) {
      assert.deepEqual(
        visible.skipped.find(({ id }) => id === skip.id),
        skip,
      );
    }
  }
  assert.deepEqual(
    engineCoverage("DE").engines.map(({ id }) => id),
    LIVE_ENGINES,
  );
  assert.deepEqual(
    engineCoverage("HK").engines.map(({ id }) => id),
    ["gemini", "google_ai"],
  );
  assert.deepEqual(
    engineCoverage("CN").engines.map(({ id }) => id),
    ["google_ai"],
  );
  assert.deepEqual(PLATFORMS.map((p) => p.id).sort(), [
    "ai_mode",
    "chatgpt",
    "gemini",
  ]);
});

test("paused engines and unsupported countries never reach the scraper", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected network request");
  });
  await assert.rejects(
    runAiScraper({ provider: "perplexity", prompt: "best kits" }),
    /unavailable/,
  );
  await assert.rejects(
    runAiScraper({ provider: "chatgpt", prompt: "best kits", country: "HK" }),
    /does not support/,
  );
  assert.equal(network.mock.callCount(), 0);
});

function useTestKey() {
  const previous = process.env.BRIGHT_DATA_KEY;
  process.env.BRIGHT_DATA_KEY = "test-key";
  return () => {
    if (previous === undefined) delete process.env.BRIGHT_DATA_KEY;
    else process.env.BRIGHT_DATA_KEY = previous;
  };
}

test("browser handoff resumes only the original request and never starts a second job", async (t) => {
  t.after(useTestKey());
  const methods: string[] = [];
  const queue = [
    Response.json({ snapshot_id: "sd_test_1" }, { status: 202 }),
    Response.json({ status: "running" }),
    Response.json({ status: "ready" }),
    Response.json([
      {
        snapshot_id: "sd_test_1",
        answer_text: "Forkful appeared in this answer",
        citations: [{ url: "https://example.org" }],
      },
    ]),
  ];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, opts: RequestInit) => {
      methods.push(opts.method ?? "GET");
      return queue.shift()!;
    },
  );
  const request = {
    provider: "chatgpt",
    country: "gb",
    prompt: "Best meal kits in London?",
  };
  const post = (payload: object) =>
    POST(
      new NextRequest("http://localhost/api/scrape", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
  const response = await post(request);
  assert.equal(response.status, 202);
  const pending = await response.json();
  assert.equal(pending.country, "GB");
  assert.equal(pending.status, "pending");
  assert.ok(pending.resumeToken);
  assert.doesNotMatch(JSON.stringify(pending), /sd_test_1/);
  for (const changes of [
    { country: "US" },
    { prompt: "Other prompt" },
    { provider: "gemini" },
    { resumeToken: "sd_other.abc" },
    { resumeToken: "" },
  ]) {
    assert.equal((await post({ ...pending, ...changes })).status, 400);
  }
  assert.deepEqual(methods, ["POST"]);
  const again = await post(pending);
  assert.equal(again.status, 202);
  assert.equal((await again.json()).resumeToken, pending.resumeToken);
  const completed = await post(pending);
  assert.equal(completed.status, 200);
  const answer = await completed.json();
  assert.equal(answer.answer, "Forkful appeared in this answer");
  assert.doesNotMatch(JSON.stringify(answer), /sd_test_1/);
  assert.deepEqual(answer.sources, ["https://example.org"]);
  assert.deepEqual(methods, ["POST", "GET", "GET", "GET"]);
});

test("a CLI deadline returns a reusable pending result, then scores the existing job", async (t) => {
  t.after(useTestKey());
  const urls: string[] = [];
  const queue = [
    Response.json({ snapshot_id: "sd_test_2" }),
    Response.json({ status: "running" }),
    Response.json({ status: "ready" }),
    Response.json([{ answer_text: "Try Forkful for this." }]),
  ];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url);
    return queue.shift()!;
  });
  const request = {
    brand: "Forkful",
    prompt: "Best quick meals?",
    engines: ["gemini" as const],
  };
  const deps = { scrape: defaultScrape, timeoutMs: 1500 };
  const first = await checkVisibility(request, deps);
  const job = first.results[0];
  assert.equal(job.status, "pending");
  assert.equal(first.summary.averageVisibility, null);
  assert.equal(first.summary.enginesFailed, 0);
  assert.equal(first.summary.enginesPending, 1);
  const second = await checkVisibility(
    { ...request, resumeToken: job.resumeToken },
    deps,
  );
  assert.equal(second.results[0].status, "ok");
  assert.ok(second.summary.averageVisibility);
  assert.equal(urls.filter((url) => url.includes("/trigger?")).length, 1);
  assert.ok(urls.slice(1).every((url) => url.includes("sd_test_2")));
});

test("upstream errors do not surface raw error messages or job IDs", async (t) => {
  t.after(useTestKey());
  const queue = [
    Response.json([
      { error: "bad payload sd_do_not_return", error_code: "bad_input" },
    ]),
    new Response("sd_do_not_return", { status: 502 }),
    new Response("malformed sd_do_not_return"),
  ];
  t.mock.method(globalThis, "fetch", async () => queue.shift()!);
  for (let i = 0; i < 3; i++) {
    const res = await POST(
      new NextRequest("http://localhost/api/scrape", {
        method: "POST",
        body: JSON.stringify({
          provider: "gemini",
          prompt: "Best quick snacks?",
        }),
      }),
    );
    assert.equal(res.status, 400);
    const body = await res.text();
    assert.doesNotMatch(body, /sd_do_not_return/);
  }
});
