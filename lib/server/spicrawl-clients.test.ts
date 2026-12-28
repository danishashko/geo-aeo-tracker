// The Spicrawl commands of the CLI and the tools of the MCP server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer, type McpDeps } from "./mcp";
import { run, EXIT, type CliDeps } from "../../cli/src/run";
import { withSpicrawl, type Sent } from "./spicrawl-testing";

function cli(env: Record<string, string> = { SPICRAWL_API_KEY: "secret-key" }) {
  const out: string[] = [];
  const err: string[] = [];
  const none = async () => {
    throw new Error("not used");
  };
  const deps: CliDeps = {
    scrape: none,
    serp: none,
    audit: none,
    datasetId: (p) => p,
    env,
    skillText: () => "",
    installSkill: () => "",
    out: (t) => out.push(t),
    err: (t) => err.push(t),
  };
  return { deps, out: () => out.join("\n"), err: () => err.join("\n") };
}

const page = "https://93.184.216.34/a";
const content = "Acme makes widgets for teams that need them every week. Acme ships.";
const reply = (s: Sent) =>
  s.path === "/v1/brand"
    ? Response.json({ identity: { name: "Acme" } })
    : s.path === "/v1/batch"
      ? Response.json({ id: "j1" })
      : s.path === "/v1/batch/j1"
        ? Response.json({ status: "completed" })
        : s.path.startsWith("/v1/batch/j1/results")
          ? new Response(JSON.stringify({ url: page, status: "succeeded", http_status: 200, result: { content } }))
          : Response.json({ data: [{ id: "m1", name: "geo-aeo: a", url: page, enabled: true }] });

test("cli: commands state their cost first and stop at bad input", async () => {
  const h = cli();
  const { sent } = await withSpicrawl(reply, () => run(["brand-profile", "https://93.184.216.34/"], h.deps));
  assert.equal(sent[0].path, "/v1/brand");
  assert.match(h.err(), /8 credits/);
  assert.match(h.out(), /Name: +Acme/);

  assert.equal(await run(["site-check", "x.com", "--limit", "99"], h.deps), EXIT.usage);
  assert.equal(await run(["brand-profile", "x.com"], cli({}).deps), EXIT.usage);
  assert.equal(await run(["alerts", "remove"], h.deps), EXIT.usage);
  assert.equal(await run(["brand-audit", "x.com"], h.deps), EXIT.usage);
});

test("cli: cited-pages reports a bad address and shows counts and a quote", async () => {
  const h = cli();
  const { result } = await withSpicrawl(reply, () => run(["cited-pages", page, "not a url", "--brand", "Acme"], h.deps));
  assert.equal(result, EXIT.ok, h.err());
  assert.match(h.out(), /ERR +https:\/\/not a url/);
  assert.match(h.out(), /YES .*Acme x2/);
  assert.match(h.out(), /Acme: "\.\.\.Acme makes widgets/);
});

test("cli: adding a watched page says so and creates nothing", async () => {
  const h = cli();
  const { sent } = await withSpicrawl(reply, () => run(["alerts", "add", `${page}#top`], h.deps));
  assert.match(h.out(), /Already watched: /);
  assert.deepEqual(sent.map((s) => s.method), ["GET"]);
});

test("cli: an alert on someone else's monitor is refused", async () => {
  const h = cli();
  const { sent } = await withSpicrawl(reply, () => run(["alerts", "remove", "m2"], h.deps));
  assert.deepEqual(sent.map((s) => s.method), ["GET"]);
  assert.match(h.err(), /No such monitor/);
});

test("mcp: the Spicrawl tools are listed, and a bad cited page is one row", async () => {
  const deps: McpDeps = {
    scrape: async () => ({ answer: "", sources: [], cached: false }),
    serp: async (keyword) => ({ keyword, totalResults: 0, organicResults: [], targetRank: null, topCompetitors: [] }),
    audit: async (url) => ({ url }),
    datasetId: (p) => p,
  };
  await withSpicrawl(reply, async () => {
    const server = createMcpServer(deps);
    const [clientT, serverT] = InMemoryTransport.createLinkedPair();
    await server.connect(serverT);
    const client = new Client({ name: "test", version: "0.0.0" });
    await client.connect(clientT);
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const name of ["site_check", "read_cited_pages", "read_brand_profile", "page_alerts"])
      assert.ok(names.includes(name), name);
    assert.ok(!names.includes("brand_audit"));
    const res = (await client.callTool({
      name: "read_cited_pages",
      arguments: { urls: ["nonsense"], brand_terms: ["Acme"] },
    })) as { content: { text: string }[] };
    assert.equal(JSON.parse(res.content[0].text).pages[0].url, "nonsense");
  });
});
