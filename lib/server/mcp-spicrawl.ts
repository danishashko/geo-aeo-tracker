// MCP tools for the Spicrawl features. Registered only when SPICRAWL_API_KEY is set.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AuditReport } from "./audit";
import { checkSite, MAX_PAGES } from "./site-check";
import { MAX_CITED_PAGES, readCitedPages, startCitedPages } from "./cited-pages";
import { readBrandProfile } from "./brand-profile";
import { checkMonitor, createMonitors, deleteMonitor, listMonitors } from "./page-monitors";
import { waitFor } from "./spicrawl-wait";

const Url = z.string().url().max(2000);
const Terms = z.array(z.string().min(1).max(100)).max(20);
const WAIT_MS = 200_000;

async function reply(run: () => Promise<unknown>) {
  try {
    return { content: [{ type: "text" as const, text: JSON.stringify(await run(), null, 2) }] };
  } catch (err) {
    return {
      content: [{ type: "text" as const, text: err instanceof Error ? err.message : String(err) }],
      isError: true,
    };
  }
}

export function registerSpicrawlTools(server: McpServer, audit: (url: string) => Promise<unknown>) {
  server.registerTool(
    "site_check",
    {
      title: "AEO check of a whole site",
      description: `Lists a site's pages with one Spicrawl map request, then runs the page audit on up to max_pages of them (default 10, at most ${MAX_PAGES}). Returns how many need work and the most common fixes.`,
      inputSchema: { url: Url, max_pages: z.number().int().min(1).max(MAX_PAGES).optional() },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    ({ url, max_pages }) =>
      reply(() => checkSite(url, max_pages ?? 10, audit as (url: string) => Promise<AuditReport>)),
  );

  server.registerTool(
    "read_cited_pages",
    {
      title: "Read cited pages",
      description: `Reads up to ${MAX_CITED_PAGES} pages in one Spicrawl batch and reports how often each names the brand or a competitor, with a quote. Uses one scrape per URL. If it returns finished false, call again with batch_id.`,
      inputSchema: {
        urls: z.array(z.string().min(1).max(2000)).min(1).max(MAX_CITED_PAGES).optional(),
        batch_id: z.string().min(1).max(100).optional(),
        brand_terms: Terms.min(1),
        competitor_terms: Terms.optional(),
      },
      annotations: { openWorldHint: true },
    },
    ({ urls, batch_id, brand_terms, competitor_terms }) =>
      reply(async () => {
        if (!batch_id && !urls) throw new Error("Pass urls, or batch_id.");
        const { id, skipped } = batch_id ? { id: batch_id, skipped: [] } : await startCitedPages(urls!);
        if (!id) return { finished: true, pages: skipped };
        const result = await waitFor(
          () => readCitedPages(id, brand_terms, competitor_terms ?? []),
          (r) => r.finished,
          WAIT_MS,
        );
        return { batchId: id, ...result, pages: [...skipped, ...result.pages] };
      }),
  );

  server.registerTool(
    "read_brand_profile",
    {
      title: "Read a brand profile",
      description: "Brand name, description and website from a homepage. One Spicrawl brand request (8 credits).",
      inputSchema: { url: Url },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    ({ url }) => reply(() => readBrandProfile(url)),
  );

  server.registerTool(
    "page_alerts",
    {
      title: "Page change alerts",
      description:
        "Daily change alerts on pages, with Spicrawl monitors. list shows alerts and last changes; add creates one monitor per URL (counts against the account's monitor limit); check runs one now; remove deletes one.",
      inputSchema: {
        action: z.enum(["list", "add", "check", "remove"]),
        urls: z.array(Url).min(1).max(5).optional(),
        id: z.string().min(1).max(100).optional(),
      },
      annotations: { destructiveHint: true, openWorldHint: true },
    },
    ({ action, urls, id }) =>
      reply(async () => {
        if (action === "list") return listMonitors();
        if (action === "add") {
          if (!urls) throw new Error("add needs urls.");
          return createMonitors(urls);
        }
        if (!id) throw new Error(`${action} needs an id.`);
        return action === "check" ? checkMonitor(id) : deleteMonitor(id);
      }),
  );
}
