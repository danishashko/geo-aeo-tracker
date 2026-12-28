// Poll a Spicrawl job from the CLI or MCP, where no browser tab is polling.
export async function waitFor<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  timeoutMs: number,
  intervalMs = 3_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (done(value) || Date.now() + intervalMs > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
