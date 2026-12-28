import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns/promises";
import { syncBuiltinESMExports } from "node:module";
import { checkSite } from "./site-check";
import { withSpicrawl, type Sent } from "./spicrawl-testing";
import type { AuditReport } from "./audit";

// IP literals pass the SSRF check without DNS, so this stays offline.
const ROOT = "https://93.184.216.34/";
const map = () =>
  Response.json({
    links: [ROOT, `${ROOT}a`, `${ROOT}b`, `${ROOT}c`, `${ROOT}file.pdf`, "https://elsewhere.example/x"].map(
      (url) => ({ url }),
    ),
  });
const report = (score: number, pass: boolean) =>
  ({ score, checks: [{ id: "h1", label: "H1", detail: "Add one.", pass }] }) as AuditReport;

test("one map request, limited pages, summary and partial results", async () => {
  const audited: string[] = [];
  const { result, sent } = await withSpicrawl(map, () =>
    checkSite(ROOT, 3, async (url) => {
      audited.push(url);
      if (url.endsWith("b")) throw new Error("Unable to fetch page (500)");
      return url.endsWith("a") ? report(50, false) : report(90, true);
    }),
  );
  assert.deepEqual(sent.map((s) => s.path).filter((p) => p.startsWith("/v1/")), ["/v1/map"]);
  assert.deepEqual(audited.sort(), [ROOT, `${ROOT}a`, `${ROOT}b`]);
  assert.equal(result.found, 4);
  assert.equal(result.checked, 2);
  assert.equal(result.needWork, 1);
  assert.deepEqual(result.topFixes, [{ id: "h1", label: "H1", detail: "Add one.", pages: 1 }]);
  assert.match(result.pages.at(-1)?.error ?? "", /500/);
});

// DNS is stubbed so that a made-up host passes the SSRF check offline.
function stubDns(t: TestContext) {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
}

const mapBody = (sent: Sent[]) => sent.find((s) => s.path === "/v1/map")?.body as { url: string; limit: number };

test("www is the same site; the given page comes first, then each section in turn", async (t) => {
  stubDns(t);
  const links = ["about/a", "about/b", "about/c", "blog/2024/y", "blog/x", "docs/d", "", "about/a#top"].map((p) => ({
    url: `https://www.acme.test/${p}`,
  }));
  links.push({ url: "https://shop.acme.test/z" });
  const audited: string[] = [];
  const { result, sent } = await withSpicrawl(
    () => Response.json({ links }),
    () => checkSite("https://acme.test/", 5, async (url) => (audited.push(url), report(90, true))),
  );
  assert.deepEqual(
    audited.sort(),
    ["", "about/a", "about/b", "blog/x", "docs/d"].map((p) => `https://www.acme.test/${p}`).sort(),
  );
  assert.equal(result.found, 7);
  assert.equal(mapBody(sent).limit, 5000);
});

test("the map starts where the address redirects to, if that is the same site", async (t) => {
  stubDns(t);
  for (const [location, mapped] of [
    ["https://www.acme.test/", "https://www.acme.test/"],
    ["https://elsewhere.test/", "https://acme.test/"],
  ]) {
    let hops = 0;
    const { sent } = await withSpicrawl(
      (s) =>
        s.path === "/v1/map"
          ? Response.json({ links: [] })
          : hops++ === 0
            ? new Response(null, { status: 301, headers: { location } })
            : new Response("ok"),
      () => checkSite("https://acme.test/", 1, async () => report(90, true)),
    );
    assert.equal(mapBody(sent).url, mapped);
  }
});

test("a cut list is not reported as a count", async () => {
  const { result } = await withSpicrawl(
    () => Response.json({ links: [{ url: ROOT }], truncated: true }),
    () => checkSite(ROOT, 1, async () => report(90, true)),
  );
  assert.equal(result.found, null);
});

test("a private address is refused before any request", async () => {
  const { sent } = await withSpicrawl(map, () => assert.rejects(checkSite("http://127.0.0.1/", 3)));
  assert.equal(sent.length, 0);
});
