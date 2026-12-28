![GEO/AEO Tracker. Forkful’s average visibility score rose from 23 to 74 in the demo.](public/banner.png)

# Free prompt tracker for ChatGPT, Gemini and Google AI Mode

GEO/AEO Tracker shows how often AI answers mention your brand, which competitors come up instead and where the answers link. Save the questions your buyers ask, run them again and compare the results by engine and country.

**[Try the live demo](https://geo-aeo-tracker-wine.vercel.app)** · [Quick start](#quick-start) · [CLI](#cli) · [MCP server](#mcp-server) · [Deploy to Vercel](#deploy-to-vercel)

## What can I track for free?

Explore 107 sample answers in the demo or [audit a page](#ai-visibility-checker-geoaeo-audit) without an API key. The software is free to self-host under the MIT license. Live prompt tracking uses your own [Bright Data](https://brightdata.com/?utm_source=geo-tracker-os) account and can incur charges. Optional analysis uses OpenRouter and Gemini.

## Which prompts mention your brand?

In the demo, Forkful appears in **72 of 107 answers**. Look at one question in particular.

> What should I look for when choosing a healthy meal kit subscription?

| ChatGPT in the US | Feb 11 | Feb 14 |
| --- | --- | --- |
| Mentions Forkful | Yes | No |
| Links to forkful.com | Yes | No |
| Visibility score | 89/100 | 19/100 |

Both answers cite Good Housekeeping. The later answer also links to GreenPlate, a competitor. In **Overview**, open the prompt under **Prompt changes** to compare both answers and the pages they cite.

Results stay in your browser by default. You can sync them to your own Supabase project.

## AEO and GEO tools compared

| Tool | Plan and price | Engines on that plan | Prompt allowance | Open source / self-hosted | Where data lives |
|------|-------------|-----------------------|------------------|---------------------------|------------------|
| **GEO/AEO Tracker** | Free (MIT), you pay API providers per call | ChatGPT, Gemini, Google AI Mode | No plan cap, limited by your API spend | Yes, MIT | Your browser (optional own Supabase) |
| [Semrush SEO + AI Search Starter](https://www.semrush.com/pricing/seo-ai-search/) (includes AI Visibility) | $199/month monthly, $165.17/month billed annually | Google Search, ChatGPT, Perplexity, Gemini and more | 50 prompts tracked daily | No | Vendor cloud |
| [AthenaHQ Starter](https://www.athenahq.ai/pricing) | $295/month | 11 models including ChatGPT, Perplexity, AI Overviews, AI Mode, Gemini, Claude, Copilot, Grok, DeepSeek, Meta AI, Mistral | 3,600 credits a month (1 credit = 1 AI response) | No | Vendor cloud |

Prices as of October 2026.

A paid tool is the better pick when you want:
- Managed scheduling and reports without running anything yourself
- More engines on the plan, such as Claude, DeepSeek or Meta AI
- No API keys to manage

GEO/AEO Tracker is the better pick when you want:
- To own your data, with results stored in your browser or your own Supabase project
- No per-seat plan, so cost follows the prompts you run
- To change the code

## Features

### Dashboard tabs

| Tab | What it does |
|-----|-------------|
| **Project settings** | Brand name, aliases, website, industry, keywords, description |
| **Prompt hub** | Manage tracking prompts with `{brand}` injection. Run single or batch across models in parallel |
| **Persona Fan-Out** | Generate persona-specific prompt variants (CMO, SEO Lead, Founder, etc.) |
| **Niche Explorer** | AI-generated high-intent queries for your niche |
| **Answers** | Browse AI responses with brand/competitor highlighting, filters, and search |
| **Overview** | Compare prompts, engines, mentions, sources and visibility scores over time. Export filtered answers as CSV or JSON. |
| **Engine coverage** | Check country support and see which engines a new run will skip. |
| **Citations** | Domain-grouped citation frequency analysis |
| **Citation gaps** | URLs where competitors get cited but you don't, with outreach briefs |
| **Competitor Battlecards** | AI-generated side-by-side competitor analysis with strengths/weaknesses |
| **AEO Audit** | Site readiness check: llms.txt, AI crawler access (robots.txt), Schema.org, BLUF density, heading structure |
| **SRO Analysis** | Deep pipeline: Cross-Platform Citations → SERP → Page Scraping → Site Context → LLM Analysis (Gemini Grounding runs in the `bulk-sro` API). Produces SRO Score (0–100), prioritized recommendations, content gaps & competitor insights |
| ⏱️ **Automation** | Cron / GitHub Actions templates for scheduled runs |
| **Documentation** | Searchable 19-section guide covering every feature |

### Core Capabilities

- **Prompt tracking** across ChatGPT, Gemini and Google AI Mode. [Check engine availability](#which-ai-engines-does-it-track).
- **Geo-scoped tracking**: run visibility checks by country and compare markets, with a "visibility by country" breakdown
- � **SRO Analysis**: multi-stage pipeline scoring how well your page is optimized for AI search results
- **Rank Signal**: paired A/B tests inside the SRO tab that measure whether one text feature (a number, a named source, a freshness clause, …) changes which passage a model picks
- **Visibility scoring** (0–100): brand mentions, position, frequency, citations, sentiment
- **MCP server**: ask your AI agent to check brand visibility, pull Google results or audit a page, through `/api/mcp` on your own deploy
- **CLI**: [`npx geo-aeo-tracker`](https://www.npmjs.com/package/geo-aeo-tracker) checks your brand's AI rank and runs the AEO audit from a terminal or a CI job
- **Drift alerts**: automatic notifications when your score changes significantly
- ⏰ **Scheduled auto-runs**: configurable interval-based batch scraping
- **Batch runs**: every prompt × engine combo, 4 at a time to stay inside the rate limit
- **Historical comparison**: delta tracking across time periods
- **Multi-workspace**: manage multiple brands/projects independently
- **Light and dark themes** follow your system preference until you choose one.
- **Mobile layout** lets you compare answers, filter reports and export results from your phone.

### Rank Signal

The SRO score says how often your page is used; Rank Signal tests *which text features* get a passage picked. After an SRO run, it takes passages from your page and the top competitors (topped up from the rest of the SERP top 10 when there are fewer than 40), builds two versions of each that differ in exactly one feature, and asks a judge model which one it would rather cite. Wins are scored with a Jeffreys posterior and read only at 20, 30 and 40 trials, so a verdict (positive, negative, no clear effect, or inconclusive) comes with its 95% interval. An S00 placebo, which rewords one sentence without changing its meaning or length, shows how much the judge reacts to being edited at all. It is a pairwise preference proxy, not live grounding selection. Method after DEJAN AI's Rank Signal (dejan.ai/optimizer-sample).

## AI visibility checker (GEO/AEO audit)

The AEO audit checks whether AI search engines can find, read and quote a page. It needs no API key and costs nothing to run: open the **AEO Audit** tab, call `audit_page` from the [MCP server](#mcp-server), or run it from the [CLI](#cli):

```bash
npx geo-aeo-tracker audit https://acme.com
```

It runs 20 checks and scores the page from 0 to 100 on the share that pass:

- **Discovery:** llms.txt, llms-full.txt, AI crawler access in robots.txt for the page's path, and an XML sitemap (including a sitemap index or one listed in robots.txt)
- **Structure:** JSON-LD structured data, FAQ schema, Open Graph tags, meta description, canonical tag
- **Content:** a direct answer in the opening text (BLUF), heading hierarchy, content depth, internal links
- **Technical and rendering:** HTTPS, page size, `lang` attribute, client-side rendering, how much text the server-rendered HTML holds, a `<noscript>` fallback, JavaScript weight

Each failed check says what to fix.

## Architecture

```
Next.js 16 + Turbopack
├── app/
│   ├── page.tsx                    # Main dashboard (or demo via env var)
│   ├── demo/page.tsx               # Standalone demo route
│   └── api/
│       ├── scrape/route.ts         # Bright Data AI Scrapers (Node runtime)
│       ├── analyze/route.ts        # OpenRouter LLM analysis (Node.js runtime)
│       ├── audit/route.ts          # AEO site audit crawler
│       ├── sro-analyze/route.ts    # SRO final LLM analysis
│       ├── serp/route.ts           # Bright Data SERP results
│       ├── site-context/route.ts   # Homepage context extraction
│       ├── unlocker/route.ts       # Bright Data Web Unlocker (single/batch)
│       ├── brightdata-platforms/   # 5-platform AI citation polling
│       ├── bulk-sro/route.ts       # SSE bulk SRO analysis
│       └── state/route.ts          # Cloud KV store (GET/PUT/DELETE — Node runtime)
├── components/
│   ├── sovereign-dashboard.tsx     # Main shell — state, tabs, KPIs
│   └── dashboard/
│       ├── types.ts                # AppState, ScrapeRun, Provider, etc.
│       └── tabs/                   # Dashboard tab components
├── lib/
│   ├── client/
│   │   ├── sovereign-store.ts      # Storage API — IDB default, cloud when configured
│   │   └── cloud-mode.ts           # isCloudActive / isCloudAvailable helpers
│   ├── server/
│   │   ├── supabase.ts             # Server-side Supabase singleton (service_role)
│   │   ├── kv-store.ts             # kvGet / kvSet / kvDelete helpers
│   │   ├── brightdata-scraper.ts   # Bright Data AI Scraper integration
│   │   ├── brightdata-platforms.ts # 5-platform citation scraper
│   │   ├── gemini-grounding.ts     # Gemini Grounding via Google Search
│   │   ├── openrouter-sro.ts       # SRO analysis via OpenRouter
│   │   ├── serp.ts                 # SERP data via Bright Data
│   │   ├── sro-types.ts            # SRO type definitions
│   │   └── unlocker.ts             # Web Unlocker scraping
│   └── demo-data.ts                # Deterministic seed data for demo mode
├── supabase/
│   └── migrations/
│       └── 001_kv_store.sql        # kv_store table + updated_at trigger
└── scripts/
    ├── test-scraper.js             # API validation script
    └── test-pillar.js              # Feature pillar tests
```

**Key decisions:**
- **IndexedDB** primary store (no size limit) with localStorage as best-effort cache; same public API whether cloud is active or not
- **Cloud storage routes through `/api/state`** — the client never calls Supabase directly, so `service_role` stays server-side and RLS isn't a concern
- **Auto-opt-in cloud**: when `NEXT_PUBLIC_CLOUD_STORAGE_ENABLED=true` the IDB write path becomes a cache; IDB is the authoritative fallback if the cloud route fails
- **Node.js runtime** for `/api/analyze` (Gemini Flash via OpenRouter), 120 second max duration
- **Bright Data Web Scraper API** for AI model scraping — reliable, structured data
- **Bright Data SERP + Web Unlocker** for SRO pipeline data gathering
- **Google Gemini API** for grounding analysis in SRO pipeline
- **Zod** schema validation on all API routes
- **SVG** for analytics charts
- **Tailwind CSS v4** with CSS custom properties for theming

## Quick Start

### Prerequisites

- Node.js 20.9+
- [Bright Data](https://brightdata.com/) API key + AI Scraper dataset IDs
- [OpenRouter](https://openrouter.ai/) API key

### Install & Run

```bash
git clone https://github.com/danishashko/geo-aeo-tracker.git
cd geo-aeo-tracker
npm install
```

Copy the template and fill in your keys. Every variable is documented inline in `.env.example`:

```bash
cp .env.example .env
```

**Every variable is optional.** The app builds, boots, and deploys with an empty `.env` — you just get the sample dataset instead of live data. Add one key at a time to switch features on; nothing else breaks when one is missing.

#### What each variable does

- **`BRIGHT_DATA_KEY`** — unlocks live AI-engine tracking. This is the one that matters: with no key the dashboard loads the sample dataset and tells you so in a banner. Add it and the same dashboard goes live.
- **`SPICRAWL_API_KEY`**: optional. With `BRIGHT_DATA_KEY` empty, web pages are read through the Spicrawl scrape API for `/api/unlocker`, `/api/site-context` and the page reads in `/api/bulk-sro`. It also adds the **Spicrawl Tools** tab. It does not replace Bright Data's AI answer scrapers or SERP, and the dashboard stays on the sample dataset. See [Spicrawl](#spicrawl-optional).
- **`OPENROUTER_KEY`** — powers LLM analysis (`/api/analyze`, `/api/sro-analyze`, `/api/site-context`). Without it, scraping still works and the analysis panels report that they are not configured. Model override via `OPENROUTER_MODEL` (default `google/gemini-3.5-flash`).
- **`GEMINI_API_KEY`** — **separate from OpenRouter.** It powers only the Gemini *grounding* stage of the `bulk-sro` API, which uses Google Search grounding to see which pages Gemini actually cites in real time. OpenRouter can't do that, which is why it is its own key. Missing key skips that one stage; the rest of the SRO pipeline runs.
- **`BRIGHT_DATA_DATASET_*`** — **you don't need these.** The app includes the default dataset IDs. Check [engine availability](#which-ai-engines-does-it-track) before a live run. Set one only to point an engine at a custom or private dataset from the [Scrapers Library](https://brightdata.com/cp/scrapers).
- **`BRIGHT_DATA_SERP_ZONE`** / **`BRIGHT_DATA_UNLOCKER_ZONE`** — zone **names** for the SRO pipeline. They default to `serp_api1` and `web_unlocker1`, the names Bright Data's own docs use, so most accounts work untouched. Set them if you named your zones differently.
- **`MCP_TOKEN`** turns on the [MCP server](#mcp-server) at `/api/mcp`. Clients send it as `Authorization: Bearer <token>`. Unset, the endpoint answers 503. **`MCP_ENGINE_TIMEOUT_MS`** (default `240000`) is the per-engine deadline for `check_visibility`.
- **`RANK_SIGNAL_JUDGE_MODEL`** / **`RANK_SIGNAL_REWRITE_MODEL`** — Rank Signal's judge (default `google/gemini-3.6-flash`) and pair builder (default `OPENROUTER_MODEL`, then `google/gemini-3.5-flash`). Both must be in **`RANK_SIGNAL_ALLOWED_MODELS`** (comma list, defaults to those two) and in the route's price table. **`RANK_SIGNAL_MAX_USD_PER_HOUR`** (default `10`) caps server-side spend per instance; it is in-memory, so a stranger can use it up and lock you out until the hour resets, and the per-IP limit reads `x-vercel-forwarded-for`, then `x-real-ip`, then the last `x-forwarded-for` hop, so it is best-effort off Vercel. Put auth and a shared store (Upstash / Vercel KV) in front for hard limits.

Supabase cloud-sync and demo-mode variables are documented in `.env.example`.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Validate Setup

```bash
npm test                # Unit tests (robots.txt parser)
npm run test:scraper    # Test Bright Data API connection
npm run build           # Full production build check
npm run lint            # ESLint
```

## Deploy to Vercel

> **Deploys with zero configuration.** No keys are requested during setup. The deployment lands on a working dashboard running the sample dataset, and you add keys afterwards to switch it to live data.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdanishashko%2Fgeo-aeo-tracker)

1. Click the button above (or run `vercel --prod` from your clone)
2. Wait for the build. You now have a live URL showing the sample dashboard
3. To track real engines, go to **Project Settings → Environment Variables**, add `BRIGHT_DATA_KEY` (and `OPENROUTER_KEY` for the analysis layer), then redeploy

Step 3 is genuinely optional. If you only wanted to look around, stop after step 2.

### Demo-Only Mode (optional)

Want to deploy a read-only preview with sample data and no API keys?

1. Add env var `NEXT_PUBLIC_DEMO_ONLY` = `true` in Vercel → Project Settings → Environment Variables
2. Redeploy. The dashboard will load with pre-generated demo data instead of making live API calls

### Optional: Cloud persistence with Supabase

By default, **all your data stays in your browser** (IndexedDB). That's great for a single device, but if you want your runs, prompts, and settings to persist across devices — or survive clearing browser data — you can plug in a free Supabase project.

**Why it's optional**
- Local-first still works 100% without Supabase.
- When enabled, the client never talks to Supabase directly. Every read/write goes through a server-side Next.js route using your service-role key, so your key stays private and RLS is a non-issue.
- You can toggle cloud sync on/off per-browser from **Project Settings → Cloud Sync**.

**Setup (5 minutes)**

1. Create a free project at [supabase.com](https://supabase.com/).
2. In the Supabase SQL editor, paste and run `supabase/migrations/001_kv_store.sql` from this repo. This creates a single `kv_store` table with RLS enabled.
3. In Supabase → **Project Settings → API**, grab:
   - `Project URL` → `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL` — either is accepted)
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY`
4. In Vercel → **Project Settings → Environment Variables**, add:

   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   NEXT_PUBLIC_CLOUD_STORAGE_ENABLED=true

   # Shared secret that authenticates the cloud sync API. Generate a long
   # random string (e.g. `openssl rand -hex 24`). REQUIRED when cloud sync is
   # enabled — without it the /api/state route rejects every request.
   STATE_SYNC_SECRET=your_long_random_secret
   ```

5. Redeploy. Open **Project Settings → Cloud Sync**, enable it, and paste the
   same `STATE_SYNC_SECRET` value into the **Sync passphrase** field. This is
   what keeps your KV store private: the API denies any request without it, so
   the secret never ships in the client bundle.

**Free tier caveats** (always check [supabase.com/pricing](https://supabase.com/pricing) for current limits)
- Free tier includes a generous Postgres database, but projects pause after a week of inactivity on the free plan — first request after a pause may be slow.
- The `service_role` key has full DB access — keep it server-side only (Vercel env vars are fine; never commit it).
- Single-tenant by design: one deployment = one Supabase project = your data. If you want multi-user auth, you'll need to extend the schema with a user_id column + RLS policies.

**What gets synced**
- All app state keyed by workspace (`sovereign-aeo-tracker-*`) — runs, prompts, settings, SRO results.
- NOT synced (kept local on purpose): theme preference, workspace list, active workspace — these are per-device UI choices.

## Spicrawl (optional)

Set `SPICRAWL_API_KEY` for extra site tools. With `BRIGHT_DATA_KEY` also set, tracking works as before and only the extra tab is added.

The dashboard decides at build time which tabs to show: set the keys before `npm run build`.

| Tool | What it does | Uses |
|------|--------------|------|
| Site check | "Which pages need work?" Runs the AEO audit on up to 25 pages and lists the fixes that repeat | 1 map request (3 credits in each of our test runs) |
| Cited pages | "Do the cited pages name us?" Counts each name, with a quote | 1 scrape per page, up to 10 |
| Page alerts | Daily change alerts on cited and competitor pages | 1 monitor per page |
| Brand profile | Fills brand name, description and website from a homepage | 1 brand request (8 credits) |

The same tools are CLI commands (`site-check`, `cited-pages`, `alerts`, `brand-profile`) and MCP tools.

- **Page alerts notify nobody** unless `SPICRAWL_WEBHOOK_ID` names a Spicrawl webhook. Without it, changes are listed in the tab and by `alerts list`. A new monitor is checked once when created, then daily, 1 credit a check.
- **JavaScript:** the site check reads the HTML the server sends and runs no JavaScript. The other page reads go through Spicrawl, which can still return a JavaScript page without its content. A page with almost no text is reported as unreadable, but one that returns only its menus counts as read.
- **Who can spend your key:** like the other API routes, these have no login, only a per-IP rate limit. Do not expose a deploy with keys to strangers without your own authentication. Page alerts keep spending after the request ends, so their route also needs `SPICRAWL_MONITOR_TOKEN`, entered in the tab. None of this is available on demo-only deploys.

## MCP server

Your deploy doubles as a remote MCP server at `/api/mcp` (Streamable HTTP, stateless). Agents get four tools that run on your own keys:

| Tool | What it returns | Bills |
|------|-----------------|-------|
| `list_engines` | The engines eligible for a country, dataset IDs and skip reasons | Nothing |
| `check_visibility` | One prompt sent to the selected engines in parallel. Per engine: visibility score (0 to 100, same scoring as the dashboard), sentiment, brand and competitor mentions, cited sources and whether your site is cited | Bright Data, once per engine |
| `google_serp` | Google organic results for a keyword and your domain's rank | Bright Data, once |
| `audit_page` | The AEO audit from the dashboard: llms.txt, AI crawler access, Schema.org, BLUF, headings and more, scored 0 to 100 | Nothing |

With `SPICRAWL_API_KEY` set there are also `site_check`, `read_cited_pages`, `read_brand_profile` and `page_alerts`.

**1. Turn it on.** Set a long random `MCP_TOKEN` in `.env` (or in Vercel environment variables) and restart. Without it `/api/mcp` answers 503, because the tools spend your Bright Data balance.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**2. Connect your client.** Claude Code:

```bash
claude mcp add --transport http geo-aeo-tracker http://localhost:3000/api/mcp --header "Authorization: Bearer YOUR_MCP_TOKEN"
```

Any client that supports Streamable HTTP with custom headers works the same way: use the URL `https://your-deploy/api/mcp` and send `Authorization: Bearer YOUR_MCP_TOKEN`.

**3. Ask.** For example: "Check how visible Forkful is for 'best meal kit for busy families' in the UK, competitors Greenplate and Hearthbox, site forkful.com."

Good to know:

- The default MCP deadline is 240 seconds per engine. A pending result includes a `resumeToken` when the provider has assigned a job. To check it again, pass that value as `resume_token` with the same prompt, country and brand. Set `engines` to just the pending engine. An incomplete answer stays out of the average.
- Clients that send a progress token get a progress update as each engine finishes.
- Results stay out of the dashboard. The dashboard keeps its data in your browser, which the server cannot read.
- On a demo deploy (`NEXT_PUBLIC_DEMO_ONLY=true`) `/api/mcp` answers 403 like every other API route.

## CLI

### Review saved answers without paying for a new run

Choose **Overview → Export → JSON for CLI**. Replace `answers.json` below with the downloaded file. To try the same commands with the sample data, use `--demo` in place of `--file answers.json`.

```bash
npx geo-aeo-tracker report --demo
npx geo-aeo-tracker changes --file answers.json --evidence 1
npx geo-aeo-tracker answers --file answers.json --country US --engine chatgpt --json
npx geo-aeo-tracker gaps --file answers.json
```

`changes` compares the last two answers for each prompt and engine in the selected period. By default it hides pairs from different countries. Use `--mixed` to include them or `--country US` to compare only US answers.

### Check engine coverage

```bash
npx geo-aeo-tracker engines --country US
npx geo-aeo-tracker check "Best meal kits?" --brand Forkful --country US --dry-run
```

A dry run shows planned requests and skipped engines without sending the prompt. If a live check returns a pending token, use [resume](cli/README.md) with the original prompt and engine before starting a new paid request.

### Run a live check

The same checks run from your terminal with `npx`, no deploy and no dashboard. The package is [`geo-aeo-tracker` on npm](https://www.npmjs.com/package/geo-aeo-tracker). Bring your own Bright Data key; the audit needs none.

```bash
export BRIGHT_DATA_KEY=your_key
```

**Check your brand in AI answers**

```bash
npx geo-aeo-tracker check "What is the best CRM for a small business?" --brand HubSpot --competitor Salesforce,Pipedrive,Zoho --website hubspot.com --engine chatgpt,gemini,google_ai
```

```
ChatGPT         100  mentioned, positive, site cited, 5 sources, competitors: Pipedrive, Zoho
Gemini          60   mentioned, positive, 14 sources, competitors: Pipedrive, Zoho
Google AI Mode  93   mentioned, positive, site cited, 7 sources, competitors: Pipedrive, Zoho

Average visibility: 84  (3 of 3 engines answered)
```

**Run a GEO/AEO audit on any page** (llms.txt, AI crawler access, Schema.org, answer-first content, headings; free):

```bash
npx geo-aeo-tracker audit https://acme.com
```

**Get Google results and your rank:**

```bash
npx geo-aeo-tracker serp "best crm for startups" --target acme.com
```

`npx geo-aeo-tracker engines` lists the engines and known outages. Every command takes `--json`. `check` and `audit` take `--min-score <n>` and exit with code 3 below it, so a daily GitHub Actions job can fail when your AI visibility drops. `check` bills Bright Data once per engine and takes 1 to 5 minutes, because it waits for the slowest engine; `--engine gemini --engine google_ai` limits it. The CLI reads `.env.local` and `.env` from the current folder, so it picks up the tracker's own keys when you run it in the repo. Run `npx geo-aeo-tracker --help` for every option.

**Hand it to your AI agent.** Paste this into Claude Code, Codex or Cursor, with your brand filled in:

```text
Use the geo-aeo-tracker CLI to check how AI search sees my brand. First run
`npx -y geo-aeo-tracker skill --install`, then `npx -y geo-aeo-tracker help --json`
to learn the commands. Audit my site for free, then run one `check` with --json.
Brand: <name>. Site: <domain>. Competitors: <a, b>. A buyer question: "<question>".
BRIGHT_DATA_KEY is already in my environment. Report the average visibility, the
engines that miss us, the competitors they name instead, and the top 3 fixes.
```

`help --json` gives agents every command, flag, cost and output field; with `--json` even errors come back as JSON on stdout; and `skill --install` adds an Agent Skill to `~/.claude/skills/` so Claude Code uses the CLI on its own. Details in the [CLI README](cli/README.md#for-ai-agents).

## API Routes

| Route | Runtime | Purpose |
|-------|---------|---------|
| `POST /api/scrape` | Node.js | Returns the answer or HTTP 202. To retrieve a pending answer, send the original input with `resumeToken`. |
| `POST /api/analyze` | Node.js | OpenRouter LLM inference: battlecards, niche queries |
| `POST /api/audit` | Node.js | AEO site audit — llms.txt, schema, BLUF, heading checks |
| `POST /api/sro-analyze` | Node.js | SRO final analysis — synthesizes all data into score + recommendations |
| `POST /api/serp` | Node.js | Bright Data SERP — organic search results for a keyword |
| `POST /api/site-context` | Node.js | Homepage scrape + context extraction via OpenRouter |
| `POST /api/unlocker` | Node.js | Bright Data Web Unlocker — single or batch URL scraping |
| `POST /api/brightdata-platforms` | Node.js | 4-platform AI citation polling via Bright Data datasets |
| `POST /api/bulk-sro` | Node.js | SSE streaming — bulk SRO analysis across multiple keywords |
| `POST /api/rank-signal` | Node.js | SSE streaming — Rank Signal paired A/B trials for one signal (GET returns signals + allowed judge models) |
| `POST /api/mcp` | Node.js | Remote MCP server (Streamable HTTP, stateless). Needs `MCP_TOKEN` as a Bearer token; see [MCP server](#mcp-server) |
| `POST /api/spicrawl/*` | Node.js | Spicrawl Tools: `site-check`, `cited-pages`, `monitors`, `brand-profile`. 404 without `SPICRAWL_API_KEY` |
| `GET/PUT/DELETE /api/state` | Node.js | Cloud KV store proxy — reads/writes to Supabase using service-role key (disabled when cloud not configured) |

All routes include input validation and error handling. Most routes use in-memory caching to minimize API costs.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 + Turbopack |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 with `@theme inline` |
| Charts | SVG |
| Validation | Zod |
| Storage | IndexedDB (idb-keyval) + localStorage, optional Supabase cloud sync |
| AI Scraping | Bright Data Web Scraper API |
| LLM Inference | OpenRouter (Gemini Flash) |
| SRO Grounding | Google Gemini API (`@google/genai`) |
| SERP Data | Bright Data SERP API |
| Web Scraping | Bright Data Web Unlocker |
| Deployment | Vercel |

## FAQ

### Is GEO/AEO Tracker free?
The software is free under the MIT license. Bright Data, OpenRouter and Gemini bill per API call, so your cost depends on how many prompts and engines you run.

### Which AI engines does it track?
ChatGPT, Gemini and Google AI Mode support live checks. Run `npx geo-aeo-tracker engines --country US` to check coverage for your market.

Bright Data lists [Perplexity and Grok as unavailable](https://docs.brightdata.com/release-notes). The [scraper catalog](https://docs.brightdata.com/scrapers.json) lists Bing Copilot Search separately from the original Microsoft Copilot scraper, which the tracker removed in v1.7.0. Historical answers remain visible.

### Is there a CLI?
Yes. Run `npx geo-aeo-tracker audit <url>` for a free page audit. To check an AI answer, use `npx geo-aeo-tracker check "<prompt>" --brand <name> --engine chatgpt` with your Bright Data key. See [CLI](#cli).

### Does it have an MCP server?
Yes. Set `MCP_TOKEN` and your deploy serves an MCP endpoint at `/api/mcp` with four tools: `list_engines`, `check_visibility`, `google_serp` and `audit_page`. Setup is in [MCP server](#mcp-server).

### How do I track my brand's rank in ChatGPT?
Add the questions your buyers ask to the Prompt Hub and run them, or run `npx geo-aeo-tracker check "<prompt>" --brand <name> --engine chatgpt`. Each answer gets a visibility score from 0 to 100 from mentions, position, frequency, citations and sentiment, plus the competitors ChatGPT named and the sources it cited. Use `--engine chatgpt,gemini,google_ai` to compare engines.

### Is there a free AI visibility checker?
The [AEO audit](#ai-visibility-checker-geoaeo-audit) is free and needs no key: `npx geo-aeo-tracker audit <url>` checks a page for AI search readiness. Checking your brand inside AI answers calls Bright Data, which bills per call.

### Can I host the tracker myself?
Yes. GEO/AEO Tracker is an MIT-licensed, self-hosted AI visibility tracker. It runs on your own API keys, keeps results in your browser or your own Supabase project, and you can change the code. Prices for paid tools are in [AEO and GEO tools compared](#aeo-and-geo-tools-compared).

### Where is my data stored?
Results are stored in your browser (IndexedDB) by default. You can sync them to your own Supabase project. Prompts are sent to Bright Data and OpenRouter to collect and analyze the AI answers.

### Do I need a Bright Data account?
Yes, for live tracking: set `BRIGHT_DATA_KEY`. Without it the dashboard shows a sample dataset. An OpenRouter key adds the LLM analysis panels.

### Can I run it on a schedule?
Yes. The Automation tab has an in-app scheduler (hourly, every 6 hours, every 12 hours or daily) that runs while the browser tab is open, and explains how to set up Vercel Cron or GitHub Actions for unattended runs.

### Is there an open-source AI visibility tracker?
Yes. GEO/AEO Tracker is MIT licensed. It scores brand visibility from 0 to 100 and shows citations and competitor battlecards.

## For AI agents and LLMs

- [AGENTS.md](AGENTS.md) covers setup, commands, environment variables, architecture and conventions for coding agents such as Claude Code, Codex, Cursor and GitHub Copilot.
- `CLAUDE.md` imports `AGENTS.md`.
- The [live demo](https://geo-aeo-tracker-wine.vercel.app) serves [/llms.txt](https://geo-aeo-tracker-wine.vercel.app/llms.txt), [/llms-full.txt](https://geo-aeo-tracker-wine.vercel.app/llms-full.txt) and markdown pages when a request sends `Accept: text/markdown`.

## License

MIT — use it, fork it, ship it.

---

<p align="center">
  Built by <a href="https://www.linkedin.com/in/daniel-shashko/">Daniel Shashko</a><br/>
  <sub>Powered by <a href="https://brightdata.com/?utm_source=geo-tracker-os">Bright Data</a></sub>
</p>
