// Whole-site AEO check: one Spicrawl map request lists the pages, then the
// tracker's own audit runs on each. The audit fetches pages itself.
import { runAudit, tryFetch, type AuditReport } from "./audit";
import { spicrawl } from "./spicrawl";
import { assertPublicHttpUrl } from "./ssrf";
import { runPool } from "../pool";

export const MAX_PAGES = 25;
/** Same threshold as the green score ring in the AEO Audit tab. */
const PASSING_SCORE = 80;
const ASSET = /\.(pdf|jpe?g|png|gif|webp|svg|ico|css|js|json|xml|txt|md|zip|gz|mp4|webm)$/i;

/** One page, however it is written: www or not, trailing slash, fragment. */
const pageKey = (u: URL) =>
  u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search;

/**
 * The given page first, then one page at a time from each section of the site
 * (the first path part), larger sections and shallower pages first.
 */
function sample(listed: URL[], start: URL, max: number): URL[] {
  const pages = new Map(listed.map((u) => [pageKey(u), u]));
  const first = pages.get(pageKey(start)) ?? start;
  pages.delete(pageKey(start));
  const sections = new Map<string, URL[]>();
  for (const url of pages.values()) {
    const section = url.pathname.split("/")[1] ?? "";
    sections.set(section, [...(sections.get(section) ?? []), url]);
  }
  const depth = (u: URL) => u.pathname.split("/").filter(Boolean).length;
  const queues = [...sections.entries()]
    .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))
    .map(([, urls]) => urls.sort((a, b) => depth(a) - depth(b) || a.href.localeCompare(b.href)));
  const picked = [first];
  for (let round = 0; picked.length < max && queues.some((q) => round < q.length); round++)
    for (const queue of queues)
      if (round < queue.length && picked.length < max) picked.push(queue[round]);
  return picked;
}

export async function checkSite(
  url: string,
  maxPages: number,
  audit: (url: string) => Promise<AuditReport> = runAudit,
  timeLimitMs = 240_000,
) {
  const given = await assertPublicHttpUrl(url);
  // python.org answers as www.python.org, and the map lists nothing for an
  // address that redirects. Following it here costs no Spicrawl request.
  const site = (u: URL) => u.hostname.replace(/^www\./, "");
  const landed = URL.parse((await tryFetch(given.href)).url ?? "");
  const root = landed && site(landed) === site(given) ? landed : given;
  const res = await spicrawl("/v1/map", {
    // Spicrawl cuts this to the plan's maximum; the price does not depend on it.
    body: { url: root.href, limit: 5000 },
    timeoutMs: 45_000,
  });
  const map = (await res.json()) as { links: { url: string }[]; truncated?: boolean };
  // www or not is the same site.
  const listed = map.links.flatMap((l) => {
    const parsed = URL.parse(l.url);
    if (!parsed || ASSET.test(parsed.pathname) || site(parsed) !== site(root)) return [];
    parsed.hash = "";
    return [parsed];
  });
  const urls = sample(listed, root, maxPages).map((u) => u.href);

  const deadline = Date.now() + timeLimitMs;
  // ponytail: runAudit re-reads robots.txt, llms.txt and the sitemap per page; cache them if 25 pages gets slow.
  const settled = await runPool(urls, 3, async (page) => {
    if (Date.now() > deadline) throw new Error("Not checked: time limit reached.");
    return audit(page);
  });

  const fixes = new Map<string, { id: string; label: string; detail: string; pages: number }>();
  const pages = settled.map((result, i) => {
    if (result.status === "rejected")
      return {
        url: urls[i],
        score: null,
        failed: [] as string[],
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      };
    const failed = result.value.checks.filter((c) => !c.pass);
    for (const c of failed) {
      const fix = fixes.get(c.id) ?? { id: c.id, label: c.label, detail: c.detail, pages: 0 };
      fix.pages += 1;
      fixes.set(c.id, fix);
    }
    return { url: urls[i], score: result.value.score, failed: failed.map((c) => c.label), error: null };
  });
  const checked = pages.filter((p) => p.score !== null);

  return {
    // A cut list has no meaningful count: it is the request's limit, not the site's.
    found: map.truncated ? null : new Set(listed.map(pageKey)).size,
    checked: checked.length,
    needWork: checked.filter((p) => p.score! < PASSING_SCORE).length,
    topFixes: [...fixes.values()].sort((a, b) => b.pages - a.pages).slice(0, 5),
    pages: pages.sort((a, b) => (a.score ?? 101) - (b.score ?? 101)),
  };
}

export type SiteCheck = Awaited<ReturnType<typeof checkSite>>;
