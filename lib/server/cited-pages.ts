// Reads up to 10 cited pages in one Spicrawl batch and reports which of them
// name the brand or a competitor.
import { matchSpans } from "../scoring";
import { UNREADABLE, isNearEmpty, plainText } from "./markdown";
import { spicrawl } from "./spicrawl";
import { assertPublicHttpUrl } from "./ssrf";

export const MAX_CITED_PAGES = 10;

export type Mention = { name: string; count: number; quote: string };

/** How often each name appears, with the words around its first appearance. */
function mentions(text: string, terms: string[]): Mention[] {
  return terms.flatMap((name) => {
    const found = matchSpans(text, [name]);
    if (!found.length) return [];
    const { start, end } = found[0];
    const quote = text.slice(Math.max(0, start - 60), end + 60).replace(/\s+/g, " ").trim();
    return [{ name, count: found.length, quote }];
  });
}

const unread = (url: string, error: string) => ({
  url,
  error: error as string | null,
  words: 0,
  partial: false,
  brand: [] as Mention[],
  competitors: [] as Mention[],
});

/** A bad address gets its own row in `skipped`; the rest are read. */
export async function startCitedPages(urls: string[]) {
  const good = new Set<string>();
  const skipped: ReturnType<typeof unread>[] = [];
  for (const url of new Set(urls)) {
    try {
      good.add((await assertPublicHttpUrl(url)).href);
    } catch (err) {
      skipped.push(unread(url, err instanceof Error ? err.message : String(err)));
    }
  }
  if (!good.size) return { id: null, skipped };
  const res = await spicrawl("/v1/batch", {
    body: { items: [...good].map((url) => ({ url })), response_format: "markdown" },
  });
  const { id } = (await res.json()) as { id: string };
  return { id, skipped };
}

type Line = {
  url: string;
  status: string;
  http_status?: number;
  result?: { content?: string };
  truncated?: boolean;
};

const FINISHED = ["completed", "failed", "cancelled"];

export async function readCitedPages(id: string, brandTerms: string[], competitorTerms: string[]) {
  const path = `/v1/batch/${encodeURIComponent(id)}`;
  const job = (await (await spicrawl(path)).json()) as {
    status: string;
    progress?: { completed: number; total: number };
  };
  const done = job.progress?.completed ?? 0;
  const total = job.progress?.total ?? 0;
  if (!FINISHED.includes(job.status))
    return { finished: false as const, status: job.status, done, total, pages: [] };

  const lines: Line[] = [];
  let cursor = "";
  // 4 per page keeps each response under Spicrawl's 2 MB page cap.
  for (let i = 0; i < MAX_CITED_PAGES; i++) {
    const res = await spicrawl(`${path}/results?limit=4${cursor}`);
    for (const line of (await res.text()).split("\n")) if (line.trim()) lines.push(JSON.parse(line));
    const next = res.headers.get("x-next-cursor");
    if (!next) break;
    cursor = `&cursor=${encodeURIComponent(next)}`;
  }

  const pages = lines.map((line) => {
    const content = line.result?.content ?? "";
    if ((line.http_status ?? 200) >= 400) return unread(line.url, `The site answered HTTP ${line.http_status}.`);
    if (line.status !== "succeeded") return unread(line.url, "The page could not be read.");
    if (isNearEmpty(content)) return unread(line.url, UNREADABLE);
    const text = plainText(content);
    return {
      url: line.url,
      error: null as string | null,
      words: text.split(/\s+/).filter(Boolean).length,
      partial: !!line.truncated,
      brand: mentions(text, brandTerms),
      competitors: mentions(text, competitorTerms),
    };
  });
  return { finished: true as const, status: job.status, done, total, pages };
}

export type CitedPages = Awaited<ReturnType<typeof readCitedPages>>;
