import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { spicrawlRoute } from "./spicrawl-route";
import { withSpicrawl } from "./spicrawl-testing";

test("a bad address gets a plain message, not the validation JSON", async () => {
  const { result } = await withSpicrawl(
    () => Response.json({}),
    async () => {
      const answer = async (body: unknown) => {
        const res = await spicrawlRoute(async () => z.object({ url: z.string().url(), maxPages: z.number() }).parse(body));
        return [res.status, ((await res.json()) as { error: string }).error];
      };
      return [await answer({ url: "nonsense", maxPages: 1 }), await answer({ url: "https://a.example", maxPages: "x" })];
    },
  );
  assert.deepEqual(result, [
    [400, "Enter a full web address, such as https://example.com."],
    [400, "Check the maxPages value."],
  ]);
});
