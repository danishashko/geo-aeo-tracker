import { test } from "node:test";
import assert from "node:assert/strict";
import { readBrandProfile } from "./brand-profile";
import { withSpicrawl } from "./spicrawl-testing";

test("asks for identity only and maps it", async () => {
  const { result, sent } = await withSpicrawl(
    () => Response.json({ final_url: "https://www.acme.example/x", identity: { name: "Acme", description: "", tagline: "Widgets" }, credits: 8 }),
    () => readBrandProfile("https://93.184.216.34/"),
  );
  assert.deepEqual(sent[0].body, { url: "https://93.184.216.34/", include: ["identity"] });
  assert.deepEqual(result, { brandName: "Acme", description: "Widgets", website: "https://www.acme.example", credits: 8 });
});

test("a slow site gets advice the user can follow", async () => {
  await assert.rejects(
    withSpicrawl(
      () => Response.json({ detail: "Retry with fewer `include` sections" }, { status: 504 }),
      () => readBrandProfile("https://93.184.216.34/"),
    ),
    { message: "The site took too long to read, twice. Nothing was charged. Please try again later.", status: 504 },
  );
});

test("one timeout is retried", async () => {
  let calls = 0;
  const { result } = await withSpicrawl(
    () =>
      ++calls === 1
        ? Response.json({ detail: "slow" }, { status: 504 })
        : Response.json({ final_url: "https://acme.example/", identity: { name: "Acme" }, credits: 8 }),
    () => readBrandProfile("https://93.184.216.34/"),
  );
  assert.equal(calls, 2);
  assert.equal(result.brandName, "Acme");
});
