import { assertPublicHttpUrl } from "./ssrf";
import type { ScrapedPage } from "./sro-types";
import { fetchWithTimeout } from "./http";
import { spicrawl } from "./spicrawl";
import { UNREADABLE, isNearEmpty, pageTitle, stripLinks } from "./markdown";

const API_URL = "https://api.brightdata.com/request";

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function extractTitleFromMarkdown(md: string): string {
  const match = md.match(/^#{1,6}\s+(.+)$/m);
  return match ? match[1].trim() : "";
}

function extractHeadingsFromMarkdown(md: string): string[] {
  const headings: string[] = [];
  const re = /^(#{1,3})\s+(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    const text = m[2].trim();
    if (text) headings.push(text);
  }
  return headings;
}

function countWords(md: string): number {
  const plain = md
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_~`#>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.split(/\s+/).filter(Boolean).length;
}

function getContentSnippet(fullText: string, wordLimit = 500): string {
  const words = fullText.split(/\s+/);
  return words.slice(0, wordLimit).join(" ");
}

function failedPage(url: string, error: string): ScrapedPage {
  return {
    url,
    domain: extractDomain(url),
    title: "",
    headings: [],
    wordCount: 0,
    contentSnippet: "",
    fullText: "",
    metaDescription: "",
    error,
  };
}

export async function scrapePage(url: string): Promise<ScrapedPage> {
  const apiKey = process.env.BRIGHT_DATA_KEY;
  const spicrawlKey = apiKey ? "" : (process.env.SPICRAWL_API_KEY ?? "").trim();
  if (!apiKey && !spicrawlKey)
    return failedPage(url, "BRIGHT_DATA_KEY is not configured");

  // Every caller passes user- or SERP-supplied URLs, so validate here.
  try {
    await assertPublicHttpUrl(url);
  } catch (err) {
    return failedPage(url, err instanceof Error ? err.message : "URL not allowed");
  }

  const zone = process.env.BRIGHT_DATA_UNLOCKER_ZONE || "web_unlocker1";

  try {
    // Spicrawl is the optional second page reader. Its client names the key,
    // credit or limit problem; a slow page can take longer than 30 seconds.
    const response = spicrawlKey
      ? await spicrawl("/v1/scrape", {
          // Whole page and no cached copy, to match what Web Unlocker returns.
          body: { url, response_format: "markdown", main_content_only: false, cache: false },
          timeoutMs: 90_000,
        })
      : await fetchWithTimeout(API_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ zone, url, format: "raw", data_format: "markdown" }),
        });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.error(`[unlocker] Bright Data ${response.status}: ${body.slice(0, 500)}`);
      throw new Error(`Page fetch failed (HTTP ${response.status}).`);
    }

    // Spicrawl answers 200 when the site itself refused; the site's status is here.
    const siteStatus = Number(response.headers.get("x-target-status"));
    if (spicrawlKey && siteStatus >= 400)
      throw new Error(`Page fetch failed (HTTP ${siteStatus}).`);

    const markdown = await response.text();
    if (spicrawlKey && isNearEmpty(markdown)) throw new Error(UNREADABLE);

    return {
      url,
      domain: extractDomain(url),
      title: spicrawlKey ? pageTitle(markdown) : extractTitleFromMarkdown(markdown),
      headings: extractHeadingsFromMarkdown(spicrawlKey ? stripLinks(markdown) : markdown),
      wordCount: countWords(markdown),
      contentSnippet: getContentSnippet(markdown),
      fullText: markdown,
      metaDescription: "",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      url,
      domain: extractDomain(url),
      title: "",
      headings: [],
      wordCount: 0,
      contentSnippet: "",
      fullText: "",
      metaDescription: "",
      // fetch() quotes a malformed header value, which would include the key.
      error: spicrawlKey ? message.replaceAll(spicrawlKey, "[redacted]") : message,
    };
  }
}

export async function scrapePages(urls: string[]): Promise<ScrapedPage[]> {
  return Promise.all(urls.map((url) => scrapePage(url)));
}
