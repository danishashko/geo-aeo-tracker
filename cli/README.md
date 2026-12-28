# GEO/AEO Tracker CLI

A free prompt tracker for the terminal. Check whether ChatGPT, Gemini and Google AI Mode mention your brand, link to your site or recommend a competitor.

[Dashboard](https://github.com/danishashko/geo-aeo-tracker) · [Live demo](https://geo-aeo-tracker-wine.vercel.app) · [MIT license](https://github.com/danishashko/geo-aeo-tracker/blob/main/LICENSE)

## Try it without a key

```bash
npx geo-aeo-tracker report --demo
npx geo-aeo-tracker changes --demo --evidence 1
npx geo-aeo-tracker engines --country US
npx geo-aeo-tracker check "Best meal kits?" --brand Forkful --dry-run
npx geo-aeo-tracker audit https://example.com
```

The CLI and page audit are free. Live prompt checks use your [Bright Data](https://brightdata.com/?utm_source=geo-tracker-os) account and may incur charges for each engine. Set `BRIGHT_DATA_KEY` in your environment before running a check.

## Compare saved answers

In the demo, ChatGPT’s US score for one meal kit prompt drops from 89 to 19. Run `changes --demo --evidence 1` to read both answers and their source links.

Select **Export** then **JSON for CLI** on the dashboard. Replace `answers.json` below with the path to your download. These commands run locally without a key. Keep the file private if your prompts contain sensitive details.

```bash
npx geo-aeo-tracker report --file answers.json
npx geo-aeo-tracker changes --file answers.json --drops --limit 10
npx geo-aeo-tracker answers --file answers.json --engine gemini --country US --from 2026-02-01 --json
npx geo-aeo-tracker gaps --file answers.json
```

- `report` shows average visibility, mentions, sources and trends by engine.
- `changes` compares the latest two answers per prompt and engine in the selected history. It hides pairs from different countries unless you add `--mixed`. Choose `--country GB` to compare only British answers. Add `--gains` or `--drops` to filter the five largest changes.
- `answers` prints full responses and source URLs, newest first.
- `gaps` counts each domain once per answer that omitted your brand.

## Track your brand in AI answers

```bash
npx geo-aeo-tracker check "What is the best CRM for a small business?" --brand HubSpot --competitor Salesforce,Pipedrive,Zoho --website hubspot.com --engine chatgpt,gemini,google_ai
```

The CLI skips unavailable engines and unsupported countries before sending a prompt. Use `engines --country US` to check eligibility. The [Bright Data outage](https://docs.brightdata.com/release-notes) affects new Perplexity checks. You can still read saved answers with `answers --engine perplexity --file answers.json`.

A real run (11 Nov 2026, Perplexity left out during a Bright Data outage):

```
ChatGPT         100  mentioned, positive, site cited, 5 sources, competitors: Pipedrive, Zoho
Gemini          60   mentioned, positive, 14 sources, competitors: Pipedrive, Zoho
Google AI Mode  93   mentioned, positive, site cited, 7 sources, competitors: Pipedrive, Zoho

Average visibility: 84  (3 of 3 engines answered)
```

Each engine gets a visibility score from 0 to 100 (mentions, position and whether your site is cited), plus sentiment and the competitors it named. Engines run in parallel; a run takes 1 to 5 minutes and bills Bright Data once per engine.

| Option | |
|---|---|
| `--brand <name>` | Brand to look for (required) |
| `--alias <name>` | Another name for the brand, repeatable |
| `--competitor <name>` | Competitor to count, repeatable or comma-separated |
| `--website <domain>` | Your domain; a cited source on it adds to the score |
| `--engine <id>` | `chatgpt`, `gemini` or `google_ai`, repeatable. Defaults to all eligible engines |
| `--country <cc>` | 2-letter country to ask from. Default US |
| `--dry-run` | Preview request count and skip reasons offline, without a key |
| `--timeout <seconds>` | Per-engine deadline. Default 300 |
| `--full` | Print each full answer |
| `--min-score <n>` | Exit 3 if the average visibility is below `n` |

## Collect a late answer

A check can return `pending` when Bright Data is still collecting an answer. Save `results[].resumeToken` privately. Run `resume` with the same prompt, country, engine, brand and scoring options to check the existing job. Replace `TOKEN` with the token for that engine.

```bash
npx geo-aeo-tracker resume "Best meal kits?" --brand Forkful --engine gemini --country US --token TOKEN --json
```

Only completed answers count toward average visibility. If every engine is pending or failed, the command exits with code 1. Read `results` before retrying. Running `check` again can start another paid request.

## GEO/AEO audit (free)

```bash
npx geo-aeo-tracker audit https://acme.com
```

20 checks for AI search readiness, scored 0 to 100: llms.txt, AI crawler access in robots.txt, sitemap, JSON-LD and FAQ schema, Open Graph, answer-first (BLUF) content, headings, content depth, server-side rendering and more. Failed checks print how to fix them.

## Google rank

```bash
npx geo-aeo-tracker serp "best crm for startups" --target acme.com --limit 10
```

## In CI

Every command takes `--json`. `check` and `audit` take `--min-score` and exit with code 3 below it, so a scheduled GitHub Actions job can fail when visibility drops.

| Exit code | Meaning |
|---|---|
| 0 | OK |
| 1 | Failed (no engine answered, page not reachable, no results) |
| 2 | Bad usage or missing `BRIGHT_DATA_KEY` |
| 3 | Below `--min-score` |

## For AI agents

**One-prompt setup.** Paste this into Claude Code, Codex, Cursor or any agent that can run shell commands, with your brand filled in:

```text
Use the geo-aeo-tracker CLI to check how AI search sees my brand. First run
`npx -y geo-aeo-tracker skill --install`, then `npx -y geo-aeo-tracker help --json`
to learn the commands. Audit my site for free, then run one `check` with --json.
Brand: <name>. Site: <domain>. Competitors: <a, b>. A buyer question: "<question>".
BRIGHT_DATA_KEY is already in my environment. Report the average visibility, the
engines that miss us, the competitors they name instead, and the top 3 fixes.
```

- `help --json` describes every command: when to use it, flags, defaults, cost, duration, the JSON output fields and the exit codes.
- With `--json`, stdout is always one JSON document, errors included: `{"error":{"type":"usage","message":"...","exitCode":2}}`. Progress goes to stderr.
- It never prompts. Exit code 2 means bad input or a missing key, so nothing was billed.
- `skill --install` writes an [Agent Skill](https://github.com/danishashko/geo-aeo-tracker/blob/main/cli/skill/SKILL.md) to `~/.claude/skills/geo-aeo-tracker/` so Claude Code picks the CLI up whenever you ask about AI visibility. `--dir <folder>` writes it anywhere else.
- The package ships [`llms.txt`](https://github.com/danishashko/geo-aeo-tracker/blob/main/cli/llms.txt) with the rules agents should follow.

## Spicrawl (optional)

These commands need only `SPICRAWL_API_KEY`:

| Command | What it does | Uses |
|---------|--------------|------|
| `site-check <url> [--limit 10]` | AEO audit across a site | 1 map request (3 credits in our test runs) |
| `cited-pages <url...> --brand <name>` | How often cited pages name you, with a quote | 1 scrape per URL |
| `brand-profile <url>` | Name and description from a homepage | 8 credits |
| `alerts [list\|add\|check\|remove]` | Daily change alerts on pages | 1 monitor per page |

Alerts notify nobody unless `SPICRAWL_WEBHOOK_ID` is set; read them with `alerts list`.

## Setup

- Node.js 20.12 or newer.
- `BRIGHT_DATA_KEY` for live `check`, `resume` and `serp`. `BRIGHT_DATA_SERP_ZONE` names your SERP API zone (default `serp_api1`).
- `.env.local` and `.env` in the current folder are read if present. Variables already set in your shell win.

`npx geo-aeo-tracker engines` lists the engines, their Bright Data dataset IDs and known outages.

MIT licensed.
