import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { PUBLIC_DATASETS, skipReason } from "../engine-coverage";
import { z } from "zod";
import { fetchWithTimeout } from "./http";

const ProviderSchema = z.enum(["chatgpt", "perplexity", "gemini", "google_ai"]);

type Provider = z.infer<typeof ProviderSchema>;

/** Recognized IDs, including paused engines for backward compatibility. */
export const AI_SCRAPER_PROVIDERS = ProviderSchema.options;
export type AiScraperProvider = Provider;

const OUTPUT_CACHE_TTL_MS = 1000 * 60 * 20;

const inMemoryCache = new Map<
  string,
  { expiresAt: number; value: NormalizedScrapeResult }
>();

const providerToDatasetEnv: Record<Provider, string> = {
  chatgpt: "BRIGHT_DATA_DATASET_CHATGPT",
  perplexity: "BRIGHT_DATA_DATASET_PERPLEXITY",
  gemini: "BRIGHT_DATA_DATASET_GEMINI",
  google_ai: "BRIGHT_DATA_DATASET_GOOGLE_AI",
};

// Keep the legacy ID for compatibility. A paused provider is blocked before I/O.
const providerDefaultDataset: Record<Provider, string> = {
  ...PUBLIC_DATASETS,
  perplexity: "gd_m7dhdot1vw9a7gc1n",
};

const providerBaseUrl: Record<Provider, string> = {
  chatgpt: "https://chatgpt.com/",
  perplexity: "https://www.perplexity.ai/",
  gemini: "https://gemini.google.com/",
  google_ai: "https://www.google.com/",
};

type ScrapeRequest = {
  provider: Provider;
  prompt: string;
  requireSources?: boolean;
  country?: string;
  resumeToken?: string;
  timeoutMs?: number;
  /** Return to the browser as soon as the upstream job is queued. */
  deferPending?: boolean;
};

type NormalizedScrapeResult = {
  provider: Provider;
  prompt: string;
  answer: string;
  sources: string[];
  cached: boolean;
  createdAt: string;
};

function getApiKey() {
  return process.env.BRIGHT_DATA_KEY;
}

export function getDatasetId(provider: Provider) {
  return (
    process.env[providerToDatasetEnv[provider]] ||
    providerDefaultDataset[provider]
  );
}

function buildCacheKey(input: ScrapeRequest) {
  return JSON.stringify([input.provider, input.prompt, input.country]);
}

function withAuthHeaders() {
  const key = getApiKey();
  if (!key) {
    throw new Error("Missing BRIGHT_DATA_KEY");
  }

  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
}

function stripAnswerHtml(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => stripAnswerHtml(entry));
  }

  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const cleaned: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(obj)) {
      if (key.toLowerCase() === "answer_html") {
        continue;
      }
      cleaned[key] = stripAnswerHtml(entry);
    }

    return cleaned;
  }

  return value;
}

function extractSourcesFromAnswer(answer: string) {
  const found = new Set<string>();

  const blockedHostFragments = [
    // AI platforms
    "chatgpt.com",
    "openai.com",
    "oaiusercontent.com",
    "perplexity.ai",
    "pplx.ai",
    "copilot.microsoft.com",
    "grok.com",
    "x.ai",
    "gemini.google.com",
    "bard.google.com",
    "google.com/ai",
    // CDN / asset hosts
    "cloudfront.net",
    "cdn.prod.website-files.com",
    "cdn.jsdelivr.net",
    "cdnjs.cloudflare.com",
    "unpkg.com",
    "fastly.net",
    "akamaihd.net",
    "cloudflare.com",
    "amazonaws.com",
    // Tracking / analytics / pixels
    "connect.facebook.net",
    "facebook.net",
    "google-analytics.com",
    "googletagmanager.com",
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "hotjar.com",
    "segment.io",
    "segment.com",
    "mixpanel.com",
    "amplitude.com",
    "sentry.io",
    // Namespace / spec URIs
    "w3.org",
    "schema.org",
    "xmlns.com",
  ];

  const assetPathPattern =
    /\.(js|css|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|eot|mp4|webm|mp3)(\?|$)/i;

  const junkPathFragments = [
    "/signals/",
    "/pixel",
    "/tracking",
    "/beacon",
    "/analytics",
    "/__",
    "/wp-content/uploads/",
    "/wp-includes/",
  ];

  const isThirdPartyCitation = (urlValue: string) => {
    try {
      const parsed = new URL(urlValue);
      const host = parsed.hostname.toLowerCase();
      const full = `${host}${parsed.pathname}`.toLowerCase();

      if (!(parsed.protocol === "http:" || parsed.protocol === "https:")) {
        return false;
      }

      if (
        blockedHostFragments.some(
          (entry) => host === entry || host.endsWith(`.${entry}`),
        )
      ) {
        return false;
      }

      if (assetPathPattern.test(parsed.pathname)) {
        return false;
      }

      if (junkPathFragments.some((frag) => full.includes(frag))) {
        return false;
      }

      if (
        parsed.pathname.includes("/_spa/") ||
        parsed.pathname.includes("/assets/") ||
        full.includes("static")
      ) {
        return false;
      }

      // Reject overly long query strings (tracking params, base64 images, etc.)
      if (parsed.search.length > 200) {
        return false;
      }

      // Reject data URIs or blob-like things that somehow parsed
      if (host === "" || host === "localhost") {
        return false;
      }

      return true;
    } catch {
      return false;
    }
  };

  const normalize = (urlValue: string) => {
    try {
      const parsed = new URL(urlValue);
      parsed.hash = "";
      return parsed.toString();
    } catch {
      return urlValue;
    }
  };

  const plainUrls = answer.match(/https?:\/\/[^\s)\]}"']+/g) ?? [];
  plainUrls
    .map((entry) => entry.replace(/[),.;:!?]+$/, ""))
    .filter(isThirdPartyCitation)
    .map(normalize)
    .forEach((entry) => found.add(entry));

  const markdownLinks = answer.match(/\[[^\]]+\]\((https?:\/\/[^)]+)\)/g) ?? [];
  markdownLinks.forEach((entry) => {
    const urlMatch = entry.match(/\((https?:\/\/[^)]+)\)/);
    if (!urlMatch?.[1]) return;
    const candidate = urlMatch[1].replace(/[),.;:!?]+$/, "");
    if (isThirdPartyCitation(candidate)) {
      found.add(normalize(candidate));
    }
  });

  return [...found];
}

function normalizeAnswer(rawRecord: Record<string, unknown>) {
  // include_errors=true returns failed items as {input:{prompt}, error,
  // error_code}. Never turn those into an answer.
  if (rawRecord.error || rawRecord.error_code) {
    const code = rawRecord.error_code;
    const detail =
      typeof code === "string" &&
      ["timeout", "bad_input", "unsupported_country"].includes(code)
        ? ` (${code})`
        : "";
    throw new Error(`Bright Data returned an error record${detail}`);
  }

  const answerCandidates = [
    rawRecord.answer_text, // Bright Data primary field
    rawRecord.answer_text_markdown, // Markdown variant (Perplexity, Copilot)
    rawRecord.answer, // Legacy / fallback
    rawRecord.response_raw, // raw response fallback
    rawRecord.response,
    rawRecord.output,
    rawRecord.result,
    rawRecord.text,
    rawRecord.content,
  ];

  for (const item of answerCandidates) {
    if (typeof item === "string" && item.trim()) {
      return item.trim();
    }
  }

  // Deep extraction: look inside nested objects/arrays for text content
  function extractDeepText(obj: unknown, depth: number): string | null {
    if (depth > 3) return null;
    if (Array.isArray(obj)) {
      for (const entry of obj) {
        const found = extractDeepText(entry, depth + 1);
        if (found) return found;
      }
    }
    if (obj && typeof obj === "object") {
      const record = obj as Record<string, unknown>;
      // Check common text field names
      for (const key of [
        "answer_text",
        "answer_text_markdown",
        "answer",
        "response_raw",
        "response",
        "output",
        "result",
        "text",
        "content",
        "message",
        "body",
        "summary",
        "description",
      ]) {
        if (
          typeof record[key] === "string" &&
          (record[key] as string).trim().length > 20
        ) {
          return (record[key] as string).trim();
        }
      }
      // Recurse into any value except the echoed request input
      for (const [key, val] of Object.entries(record)) {
        if (key === "input") continue;
        const found = extractDeepText(val, depth + 1);
        if (found) return found;
      }
    }
    return null;
  }

  const deepText = extractDeepText(rawRecord, 0);
  if (deepText) return deepText;

  throw new Error("Bright Data record has no answer field");
}

export class PendingSnapshot extends Error {
  constructor(readonly resumeToken: string) {
    super(
      "The answer is still pending. Resume this job before starting another check.",
    );
  }
}

// A token lets the caller read only the original job. Authenticate the prompt,
// provider and country as associated data and keep the upstream ID private.
function resumeKey() {
  const key = getApiKey();
  if (!key) throw new Error("Missing BRIGHT_DATA_KEY");
  return createHash("sha256").update("geo-aeo-resume-v1:").update(key).digest();
}

function sealReference(id: string, request: ScrapeRequest): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id))
    throw new Error("Invalid snapshot ID.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", resumeKey(), iv);
  cipher.setAAD(Buffer.from(buildCacheKey(request)));
  const ciphertext = Buffer.concat([cipher.update(id, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
    "base64url",
  );
}

function verifyReference(token: string, request: ScrapeRequest) {
  const key = resumeKey();
  try {
    const data = Buffer.from(token, "base64url");
    if (data.length <= 28 || data.toString("base64url") !== token)
      throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
    decipher.setAAD(Buffer.from(buildCacheKey(request)));
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([
      decipher.update(data.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error(
      "Use the original resume token, prompt, engine and country.",
    );
  }
}

async function waitForSnapshot(
  id: string,
  request: ScrapeRequest,
  deadline: number,
) {
  const pending = new PendingSnapshot(
    request.resumeToken ?? sealReference(id, request),
  );
  // A browser can persist the reference immediately. Subsequent checks poll once.
  if (request.deferPending && !request.resumeToken) throw pending;
  const remaining = (limit: number) => {
    const ms = Math.min(limit, deadline - Date.now());
    if (ms <= 0) throw pending;
    return ms;
  };
  const get = async (path: string, limit: number) => {
    const timeout = remaining(limit);
    try {
      const response = await fetchWithTimeout(
        `https://api.brightdata.com/datasets/v3/${path}`,
        { headers: withAuthHeaders() },
        timeout,
      );
      if (
        response.status === 202 ||
        response.status === 429 ||
        response.status >= 500
      )
        throw pending;
      if (!response.ok)
        throw new Error(`Snapshot check failed (${response.status}).`);
      return await response.json();
    } catch (error) {
      // A transient GET failure must not cost the user the paid job.
      if (
        error instanceof TypeError ||
        (error instanceof Error &&
          ["TimeoutError", "AbortError", "SyntaxError"].includes(error.name))
      )
        throw pending;
      throw error;
    }
  };
  for (let attempt = 0; ; attempt++) {
    const progress = await get(`progress/${id}`, 20_000);
    if (progress.status === "ready") {
      const result = await get(`snapshot/${id}?format=json`, 60_000);
      if (result?.status === "running" || result?.status === "starting")
        throw pending;
      return result;
    }
    if (progress.status === "failed") throw new Error("Snapshot failed");
    const delay = Math.min(2000 * 2 ** Math.floor(attempt / 5), 10_000);
    if (request.deferPending || remaining(delay) < delay) throw pending;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function submit(request: ScrapeRequest, datasetId: string) {
  const input = {
    url: providerBaseUrl[request.provider],
    prompt: request.prompt,
    index: 1,
    country: request.country,
  };
  // Short CLI deadlines need the async handoff before a synchronous request
  // would return. Keep 90 seconds on /scrape to allow its normal handoff.
  const timeout = request.timeoutMs ?? 90_000;
  const trigger = timeout < 90_000;
  const endpoint = trigger ? "trigger" : "scrape";
  const response = await fetchWithTimeout(
    `https://api.brightdata.com/datasets/v3/${endpoint}?dataset_id=${encodeURIComponent(datasetId)}&notify=false&include_errors=true&format=json`,
    {
      method: "POST",
      headers: withAuthHeaders(),
      body: JSON.stringify(trigger ? [input] : { input: [input] }),
    },
    trigger ? Math.min(timeout, 30_000) : 90_000,
  );
  if (!response.ok) throw new Error(`Scrape failed (${response.status})`);
  const data = await response.json().catch(() => {
    throw new Error("Bright Data returned an unreadable response.");
  });
  if (trigger && data?.id && !data.snapshot_id) return { snapshot_id: data.id };
  return data;
}

export async function runAiScraper(
  request: ScrapeRequest,
): Promise<NormalizedScrapeResult> {
  const parsed = ProviderSchema.parse(request.provider);
  request = { ...request, country: (request.country ?? "US").toUpperCase() };
  const reason = skipReason(parsed, request.country);
  if (reason) throw new Error(reason);

  const cacheKey = buildCacheKey(request);
  // Finish before checkVisibility's outer timeout so callers receive the token.
  const deadline = Date.now() + (request.timeoutMs ?? 240_000) - 500;
  let payload: unknown;
  if (request.resumeToken !== undefined) {
    const id = verifyReference(request.resumeToken, request);
    payload = await waitForSnapshot(id, request, deadline);
  } else {
    const cacheHit = inMemoryCache.get(cacheKey);
    if (cacheHit && cacheHit.expiresAt > Date.now()) {
      return { ...cacheHit.value, cached: true };
    }
    const response = await submit(request, getDatasetId(parsed));
    // Either a 202 or a plain 200 can carry a snapshot handoff.
    const id = response?.snapshot_id;
    payload =
      typeof id === "string" &&
      !Array.isArray(response) &&
      !response.answer_text &&
      !response.answer_text_markdown &&
      !response.error &&
      !response.error_code
        ? await waitForSnapshot(id, request, deadline)
        : response;
  }

  // Keep unsanitized first record for structured source extraction
  const rawFirst = Array.isArray(payload)
    ? (payload as Record<string, unknown>[])[0]
    : (payload as Record<string, unknown>);
  const rawRecord = (rawFirst ?? {}) as Record<string, unknown>;

  const sanitizedPayload = stripAnswerHtml(payload);
  const sanitizedFirst = Array.isArray(sanitizedPayload)
    ? sanitizedPayload[0]
    : (sanitizedPayload as Record<string, unknown>);
  const record = (sanitizedFirst ?? {}) as Record<string, unknown>;
  const answer = normalizeAnswer(record);

  // Extract sources from answer text
  const textSources = extractSourcesFromAnswer(answer);

  // Also extract from Bright Data's structured citation fields
  const structuredSources: string[] = [];
  for (const field of ["citations", "links_attached", "sources"]) {
    const arr = rawRecord[field];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (typeof item === "string" && item.startsWith("http")) {
          structuredSources.push(item);
        } else if (item && typeof item === "object") {
          const url = (item as Record<string, unknown>).url;
          if (typeof url === "string" && url.startsWith("http")) {
            structuredSources.push(url);
          }
        }
      }
    }
  }

  // Merge and deduplicate
  const allSources = [...new Set([...textSources, ...structuredSources])];

  const normalized: NormalizedScrapeResult = {
    provider: parsed,
    prompt: request.prompt,
    answer,
    sources: allSources,
    cached: false,
    createdAt: new Date().toISOString(),
  };

  // Bound the cache: drop expired entries (and, if still oversized, the oldest)
  // so a long-lived process can't leak memory on high-cardinality prompts.
  if (inMemoryCache.size > 500) {
    const now = Date.now();
    for (const [k, v] of inMemoryCache)
      if (v.expiresAt <= now) inMemoryCache.delete(k);
    while (inMemoryCache.size > 500) {
      const oldest = inMemoryCache.keys().next().value;
      if (oldest === undefined) break;
      inMemoryCache.delete(oldest);
    }
  }
  inMemoryCache.set(cacheKey, {
    expiresAt: Date.now() + OUTPUT_CACHE_TTL_MS,
    value: normalized,
  });

  return normalized;
}
