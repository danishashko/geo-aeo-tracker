import { test } from "node:test";
import assert from "node:assert/strict";
import { readCitedPages, startCitedPages } from "./cited-pages";
import { withSpicrawl } from "./spicrawl-testing";

const url = "https://93.184.216.34/a";

test("one batch, duplicates removed", async () => {
  const { sent } = await withSpicrawl(
    () => Response.json({ id: "j1" }, { status: 202 }),
    () => startCitedPages([url, url]),
  );
  assert.deepEqual(sent[0].body, { items: [{ url }], response_format: "markdown" });
});

test("a bad address gets its own row and the rest are read", async () => {
  const { result, sent } = await withSpicrawl(
    () => Response.json({ id: "j1" }, { status: 202 }),
    () => startCitedPages([url, "https://not a url", "http://127.0.0.1/"]),
  );
  assert.equal(result.id, "j1");
  assert.deepEqual(result.skipped.map((r) => r.url), ["https://not a url", "http://127.0.0.1/"]);
  assert.ok(result.skipped.every((r) => r.error));
  assert.deepEqual(sent[0].body, { items: [{ url }], response_format: "markdown" });

  const none = await withSpicrawl(() => Response.json({}), () => startCitedPages(["nonsense"]));
  assert.equal(none.result.id, null);
  assert.equal(none.sent.length, 0);
});

test("counts and a quote around the first mention, ignoring link addresses", async () => {
  const content = "Title\n\n[Home](https://acme.example/) We compared Acme with others for a month. Acme won. ![Acme](a.png)";
  const { result } = await withSpicrawl(
    (s) =>
      s.path === "/v1/batch/j1"
        ? Response.json({ status: "completed" })
        : new Response(JSON.stringify({ url, status: "succeeded", http_status: 200, result: { content } })),
    () => readCitedPages("j1", ["Acme"], []),
  );
  assert.equal(result.pages[0].brand[0].count, 2);
  assert.match(result.pages[0].brand[0].quote, /We compared Acme with others/);
});

test("mentions per page across result pages, failures kept", async () => {
  const line = (o: object) => JSON.stringify({ url, status: "succeeded", http_status: 200, ...o });
  const { result } = await withSpicrawl(
    (s) =>
      s.path === "/v1/batch/j1"
        ? Response.json({ status: "completed", progress: { completed: 3, total: 3 } })
        : s.path.includes("cursor=n")
          ? new Response(line({ status: "failed" }))
          : new Response(`${line({ result: { content: "Acme beats Globex in every single test that we ran this year" } })}\n${line({ http_status: 403, result: { content: "Acme" } })}`, {
              headers: { "x-next-cursor": "n" },
            }),
    () => readCitedPages("j1", ["Acme"], ["Globex", "Initech"]),
  );
  assert.equal(result.pages.length, 3);
  assert.deepEqual([result.pages[0].brand, result.pages[0].competitors].map((m) => m.map((x) => x.name)), [["Acme"], ["Globex"]]);
  assert.match(result.pages[1].error ?? "", /403/);
  assert.deepEqual(result.pages[1].brand, []);
  assert.ok(result.pages[2].error);
});

test("a page with three words is not counted as read", async () => {
  const { result } = await withSpicrawl(
    (s) =>
      s.path === "/v1/batch/j1"
        ? Response.json({ status: "completed" })
        : new Response(JSON.stringify({ url, status: "succeeded", http_status: 200, result: { content: "Loading Acme now" } })),
    () => readCitedPages("j1", ["Acme"], []),
  );
  assert.match(result.pages[0].error ?? "", /^Could not read this page/);
  assert.deepEqual(result.pages[0].brand, []);
});

test("a running job reports progress without reading results", async () => {
  const { result, sent } = await withSpicrawl(
    () => Response.json({ status: "running", progress: { completed: 1, total: 4 } }),
    () => readCitedPages("j1", [], []),
  );
  assert.equal(result.finished, false);
  assert.equal(sent.length, 1);
});
