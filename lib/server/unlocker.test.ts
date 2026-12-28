import { test } from "node:test";
import assert from "node:assert/strict";
import { scrapePage } from "./unlocker";

// An IP literal passes the SSRF check without a DNS lookup, so this stays offline.
const PAGE = "https://93.184.216.34/post";
const MD = "Title\n\n# Site name\n\nSome words here, enough of them to count as a page.\n\n## [Part two](https://a.example/)\n";

type Sent = { url: string; auth: string; body: Record<string, unknown> };

async function read(
  env: { BRIGHT_DATA_KEY?: string; SPICRAWL_API_KEY?: string },
  reply: () => Response = () => new Response(MD),
  url = PAGE,
) {
  const realFetch = globalThis.fetch;
  const realError = console.error;
  const names = ["BRIGHT_DATA_KEY", "SPICRAWL_API_KEY"] as const;
  const prev = names.map((n) => process.env[n]);
  for (const n of names) {
    if (env[n] === undefined) delete process.env[n];
    else process.env[n] = env[n];
  }
  const sent: Sent[] = [];
  const logs: string[] = [];
  console.error = (...args: unknown[]) => void logs.push(args.join(" "));
  globalThis.fetch = (async (input: string | URL, init: RequestInit) => {
    // Real header validation, so a malformed key fails as it would live.
    const auth = new Headers(init.headers).get("authorization") ?? "";
    sent.push({ url: String(input), auth, body: JSON.parse(String(init.body)) });
    return reply();
  }) as typeof fetch;
  try {
    return { page: await scrapePage(url), sent, logs };
  } finally {
    globalThis.fetch = realFetch;
    console.error = realError;
    names.forEach((n, i) => {
      if (prev[i] === undefined) delete process.env[n];
      else process.env[n] = prev[i];
    });
  }
}

test("Bright Data is used unchanged when both keys are set", async () => {
  const { sent } = await read({ BRIGHT_DATA_KEY: "bd", SPICRAWL_API_KEY: "sc" });
  assert.deepEqual(sent, [
    {
      url: "https://api.brightdata.com/request",
      auth: "Bearer bd",
      body: { zone: "web_unlocker1", url: PAGE, format: "raw", data_format: "markdown" },
    },
  ]);
});

test("no key, or a blank Spicrawl key, fetches nothing", async () => {
  for (const env of [{}, { SPICRAWL_API_KEY: "  " }]) {
    const { page, sent } = await read(env);
    assert.equal(page.error, "BRIGHT_DATA_KEY is not configured");
    assert.equal(sent.length, 0);
  }
});

test("Spicrawl request and response mapping", async () => {
  const { page, sent } = await read({ SPICRAWL_API_KEY: "sc" });
  assert.deepEqual(sent, [
    {
      url: "https://api.spicrawl.com/v1/scrape",
      auth: "Bearer sc",
      body: { url: PAGE, response_format: "markdown", main_content_only: false, cache: false },
    },
  ]);
  assert.equal(page.error, undefined);
  assert.equal(page.title, "Title");
  assert.deepEqual(page.headings, ["Site name", "Part two"]);
  assert.equal(page.fullText, MD);
});

test("Spicrawl still goes through the SSRF check", async () => {
  const { page, sent } = await read({ SPICRAWL_API_KEY: "sc" }, undefined, "http://127.0.0.1/");
  assert.match(page.error ?? "", /private or reserved/);
  assert.equal(sent.length, 0);
});

test("Spicrawl errors are mapped", async () => {
  const cases: [Response, RegExp][] = [
    [new Response("{}", { status: 429 }), /^Spicrawl rate or daily limit reached\.$/],
    [new Response("{}", { status: 401 }), /^Spicrawl rejected SPICRAWL_API_KEY\.$/],
    [
      new Response("Forbidden", { headers: { "x-target-status": "403" } }),
      /^Page fetch failed \(HTTP 403\)\.$/,
    ],
  ];
  for (const [response, expected] of cases) {
    const { page, logs } = await read({ SPICRAWL_API_KEY: "secret-key" }, () => response);
    assert.match(page.error ?? "", expected);
    assert.equal(page.fullText, "");
    assert.ok(!JSON.stringify([page, logs]).includes("secret-key"));
  }
});

test("a slow page gets 90 seconds", async (t) => {
  const timeout = t.mock.method(AbortSignal, "timeout");
  await read({ SPICRAWL_API_KEY: "sc" });
  assert.equal(timeout.mock.calls[0].arguments[0], 90_000);
});

test("a page with almost no text is not a success", async () => {
  const { page } = await read({ SPICRAWL_API_KEY: "sc" }, () => new Response("Shop\n\nLoading, please wait\n"));
  assert.match(page.error ?? "", /^Could not read this page/);
  assert.equal(page.wordCount, 0);
});

test("a malformed Spicrawl key is not quoted back", async () => {
  const { page } = await read({ SPICRAWL_API_KEY: "secret\nkey" });
  assert.ok(page.error);
  assert.ok(!page.error.includes("secret"));
});
