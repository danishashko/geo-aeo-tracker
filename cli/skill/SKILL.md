---
name: geo-aeo-tracker
description: Check how ChatGPT, Gemini and Google AI Mode see a brand, and audit a website for AI search (GEO/AEO). Use when the user asks about AI visibility, brand mentions or citations in AI answers, LLM SEO, generative or answer engine optimization, llms.txt, or why AI tools do not recommend or cite their site.
---

# GEO/AEO Tracker

Use the `geo-aeo-tracker` CLI through `npx -y geo-aeo-tracker`. It never prompts, and every command takes `--json`.

## First

Run `npx -y geo-aeo-tracker help --json` once. It lists every command, flag, cost, duration and output field.

## Workflow

1. **Engines (free):** `npx -y geo-aeo-tracker engines --country US --json`. Use the requested country. Read `skipped` for outage and region details.
2. **Audit the site (free, no key):** `npx -y geo-aeo-tracker audit <site> --json`. Report the score and the failed checks, using each check's `detail` as the fix.
3. **Check visibility (paid):** needs `BRIGHT_DATA_KEY` in the environment or in `.env`. If it is missing, say so and stop; never ask for the key in chat. Run one prompt first:
   `npx -y geo-aeo-tracker check "<question a buyer would ask>" --brand <brand> --competitor <a,b> --website <domain> --json`
   Ask the user before running more than 3 prompts, because each engine call is billed.
4. **Google rank (paid, optional):** `npx -y geo-aeo-tracker serp "<keyword>" --target <domain> --json`.

## Spicrawl commands

With `SPICRAWL_API_KEY` set, `site-check`, `cited-pages`, `brand-profile` and `alerts` are available. They are billed, so ask before repeating them.

## Reading results

- `summary.averageVisibility` (0-100) is the headline. Per engine: `visibilityScore`, `sentiment`, `brandMentions`, `competitorMentions`, `websiteCited`, `sources`.
- An engine where `competitorMentions` is set but `brandMentions` is empty is a gap. Its `sources` show the pages it trusts.
- Exit code 2 means bad input or a missing key, and nothing was billed. Exit code 1 means it failed. With `--json` the error is on stdout as `{"error": {...}}`.

## History and late answers

- Read saved results with `report`, `changes`, `answers` or `gaps` and either `--file answers.json` or `--demo`. Each accepts `--engine`, `--country`, `--from YYYY-MM-DD` and `--json`.
- Use `changes --file answers.json --evidence 1` to show both answers. The default hides comparisons across different countries.
- Use `check "<prompt>" --brand <brand> --dry-run --json` to preview the number of requests. No key is needed.
- If a job is pending, keep `results[].resumeToken` private. Use `resume "<prompt>" --brand <brand> --engine <engine> --country <CC> --token <token> --json` with the original values and scoring options. An exit code of 1 can mean every result is pending. Inspect `results` before submitting another paid check.

## Report back

Lead with the average visibility and which engines mention the brand. Then name the competitors that beat it, the sources those engines cite, and the top 3 audit fixes.
