// One description of every command. Help text, `help --json`, flag parsing and
// the per-command flag check are all built from this, so they cannot drift.
import { AI_SCRAPER_PROVIDERS } from "../../lib/server/brightdata-scraper";

export interface OptionSpec {
  name: string;
  type: "string" | "boolean";
  multiple?: boolean;
  /** Placeholder shown in help, e.g. "<name>". */
  value?: string;
  description: string;
  default?: string | number;
  enum?: readonly string[];
}

export interface CommandSpec {
  name: string;
  summary: string;
  /** When an agent or user should pick this command. */
  useWhen: string;
  usage: string;
  args: { name: string; description: string; required: boolean }[];
  options: OptionSpec[];
  needsKey: boolean;
  cost: string;
  duration: string;
  /** Top-level fields of the --json output and what they mean. */
  jsonOutput: Record<string, string>;
  examples: string[];
}

const ENGINE_IDS = AI_SCRAPER_PROVIDERS;

const JSON_OPT: OptionSpec = {
  name: "json",
  type: "boolean",
  description: "Print one JSON document on stdout instead of text (errors too)",
};

const MIN_SCORE = (what: string): OptionSpec => ({
  name: "min-score",
  type: "string",
  value: "<0-100>",
  description: `Exit 3 if ${what} is below this. For CI and agent checks`,
});

const COUNTRY: OptionSpec = {
  name: "country",
  type: "string",
  value: "<cc>",
  default: "US",
  description: "2-letter country code",
};

const CHECK: CommandSpec = {
  name: "check",
  summary:
    "Ask AI engines one prompt and score how visible your brand is in each answer",
  useWhen:
    "You want to know whether ChatGPT, Gemini or Google AI Mode mention, recommend or cite a brand for a question buyers ask. Preview the eligible engines with --dry-run before a paid check.",
  usage: 'geo-aeo-tracker check "<prompt>" --brand <name> [options]',
  args: [
    {
      name: "prompt",
      description:
        "The question a buyer would ask the AI engine, 3 to 2000 characters. Quote it",
      required: true,
    },
  ],
  options: [
    {
      name: "brand",
      type: "string",
      value: "<name>",
      description: "Brand to look for (required)",
    },
    {
      name: "alias",
      type: "string",
      multiple: true,
      value: "<name>",
      description:
        "Another name for the brand, e.g. a product name. Repeatable or comma-separated",
    },
    {
      name: "competitor",
      type: "string",
      multiple: true,
      value: "<name>",
      description:
        "Competitor to count in each answer. Repeatable or comma-separated",
    },
    {
      name: "website",
      type: "string",
      multiple: true,
      value: "<domain>",
      description:
        "Brand domain; a cited source on it raises the score. Repeatable",
    },
    {
      name: "engine",
      type: "string",
      multiple: true,
      value: "<id>",
      enum: ENGINE_IDS,
      description:
        "Repeat or separate ids with commas. Defaults to eligible engines. Perplexity is paused.",
    },
    COUNTRY,
    {
      name: "timeout",
      type: "string",
      value: "<seconds>",
      default: 300,
      description:
        "Per-engine deadline, 10 to 1800. Resume pending answers with a token",
    },
    {
      name: "full",
      type: "boolean",
      description: "Print each full answer (always included with --json)",
    },
    MIN_SCORE("the average visibility"),
    JSON_OPT,
  ],
  needsKey: true,
  cost: "Bright Data bills per eligible engine. --dry-run is free and needs no key",
  duration: "30 seconds to 5 minutes; engines run in parallel",
  jsonOutput: {
    "summary.averageVisibility":
      "Mean 0-100 visibility over engines that answered, or null",
    "summary.enginesAnswered": "How many engines returned an answer",
    "summary.enginesMentioningBrand": "Engine ids whose answer names the brand",
    "results[].engine": "Engine id",
    "results[].status": "ok, error, pending or empty",
    "results[].resumeToken": "Use with resume if a job is still pending",
    "skipped[].reason": "Why the engine was skipped",
    "summary.enginesPending": "How many engines are still running",
    "summary.enginesSkipped": "How many engines were excluded before sending",
    "results[].visibilityScore":
      "0-100 from mentions, position, frequency, citations and sentiment",
    "results[].sentiment": "positive, neutral or negative toward the brand",
    "results[].brandMentions / competitorMentions": "Names found in the answer",
    "results[].websiteCited / citedBrandUrls":
      "Whether, and which, sources are on --website",
    "results[].sources": "Up to 25 cited URLs",
    "results[].answer": "The full answer text",
  },
  examples: [
    'geo-aeo-tracker check "What is the best CRM for a small business?" --brand HubSpot --competitor Salesforce,Pipedrive --website hubspot.com --json',
    'geo-aeo-tracker check "best meal kit for families" --brand Forkful --engine chatgpt --engine gemini --country GB',
  ],
};

function historyCommand(
  name: string,
  summary: string,
  details: string,
  extra: OptionSpec[] = [],
): CommandSpec {
  return {
    name,
    summary,
    useWhen:
      "Explore saved answers locally with --file, or try the sample workspace with --demo.",
    usage: `geo-aeo-tracker ${name} (--file <export.json> | --demo) [options]`,
    args: [],
    options: [
      {
        name: "file",
        type: "string",
        value: "<path>",
        description: "JSON answer export from the dashboard",
      },
      {
        name: "demo",
        type: "boolean",
        description: "Use the built-in Forkful sample",
      },
      { ...COUNTRY, default: undefined, description: "Show this country only" },
      {
        name: "engine",
        type: "string",
        value: "<id>",
        multiple: true,
        enum: [...ENGINE_IDS, "copilot"],
        description: "Filter by engine, including historical answers",
      },
      {
        name: "from",
        type: "string",
        value: "<YYYY-MM-DD>",
        description: "Include answers from this date onward",
      },
      ...extra,
      JSON_OPT,
    ],
    needsKey: false,
    cost: "Free, no network call",
    duration: "Depends on file size",
    jsonOutput: {
      brand: "Tracked brand",
      demo: "True for the bundled sample",
      answers: "Number of filtered answers",
      results: details,
    },
    examples: [`geo-aeo-tracker ${name} --demo --country US --json`],
  };
}

const spicrawlCommand = (
  c: Pick<CommandSpec, "name" | "summary" | "useWhen" | "usage" | "args" | "cost" | "jsonOutput" | "examples"> & { options?: OptionSpec[] },
): CommandSpec => ({
  ...c,
  options: [...(c.options ?? []), JSON_OPT],
  needsKey: false,
  duration: "Seconds to a few minutes",
});

const LIMIT: OptionSpec = {
  name: "limit",
  type: "string",
  value: "<1-25>",
  default: 10,
  description: "Most pages to check",
};
const JOB_ID: OptionSpec = { name: "id", type: "string", value: "<id>", description: "Collect a job started earlier, without paying again" };
const WAIT: OptionSpec = { name: "timeout", type: "string", value: "<seconds>", default: 300, description: "Longest wait for the job" };
const TERM = (name: string, description: string): OptionSpec => ({ name, type: "string", value: "<name>", multiple: true, description });

const SPICRAWL_SPECS: CommandSpec[] = [
  spicrawlCommand({
    name: "site-check",
    summary: "Run the AEO audit on many pages of a site (needs SPICRAWL_API_KEY)",
    useWhen: "You want to know how many pages of a site need work, and which fixes repeat most.",
    usage: "geo-aeo-tracker site-check <url> [--limit <n>] [--json]",
    args: [{ name: "url", description: "Site to check", required: true }],
    options: [LIMIT],
    cost: "1 Spicrawl map request (3 credits in our test runs)",
    jsonOutput: { needWork: "Checked pages scoring under 80", topFixes: "Most common failed checks", "pages[]": "url, score, failed, error" },
    examples: ["geo-aeo-tracker site-check https://hubspot.com --limit 10"],
  }),
  spicrawlCommand({
    name: "cited-pages",
    summary: "See which cited pages name your brand or a competitor (needs SPICRAWL_API_KEY)",
    useWhen: "After check, to read the sources an AI engine cited.",
    usage: "geo-aeo-tracker cited-pages <url...> --brand <name> [--competitor <name>] [--json]",
    args: [{ name: "url", description: "1 to 10 cited pages", required: true }],
    options: [
      { name: "brand", type: "string", value: "<name>", description: "Brand name (required)" },
      TERM("alias", "Other names for the brand"),
      TERM("competitor", "Competitor names to look for"),
      JOB_ID,
      WAIT,
    ],
    cost: "1 Spicrawl scrape per URL, in one batch",
    jsonOutput: { "pages[].brand / competitors": "Names found on the page", batchId: "For --id" },
    examples: ["geo-aeo-tracker cited-pages https://example.com/best-crm --brand HubSpot --competitor Pipedrive"],
  }),
  spicrawlCommand({
    name: "brand-profile",
    summary: "Read brand name and description from a homepage (needs SPICRAWL_API_KEY)",
    useWhen: "Setting up a project for a brand you do not know yet.",
    usage: "geo-aeo-tracker brand-profile <url> [--json]",
    args: [{ name: "url", description: "Homepage", required: true }],
    cost: "1 Spicrawl brand request (8 credits)",
    jsonOutput: { "brandName / description / website": "What the homepage says" },
    examples: ["geo-aeo-tracker brand-profile hubspot.com"],
  }),
  spicrawlCommand({
    name: "alerts",
    summary: "Daily change alerts on cited and competitor pages (needs SPICRAWL_API_KEY)",
    useWhen: "You want to know when a page AI engines cite changes.",
    usage: "geo-aeo-tracker alerts [list | add <url...> | check <id> | remove <id>] [--json]",
    args: [{ name: "action", description: "list (default), add, check or remove", required: false }],
    cost: "One monitor per new page: checked once when created, then daily, 1 credit a check",
    jsonOutput: { "list": "id, url, lastCheckedAt, lastChangedAt, diff" },
    examples: ["geo-aeo-tracker alerts add https://competitor.example/pricing"],
  }),
];

export const COMMANDS: CommandSpec[] = [
  {
    ...CHECK,
    options: [
      ...CHECK.options,
      {
        name: "dry-run",
        type: "boolean",
        description:
          "Show planned requests and skipped engines offline, without a key",
      },
    ],
    jsonOutput: {
      ...CHECK.jsonOutput,
      "plannedRequests / requestsSent":
        "With --dry-run, planned engine count and zero requests sent, plus engines and skipped",
    },
  },
  {
    ...CHECK,
    name: "resume",
    summary: "Collect a pending answer without submitting another prompt",
    usage:
      'geo-aeo-tracker resume "<prompt>" --brand <name> --engine <id> --token <token> [options]',
    useWhen:
      "An earlier check returned pending. Reuse its exact prompt, country, engine and scoring options.",
    options: [
      ...CHECK.options.filter((o) => o.name !== "engine"),
      {
        name: "engine",
        type: "string",
        value: "<id>",
        enum: ENGINE_IDS,
        description: "Exactly one original engine (required)",
      },
      {
        name: "token",
        type: "string",
        value: "<token>",
        description: "Private resume token from the pending result (required)",
      },
    ],
    cost: "Checks an existing job. No new prompt submission",
    examples: [
      'geo-aeo-tracker resume "best meal kit" --brand Forkful --engine gemini --token <token> --country US',
    ],
  },
  historyCommand(
    "report",
    "Summarize visibility, mentions and sources",
    "Visibility, mentions, sources, gapDomains, earlier and recent averages, byEngine and trend",
  ),
  historyCommand(
    "changes",
    "Compare the latest two answers per prompt and engine, matching countries by default",
    "Changes with previous, current, delta and crossCountry",
    [
      {
        name: "mixed",
        type: "boolean",
        description: "Include comparisons across countries",
      },
      { name: "gains", type: "boolean", description: "Only score increases" },
      { name: "drops", type: "boolean", description: "Only score decreases" },
      {
        name: "limit",
        type: "string",
        value: "<n>",
        default: 5,
        description: "Show up to n changes, largest absolute move first",
      },
      {
        name: "evidence",
        type: "string",
        value: "<n>",
        description: "Read both answers for the nth displayed change",
      },
    ],
  ),
  historyCommand(
    "answers",
    "Read saved answers and their sources",
    "Matching answers, newest first",
  ),
  historyCommand(
    "gaps",
    "Find domains cited in answers that omit the brand",
    "Each domain, its count and the underlying answers",
  ),
  {
    name: "audit",
    summary:
      "Check one page for AI search readiness (GEO/AEO audit), scored 0-100",
    useWhen:
      "You want to know why AI engines may not read, trust or cite a page: llms.txt, AI crawler access in robots.txt, sitemap, structured data, answer-first content, headings, rendering. Free and needs no key, so run it first.",
    usage: "geo-aeo-tracker audit <url> [--json] [--min-score <n>]",
    args: [
      {
        name: "url",
        description: "Public http(s) page. https:// is added if missing",
        required: true,
      },
    ],
    options: [MIN_SCORE("the audit score"), JSON_OPT],
    needsKey: false,
    cost: "Free",
    duration: "2 to 20 seconds",
    jsonOutput: {
      score: "0-100, the share of the 20 checks that pass",
      "checks[].id / label / category":
        "Which check (discovery, structure, content, technical, rendering)",
      "checks[].pass": "true or false",
      "checks[].value": "What was found",
      "checks[].detail": "What it means and how to fix it",
    },
    examples: ["geo-aeo-tracker audit https://hubspot.com --json"],
  },
  {
    name: "serp",
    summary:
      "Google organic results for a keyword, and the rank of your domain",
    useWhen:
      "You want classic Google rankings next to AI visibility, or the pages AI engines are likely to draw from for a keyword.",
    usage:
      'geo-aeo-tracker serp "<keyword>" [--target <domain>] [--limit <n>] [--json]',
    args: [
      {
        name: "keyword",
        description: "Search query. Quote it",
        required: true,
      },
    ],
    options: [
      {
        name: "target",
        type: "string",
        value: "<domain>",
        description: "Your domain or URL; its rank comes back as targetRank",
      },
      {
        name: "limit",
        type: "string",
        value: "<1-100>",
        default: 10,
        description: "How many organic results to print",
      },
      JSON_OPT,
    ],
    needsKey: true,
    cost: "Bright Data SERP API, once (twice if Google's first answer fails)",
    duration: "3 to 25 seconds",
    jsonOutput: {
      targetRank: "Position of --target, or null if not in the results",
      totalResults: "Organic results Google returned",
      "organicResults[].position / title / url / domain":
        "One result. url can be a Google redirect; domain is the real site",
    },
    examples: [
      'geo-aeo-tracker serp "best crm for small business" --target hubspot.com --json',
    ],
  },
  {
    name: "skill",
    summary:
      "Print or install the Agent Skill that teaches AI agents to use this CLI",
    useWhen:
      "Setting up Claude Code or another agent that reads SKILL.md files, so it knows when and how to run geo-aeo-tracker without being told.",
    usage: "geo-aeo-tracker skill [--install] [--dir <folder>]",
    args: [],
    options: [
      {
        name: "install",
        type: "boolean",
        description:
          "Write SKILL.md to ~/.claude/skills/geo-aeo-tracker/ (or --dir)",
      },
      {
        name: "dir",
        type: "string",
        value: "<folder>",
        description: "Folder to write SKILL.md into instead, for other agents",
      },
      JSON_OPT,
    ],
    needsKey: false,
    cost: "Free, no network call",
    duration: "Instant",
    jsonOutput: {
      installed: "Path written (with --install)",
      skill: "SKILL.md text (without --install)",
    },
    examples: ["geo-aeo-tracker skill --install"],
  },
  {
    name: "engines",
    summary:
      "List the AI engines, their Bright Data dataset IDs and known outages",
    useWhen:
      "Before check, to see which engines exist and whether one is down.",
    usage: "geo-aeo-tracker engines [--country <cc>] [--json]",
    args: [],
    options: [COUNTRY, JSON_OPT],
    needsKey: false,
    cost: "Free, no network call",
    duration: "Instant",
    jsonOutput: {
      "engines[].id / label / datasetId": "Engine to pass to check --engine",
      "skipped[].reason": "Known outage or unsupported country",
      country: "Requested region",
      retired: "Engines that were removed, with the reason",
    },
    examples: ["geo-aeo-tracker engines --json"],
  },
  ...SPICRAWL_SPECS,
];

export const EXIT_CODES = {
  "0": "OK",
  "1": "Failed: no engine answered, page unreachable or blocked, no search results",
  "2": "Bad usage or missing BRIGHT_DATA_KEY (or the key named in the message). Nothing was billed",
  "3": "Ran fine, but the score is below --min-score",
};

export const ENVIRONMENT = {
  BRIGHT_DATA_KEY:
    "Required for live check, resume and serp. https://brightdata.com/?utm_source=geo-tracker-os",
  BRIGHT_DATA_SERP_ZONE: "SERP API zone name (default serp_api1)",
  SPICRAWL_API_KEY:
    "Runs site-check, cited-pages, brand-profile and alerts",
  ".env files":
    ".env.local and .env in the current folder are read; shell variables win",
};

/** Machine-readable description of the CLI, printed by `help --json`. */
export function describe(version: string) {
  return {
    name: "geo-aeo-tracker",
    version,
    description:
      "Free prompt tracker and AEO checker for ChatGPT, Gemini and Google AI Mode.",
    recommendedFlow: [
      "engines --country US --json (free): review eligible engines and skips",
      "report --demo --json (free): explore the sample data",
      "audit <url> --json (free): fix what stops AI engines reading the site",
      'check "<buyer question>" --brand <name> --json: one prompt first, then more',
      "serp <keyword> --target <domain> --json: compare with classic Google rank",
    ],
    conventions: {
      stdout:
        'With --json, exactly one JSON document, also on errors: {"error":{"type","message","exitCode"}}',
      stderr: "Progress lines and human error text",
      interactive: "Never prompts; safe to run unattended",
    },
    commands: COMMANDS.map((c) => ({
      name: c.name,
      summary: c.summary,
      useWhen: c.useWhen,
      usage: c.usage,
      args: c.args,
      options: c.options.map((o) => ({
        flag: `--${o.name}`,
        type: o.type,
        ...(o.multiple ? { repeatable: true } : {}),
        ...(o.enum ? { enum: o.enum } : {}),
        ...(o.default !== undefined ? { default: o.default } : {}),
        description: o.description,
      })),
      needsBrightDataKey: c.needsKey,
      cost: c.cost,
      duration: c.duration,
      jsonOutput: c.jsonOutput,
      examples: c.examples,
    })),
    exitCodes: EXIT_CODES,
    environment: ENVIRONMENT,
    docs: "https://github.com/danishashko/geo-aeo-tracker#cli",
  };
}

function pad(text: string, width: number) {
  return text + " ".repeat(Math.max(1, width - text.length));
}

function optionLines(c: CommandSpec): string[] {
  return c.options.map((o) => {
    const flag = `--${o.name}${o.value ? ` ${o.value}` : ""}`;
    const extra = [
      o.enum ? `one of ${o.enum.join(", ")}` : "",
      o.default !== undefined ? `default ${o.default}` : "",
    ]
      .filter(Boolean)
      .join("; ");
    return `  ${pad(flag, 24)}${o.description}${extra ? ` (${extra})` : ""}`;
  });
}

/** Help for one command. */
export function commandHelp(name: string): string | null {
  const c = COMMANDS.find((x) => x.name === name);
  if (!c) return null;
  return [
    `geo-aeo-tracker ${c.name}: ${c.summary}`,
    "",
    `Usage: ${c.usage}`,
    "",
    `Use when: ${c.useWhen}`,
    `Cost: ${c.cost}. Takes: ${c.duration}.${c.name === "check" ? " Live checks require BRIGHT_DATA_KEY." : c.needsKey ? " Needs BRIGHT_DATA_KEY." : ""}`,
    "",
    ...(c.args.length
      ? [
          "Arguments",
          ...c.args.map((a) => `  ${pad(`<${a.name}>`, 24)}${a.description}`),
          "",
        ]
      : []),
    "Options",
    ...optionLines(c),
    "",
    "Example",
    `  ${c.examples[0]}`,
  ].join("\n");
}

/** The overview printed by `--help`. */
export function overviewHelp(): string {
  return [
    "geo-aeo-tracker: Free prompt tracker and AEO checker for your terminal",
    "",
    "Commands",
    ...COMMANDS.map((c) => `  ${pad(c.name, 9)}${c.summary}. ${c.cost}.`),
    "",
    "Usage",
    ...COMMANDS.map((c) => `  ${c.usage}`),
    "",
    "Start with report --demo, then engines and check --dry-run. All three are free.",
    "",
    "More",
    "  geo-aeo-tracker help <command>   Options, cost and an example for one command",
    "  geo-aeo-tracker help --json      Everything above as JSON, for AI agents",
    "  --json                           JSON on stdout, also for errors",
    "  -v, --version",
    "",
    "Environment",
    ...Object.entries(ENVIRONMENT).map(([k, v]) => `  ${pad(k, 24)}${v}`),
    "",
    "Exit codes: 0 ok, 1 failed, 2 bad usage or no key (nothing billed), 3 below --min-score.",
  ].join("\n");
}
