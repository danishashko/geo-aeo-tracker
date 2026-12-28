// Server-only client for the optional Spicrawl features. The key is read here
// and never reaches the browser or an error message.
import { fetchWithTimeout } from "./http";
import { isDemoDeploy } from "../agent-discovery";

const BASE = "https://api.spicrawl.com";

export const spicrawlKey = () => (process.env.SPICRAWL_API_KEY ?? "").trim();

/** The features exist only with a key, and never on a demo-only deploy. */
export const spicrawlEnabled = () => !!spicrawlKey() && !isDemoDeploy();

export class SpicrawlError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function spicrawl(
  path: string,
  { body, method, timeoutMs = 30_000 }: { body?: unknown; method?: string; timeoutMs?: number } = {},
): Promise<Response> {
  const key = spicrawlKey();
  if (!key) throw new SpicrawlError("SPICRAWL_API_KEY is not configured.", 404);
  const redact = (text: string) => text.replaceAll(key, "[redacted]");
  let res: Response;
  try {
    res = await fetchWithTimeout(
      BASE + path,
      {
        method: method ?? (body ? "POST" : "GET"),
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      },
      timeoutMs,
    );
  } catch (err) {
    throw new SpicrawlError(
      redact(`Could not reach Spicrawl: ${err instanceof Error ? err.message : String(err)}`),
      502,
    );
  }
  if (res.ok) return res;

  const problem = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  const detail = typeof problem?.detail === "string" ? ` ${redact(problem.detail).slice(0, 300)}` : "";
  console.error(`[spicrawl] ${path} ${res.status}${detail}`);
  const reason =
    res.status === 401
      ? "Spicrawl rejected SPICRAWL_API_KEY."
      : res.status === 402
        ? "The Spicrawl account is out of credits."
        : res.status === 429
          ? "Spicrawl rate or daily limit reached."
          : `Spicrawl request failed (HTTP ${res.status}).`;
  throw new SpicrawlError(reason + detail, res.status);
}
