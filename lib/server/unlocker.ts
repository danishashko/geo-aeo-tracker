import { assertPublicHttpUrl } from "./ssrf";
import type { ScrapedPage } from "./sro-types";
import { fetchWithTimeout } from "./http";

const API_URL = "https://api.brightdata.com/request";
// Optional second page reader, used only when BRIGHT_DATA_KEY is not set.
const SPICRAWL_URL = "https://api.spicrawl.com/v1/scrape";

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
    const response = await fetchWithTimeout(spicrawlKey ? SPICRAWL_URL : API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${spicrawlKey || apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        spicrawlKey
          ? // Whole page and no cached copy, to match what Web Unlocker returns.
            {
              url,
              response_format: "markdown",
              main_content_only: false,
              cache: false,
            }
          : { zone, url, format: "raw", data_format: "markdown" },
      ),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.error(
        `[unlocker] ${spicrawlKey ? "Spicrawl" : "Bright Data"} ${response.status}: ${body.slice(0, 500)}`,
      );
      if (spicrawlKey && response.status === 429)
        throw new Error(
          "Spicrawl rate or daily scrape limit reached (HTTP 429). Try again later or check your Spicrawl plan.",
        );
      throw new Error(`Page fetch failed (HTTP ${response.status}).`);
    }

    // Spicrawl answers 200 when the site itself refused; the site's status is here.
    const siteStatus = Number(response.headers.get("x-target-status"));
    if (spicrawlKey && siteStatus >= 400)
      throw new Error(`Page fetch failed (HTTP ${siteStatus}).`);

    const markdown = await response.text();

    return {
      url,
      domain: extractDomain(url),
      title: extractTitleFromMarkdown(markdown),
      headings: extractHeadingsFromMarkdown(markdown),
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
