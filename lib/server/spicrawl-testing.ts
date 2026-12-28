// Test helper: stub fetch and the Spicrawl key.
export type Sent = { method: string; path: string; body: unknown };

export async function withSpicrawl<T>(
  reply: (sent: Sent) => Response,
  run: () => Promise<T>,
): Promise<{ result: T; sent: Sent[] }> {
  const realFetch = globalThis.fetch;
  const realError = console.error;
  const prev = process.env.SPICRAWL_API_KEY;
  process.env.SPICRAWL_API_KEY = "secret-key";
  console.error = () => {};
  const sent: Sent[] = [];
  globalThis.fetch = (async (input: string | URL, init: RequestInit) => {
    const u = new URL(String(input));
    const call = {
      method: init.method ?? "GET",
      path: u.pathname + u.search,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    sent.push(call);
    return reply(call);
  }) as typeof fetch;
  try {
    return { result: await run(), sent };
  } finally {
    globalThis.fetch = realFetch;
    console.error = realError;
    if (prev === undefined) delete process.env.SPICRAWL_API_KEY;
    else process.env.SPICRAWL_API_KEY = prev;
  }
}
