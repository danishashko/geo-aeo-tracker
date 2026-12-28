import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { createMonitors, deleteMonitor, listMonitors } from "./page-monitors";
import { withSpicrawl, type Sent } from "./spicrawl-testing";
import { POST } from "../../app/api/spicrawl/monitors/route";

const mine = { id: "m1", name: "geo-aeo: a", url: "https://93.184.216.34/a", enabled: true, last_changed_at: "2026-01-01T00:00:00Z" };
const other = { id: "m2", name: "prices", url: "https://93.184.216.34/p", enabled: true };
const reply = (s: Sent) =>
  s.path.endsWith("changes?limit=1")
    ? Response.json({ data: [{ diff: "- a\n+ b" }] })
    : s.method === "GET"
      ? Response.json({ data: [mine, other] })
      : Response.json({}, { status: 201 });

test("only this app's monitors are listed or deleted", async () => {
  const { result } = await withSpicrawl(reply, listMonitors);
  assert.deepEqual(result.map((m) => [m.id, m.diff]), [["m1", "- a\n+ b"]]);
  const { sent } = await withSpicrawl(reply, () => assert.rejects(deleteMonitor("m2")));
  assert.ok(sent.every((s) => s.method === "GET"));
});

test("creates daily monitors, skips watched pages, keeps partial results", async () => {
  let posts = 0;
  const { result, sent } = await withSpicrawl(
    (s) => (s.method === "POST" && ++posts === 2 ? Response.json({}, { status: 409 }) : reply(s)),
    () => createMonitors([mine.url, "https://93.184.216.34/b", "https://93.184.216.34/c", "https://93.184.216.34/d"]),
  );
  assert.deepEqual(result.created, ["https://93.184.216.34/b"]);
  assert.equal(result.errors.length, 1);
  const made = sent.filter((s) => s.method === "POST");
  assert.equal(made.length, 2);
  assert.equal((made[0].body as { interval_seconds: number }).interval_seconds, 86400);
});

test("a fragment is the same page, and a watched page is reported", async () => {
  const { result, sent } = await withSpicrawl(reply, () =>
    createMonitors([`${mine.url}#top`, "https://93.184.216.34/b", "https://93.184.216.34/b#x", "nonsense", "https://93.184.216.34/c"]),
  );
  assert.deepEqual(result.created, ["https://93.184.216.34/b", "https://93.184.216.34/c"]);
  assert.deepEqual(result.existing, [`${mine.url}#top`, "https://93.184.216.34/b#x"]);
  assert.equal(result.errors.length, 1);
  assert.deepEqual(sent.filter((s) => s.method === "POST").map((s) => (s.body as { url: string }).url), result.created);
});

test("the route needs the monitor token", async () => {
  const call = (token?: string) =>
    POST(
      new NextRequest("http://localhost/api/spicrawl/monitors", {
        method: "POST",
        headers: token ? { "x-monitor-token": token } : {},
        body: JSON.stringify({ action: "list" }),
      }),
    );
  const { result, sent } = await withSpicrawl(reply, async () => {
    delete process.env.SPICRAWL_MONITOR_TOKEN;
    const off = await call("x");
    process.env.SPICRAWL_MONITOR_TOKEN = "t";
    const wrong = await call("x");
    const none = await call();
    delete process.env.SPICRAWL_MONITOR_TOKEN;
    return [off.status, wrong.status, none.status];
  });
  assert.deepEqual(result, [503, 401, 401]);
  assert.equal(sent.length, 0);
});
