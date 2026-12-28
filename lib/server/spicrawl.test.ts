import { test } from "node:test";
import assert from "node:assert/strict";
import { spicrawl, spicrawlEnabled } from "./spicrawl";
import { spicrawlRoute } from "./spicrawl-route";
import { withSpicrawl } from "./spicrawl-testing";

test("off without a key and on demo deploys", async () => {
  const prev = process.env.SPICRAWL_API_KEY;
  delete process.env.SPICRAWL_API_KEY;
  assert.equal(spicrawlEnabled(), false);
  assert.equal((await spicrawlRoute(async () => ({}))).status, 404);
  process.env.SPICRAWL_API_KEY = "k";
  assert.equal(spicrawlEnabled(), true);
  process.env.NEXT_PUBLIC_DEMO_ONLY = "true";
  assert.equal(spicrawlEnabled(), false);
  delete process.env.NEXT_PUBLIC_DEMO_ONLY;
  if (prev === undefined) delete process.env.SPICRAWL_API_KEY;
  else process.env.SPICRAWL_API_KEY = prev;
});

test("402 and 429 keep their status, say why, and never carry the key", async () => {
  for (const [status, expected] of [
    [402, /out of credits/],
    [429, /limit reached/],
  ] as const) {
    const { result } = await withSpicrawl(
      () => Response.json({ detail: "detail secret-key" }, { status }),
      () => spicrawlRoute(() => spicrawl("/v1/map", { body: {} })),
    );
    assert.equal(result.status, status);
    const { error } = await result.json();
    assert.match(error, expected);
    assert.ok(!error.includes("secret-key"));
  }
});
