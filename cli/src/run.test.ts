import { writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PendingSnapshot } from "../../lib/server/visibility";
import { historyExport } from "../../lib/analytics";
import { DEMO_STATE } from "../../lib/demo-data";
import { test } from "node:test";
import assert from "node:assert/strict";
import { run, EXIT, type CliDeps } from "./run";
import type { SerpResult } from "../../lib/server/sro-types";
import type { AuditReport } from "../../lib/server/audit";

const ANSWER =
  "The best scraping APIs are Acme and Rival. Acme is great and reliable for agents.";

function harness(over: Partial<CliDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const calls = { scrape: [] as string[], serp: 0, audit: [] as string[] };
  const deps: CliDeps = {
    scrape: async ({ provider }) => {
      calls.scrape.push(provider);
      return {
        answer: ANSWER,
        sources: ["https://acme.com/docs", "https://other.com"],
        cached: false,
      };
    },
    serp: async (keyword) => {
      calls.serp += 1;
      return {
        keyword,
        totalResults: 2,
        organicResults: [
          {
            position: 1,
            url: "https://a.com",
            domain: "a.com",
            title: "A",
            description: "",
            isTarget: false,
          },
          {
            position: 2,
            url: "https://acme.com",
            domain: "acme.com",
            title: "Acme",
            description: "",
            isTarget: true,
          },
        ],
        targetRank: 2,
        topCompetitors: [],
      } satisfies SerpResult;
    },
    audit: async (url) => {
      calls.audit.push(url);
      return {
        url,
        score: 40,
        checks: [
          {
            id: "x",
            label: "X",
            category: "content",
            pass: false,
            value: "Missing",
            detail: "Add X.",
          },
        ],
        llmsTxtPresent: false,
        schemaMentions: 0,
        blufDensity: 0,
        pass: { llmsTxt: false, schema: false, bluf: false },
      } as AuditReport;
    },
    datasetId: (p) => `ds_${p}`,
    env: { BRIGHT_DATA_KEY: "k" },
    skillText: () => "---\nname: geo-aeo-tracker\n---\nbody",
    installSkill: (dir) =>
      `${dir ?? "/home/u/.claude/skills/geo-aeo-tracker"}/SKILL.md`,
    out: (t) => out.push(t),
    err: (t) => err.push(t),
    ...over,
  };
  return { deps, out, err, calls, text: () => out.join("\n") };
}

test("cli: engines --json separates eligible, skipped and retired engines", async () => {
  const h = harness();
  assert.equal(await run(["engines", "--json"], h.deps), EXIT.ok);
  const data = JSON.parse(h.text());
  assert.deepEqual(
    data.engines.map((e: { id: string }) => e.id),
    ["chatgpt", "gemini", "google_ai"],
  );
  assert.deepEqual(
    data.skipped.map((r: { id: string }) => r.id),
    ["perplexity"],
  );
  assert.deepEqual(
    data.retired.map((r: { id: string }) => r.id),
    ["copilot", "grok"],
  );
});

test("cli: check scores eligible engines and prints a summary", async () => {
  const h = harness();
  const code = await run(
    [
      "check",
      "best",
      "scraping",
      "api",
      "--brand",
      "Acme",
      "--competitor",
      "Rival,Globex",
      "--website",
      "acme.com",
    ],
    h.deps,
  );
  assert.equal(code, EXIT.ok);
  assert.deepEqual(h.calls.scrape.sort(), ["chatgpt", "gemini", "google_ai"]);
  assert.match(h.text(), /"best scraping api"/);
  assert.match(
    h.text(),
    /mentioned, positive, site cited, 2 sources, competitors: Rival/,
  );
  assert.match(
    h.text(),
    /Average visibility: \d+ {2}\(3 of 3 engines answered\)/,
  );
  assert.match(h.text(), /Perplexity +SKIPPED/);
  assert.equal(h.err.length, 3); // one progress line per engine, on stderr
});

test("cli: check --json returns full answers and parses", async () => {
  const h = harness();
  await run(
    ["check", "best api", "--brand", "Acme", "--engine", "gemini", "--json"],
    h.deps,
  );
  const report = JSON.parse(h.text());
  assert.equal(report.results.length, 1);
  assert.equal(report.results[0].answer, ANSWER);
  assert.equal(report.summary.country, "US");
});

test("cli: --min-score exits 3 when visibility is below it", async () => {
  const h = harness();
  const code = await run(
    ["check", "best api", "--brand", "Acme", "--min-score", "100"],
    h.deps,
  );
  assert.equal(code, EXIT.belowMin);
  assert.match(h.err.join("\n"), /below --min-score 100/);
});

test("cli: check exits 1 when no engine answers", async () => {
  const h = harness({
    scrape: async () => {
      throw new Error("upstream down");
    },
  });
  assert.equal(
    await run(["check", "best api", "--brand", "Acme"], h.deps),
    EXIT.failed,
  );
  assert.match(h.text(), /ERROR {2}upstream down/);
});

test("cli: bad input exits 2 before any paid call", async () => {
  for (const args of [
    ["check", "best api"],
    ["check", "hi", "--brand", "Acme"],
    ["check", "best api", "--brand", "Acme", "--engine", "copilot"],
    ["check", "best api", "--brand", "Acme", "--country", "USA"],
    ["check", "best api", "--brand", "Acme", "--timeout", "1"],
    ["check", "best api", "--brand", "Acme", "--bogus"],
    ["serp"],
    ["audit"],
    ["nope"],
  ]) {
    const h = harness();
    assert.equal(await run(args, h.deps), EXIT.usage, args.join(" "));
    assert.equal(h.calls.scrape.length + h.calls.serp, 0, args.join(" "));
  }
});

test("cli: check and serp need BRIGHT_DATA_KEY", async () => {
  for (const args of [
    ["check", "best api", "--brand", "Acme"],
    ["serp", "best api"],
  ]) {
    const h = harness({ env: {} });
    assert.equal(await run(args, h.deps), EXIT.usage);
    assert.match(h.err.join("\n"), /BRIGHT_DATA_KEY is not set/);
    assert.equal(h.calls.scrape.length + h.calls.serp, 0);
  }
});

test("cli: audit adds https, prints failed checks, honours --min-score", async () => {
  const h = harness({ env: {} }); // audit needs no key
  assert.equal(await run(["audit", "example.com"], h.deps), EXIT.ok);
  assert.deepEqual(h.calls.audit, ["https://example.com"]);
  assert.match(h.text(), /score 40\/100/);
  assert.match(h.text(), /FAIL {2}X +Missing\n {6}Add X\./);
  assert.equal(
    await run(
      ["audit", "https://example.com", "--min-score", "50"],
      harness().deps,
    ),
    EXIT.belowMin,
  );
});

test("cli: audit errors exit 1", async () => {
  const h = harness({
    audit: async () => {
      throw new Error("URL points to a private or reserved address.");
    },
  });
  assert.equal(
    await run(["audit", "http://169.254.169.254/"], h.deps),
    EXIT.failed,
  );
  assert.match(h.err.join("\n"), /private or reserved/);
});

test("cli: serp prints results and the target rank", async () => {
  const h = harness();
  assert.equal(
    await run(
      ["serp", "best", "api", "--target", "acme.com", "--limit", "1"],
      h.deps,
    ),
    EXIT.ok,
  );
  assert.equal(h.calls.serp, 1);
  assert.match(h.text(), /^1 +A\n {4}https:\/\/a\.com/);
  assert.doesNotMatch(h.text(), /https:\/\/acme\.com\n/);
  assert.match(h.text(), /acme\.com: rank 2/);
});

test("cli: serp with no results exits 1", async () => {
  const h = harness({
    serp: async (k) => ({
      keyword: k,
      totalResults: 0,
      organicResults: [],
      targetRank: null,
      topCompetitors: [],
    }),
  });
  assert.equal(await run(["serp", "best api"], h.deps), EXIT.failed);
  assert.match(h.err.join("\n"), /no organic results/);
});

test("cli: --version and --help exit 0", async () => {
  const v = harness();
  assert.equal(await run(["--version"], v.deps), EXIT.ok);
  assert.equal(v.text(), "0.0.0-dev");
  const help = harness();
  assert.equal(await run(["--help"], help.deps), EXIT.ok);
  assert.match(help.text(), /Exit codes/);
});

test("cli: flags that do not apply to a command exit 2 before any call", async () => {
  for (const args of [
    ["serp", "best crm", "--country", "US"],
    ["audit", "example.com", "--brand", "Acme"],
    ["engines", "--limit", "3"],
    ["check", "best api", "--brand", "Acme", "--target", "acme.com"],
  ]) {
    const h = harness();
    assert.equal(await run(args, h.deps), EXIT.usage, args.join(" "));
    assert.match(h.err.join("\n"), /does not apply to/);
    assert.equal(
      h.calls.scrape.length + h.calls.serp + h.calls.audit.length,
      0,
    );
  }
});

test("cli: bad or non-http audit URLs exit 2 without fetching", async () => {
  for (const url of ["not a url", "ftp://example.com", "file:///etc/passwd"]) {
    const h = harness();
    assert.equal(await run(["audit", url], h.deps), EXIT.usage, url);
    assert.equal(h.calls.audit.length, 0, url);
  }
});

test("cli: `help` prints help; engines rejects extra arguments", async () => {
  const h = harness();
  assert.equal(await run(["help"], h.deps), EXIT.ok);
  assert.match(h.text(), /Exit codes/);
  assert.equal(await run(["engines", "extra"], harness().deps), EXIT.usage);
});

test("cli: help --json describes every command for agents", async () => {
  const h = harness({ env: {} });
  assert.equal(await run(["help", "--json"], h.deps), EXIT.ok);
  const d = JSON.parse(h.text());
  assert.deepEqual(
    d.commands.map((c: { name: string }) => c.name),
    [
      "check",
      "resume",
      "report",
      "changes",
      "answers",
      "gaps",
      "audit",
      "serp",
      "skill",
      "engines",
      "site-check",
      "cited-pages",
      "brand-profile",
      "alerts",
    ],
  );
  const check = d.commands[0];
  assert.equal(check.needsBrightDataKey, true);
  assert.ok(
    check.useWhen && check.cost && check.duration && check.examples.length,
  );
  assert.deepEqual(
    check.options.find((o: { flag: string }) => o.flag === "--engine").enum,
    ["chatgpt", "perplexity", "gemini", "google_ai"],
  );
  assert.deepEqual(Object.keys(d.exitCodes), ["0", "1", "2", "3"]);
  assert.equal(d.version, "0.0.0-dev");
  // --help --json and <command> --help --json give the same document.
  const h2 = harness();
  await run(["check", "--help", "--json"], h2.deps);
  assert.deepEqual(JSON.parse(h2.text()), d);
});

test("cli: help <command> and <command> --help print that command", async () => {
  for (const args of [
    ["help", "audit"],
    ["audit", "--help"],
  ]) {
    const h = harness();
    assert.equal(await run(args, h.deps), EXIT.ok);
    assert.match(h.text(), /^geo-aeo-tracker audit: /);
    assert.match(h.text(), /Use when: /);
    assert.match(h.text(), /Cost: Free/);
  }
  assert.equal(await run(["help", "nope"], harness().deps), EXIT.usage);
});

test("cli: with --json, errors are one JSON document on stdout", async () => {
  const usage = harness({ env: {} });
  assert.equal(
    await run(["check", "best api", "--brand", "Acme", "--json"], usage.deps),
    EXIT.usage,
  );
  const e = JSON.parse(usage.text()).error;
  assert.equal(e.type, "usage");
  assert.equal(e.exitCode, 2);
  assert.match(e.message, /BRIGHT_DATA_KEY/);

  const failed = harness({
    audit: async () => {
      throw new Error("Unable to fetch page (404)");
    },
  });
  assert.equal(
    await run(["audit", "example.com/x", "--json"], failed.deps),
    EXIT.failed,
  );
  assert.deepEqual(JSON.parse(failed.text()).error, {
    type: "failed",
    message: "Unable to fetch page (404)",
    exitCode: 1,
  });
  // Without --json nothing goes to stdout on error.
  const plain = harness({ env: {} });
  await run(["serp", "x"], plain.deps);
  assert.equal(plain.out.length, 0);
});

test("cli: every flag in the spec is parsed", async () => {
  const { COMMANDS } = await import("./spec");
  const known = [
    "dry-run",
    "demo",
    "file",
    "from",
    "mixed",
    "drops",
    "gains",
    "evidence",
    "token",
    "brand",
    "alias",
    "competitor",
    "website",
    "engine",
    "country",
    "timeout",
    "full",
    "min-score",
    "target",
    "limit",
    "json",
    "install",
    "dir",
    "id",
  ];
  for (const c of COMMANDS)
    for (const o of c.options) assert.ok(known.includes(o.name), o.name);
});

test("cli: skill prints SKILL.md, --install and --dir write it", async () => {
  const h = harness({ env: {} });
  assert.equal(await run(["skill"], h.deps), EXIT.ok);
  assert.match(h.text(), /^---\nname: geo-aeo-tracker/);
  const i = harness({ env: {} });
  assert.equal(await run(["skill", "--install", "--json"], i.deps), EXIT.ok);
  assert.equal(
    JSON.parse(i.text()).installed,
    "/home/u/.claude/skills/geo-aeo-tracker/SKILL.md",
  );
  const d = harness({ env: {} });
  await run(["skill", "--dir", "/x/skills/geo"], d.deps);
  assert.equal(d.text(), "Installed /x/skills/geo/SKILL.md");
  assert.equal(
    await run(["skill", "--brand", "x"], harness().deps),
    EXIT.usage,
  );
});

test("cli: --dry-run gives the exact same country plan as engines and makes no requests", async () => {
  const h = harness({ env: {} });
  assert.equal(
    await run(["engines", "--country", "hk", "--json"], h.deps),
    EXIT.ok,
  );
  const plan = JSON.parse(h.text());
  assert.equal(plan.country, "HK");
  assert.deepEqual(
    plan.engines.map((e: { id: string }) => e.id),
    ["gemini", "google_ai"],
  );
  h.out.length = 0;
  const args = [
    "check",
    "best crm",
    "--brand",
    "Acme",
    "--country",
    "hk",
    "--json",
  ];
  assert.equal(await run([...args, "--dry-run"], h.deps), EXIT.ok);
  const data = JSON.parse(h.text());
  assert.deepEqual(data.engines, plan.engines);
  assert.deepEqual(data.skipped, plan.skipped);
  assert.equal(data.requestsSent, 0);
  assert.equal(data.plannedRequests, 2);
  assert.equal(h.calls.scrape.length, 0);
  h.out.length = 0;
  assert.equal(
    await run([...args, "--dry-run", "--engine", "perplexity"], h.deps),
    EXIT.ok,
  );
  assert.equal(JSON.parse(h.text()).plannedRequests, 0);
  const live = harness();
  await run(args, live.deps);
  assert.deepEqual(live.calls.scrape, ["gemini", "google_ai"]);
});

test("cli: pending answers yield a token and resume only checks the specified job", async () => {
  const calls: string[] = [];
  const h = harness({
    scrape: async ({ resumeToken, provider, country }) => {
      calls.push([provider, country, resumeToken || "new"].join("/"));
      if (!resumeToken) throw new PendingSnapshot("fake-job");
      return { answer: ANSWER, sources: [], cached: false };
    },
  });
  const args = [
    "Best tools?",
    "--brand",
    "Acme",
    "--country",
    "ca",
    "--engine",
    "gemini",
    "--json",
  ];
  assert.equal(await run(["check", ...args], h.deps), EXIT.failed);
  const report = JSON.parse(h.text());
  assert.equal(report.results[0].status, "pending");
  assert.equal(report.summary.enginesPending, 1);
  assert.equal(report.summary.averageVisibility, null);
  h.out.length = 0;
  assert.equal(
    await run(
      ["resume", ...args, "--token", report.results[0].resumeToken],
      h.deps,
    ),
    EXIT.ok,
  );
  assert.equal(JSON.parse(h.text()).results[0].status, "ok");
  assert.deepEqual(calls, ["gemini/CA/new", "gemini/CA/fake-job"]);
});

test("cli: reject missing, conflicting and malformed options without contacting an engine", async () => {
  for (const args of [
    ["resume", "best crm", "--brand", "Acme", "--engine", "gemini"],
    [
      "resume",
      "best crm",
      "--brand",
      "Acme",
      "--engine",
      "gemini,chatgpt",
      "--token",
      "x",
    ],
    ["check", "best crm", "--brand", "Acme", "--engine", ","],
    ["engines", "--country", "USA"],
    ["report"],
    ["report", "--file", "data.json", "--demo"],
    ["changes", "--demo", "--drops", "--gains"],
    ["changes", "--demo", "--evidence", "0"],
    ["answers", "--demo", "--from", "2026-02-30"],
    ["answers", "--demo", "--engine", "abc"],
    ["gaps", "--demo", "--limit", "4"],
  ]) {
    const h = harness();
    assert.equal(await run(args, h.deps), EXIT.usage, args.join(" "));
    assert.equal(h.calls.scrape.length, 0);
  }
});

test("cli: read a JSON export, include historical Copilot, reject corrupted files", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "geo-history-"));
  const file = join(dir, "history.json");
  t.after(() => {
    unlinkSync(file);
    rmdirSync(dir);
  });
  const original = DEMO_STATE.runs[0];
  const legacy = { ...original, provider: "copilot" as const };
  writeFileSync(
    file,
    JSON.stringify(historyExport("Brand", [original, legacy])),
  );
  const h = harness({ env: {} });
  const args = ["answers", "--file", file, "--engine", "copilot", "--json"];
  assert.equal(await run(args, h.deps), EXIT.ok);
  const data = JSON.parse(h.text());
  assert.equal(data.demo, false);
  assert.equal(data.brand, "Brand");
  assert.deepEqual(data.results, [legacy]);
  for (const text of ['{"brand":"X","runs":[{}]}', "{"]) {
    h.out.length = 0;
    writeFileSync(file, text);
    assert.equal(await run(args, h.deps), EXIT.failed);
    assert.match(JSON.parse(h.text()).error.message, /Invalid/);
  }
});

test("cli: bundled history never sends data and supports the dashboard filters", async () => {
  const h = harness({ env: {} });
  const read = async (...args: string[]) => {
    h.out.length = 0;
    assert.equal(await run([...args, "--demo", "--json"], h.deps), EXIT.ok);
    return JSON.parse(h.text());
  };
  assert.equal((await read("report")).results.visibility, 57);
  assert.equal((await read("gaps")).results.length, 4);
  assert.equal((await read("answers", "--engine", "perplexity")).answers, 26);
  assert.equal(
    (await read("changes", "--evidence", "1")).results[0].delta,
    -70,
  );
  assert.equal(
    (await read("changes", "--mixed", "--gains")).results[0].delta,
    90,
  );
  assert.equal((await read("report", "--from", "2026-02-14")).answers, 13);
  assert.equal(h.calls.scrape.length, 0);
});
