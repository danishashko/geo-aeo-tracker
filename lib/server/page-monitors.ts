// Change alerts for cited and competitor pages, using Spicrawl monitors.
// Only monitors this app created (by name prefix) are listed or touched.
import { SpicrawlError, spicrawl } from "./spicrawl";
import { assertPublicHttpUrl } from "./ssrf";

const PREFIX = "geo-aeo: ";

type Monitor = {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  disabled_reason?: string | null;
  last_error?: string | null;
  last_checked_at?: string | null;
  last_changed_at?: string | null;
};

async function ownMonitors(): Promise<Monitor[]> {
  const res = await spicrawl("/v1/monitors");
  const { data } = (await res.json()) as { data: Monitor[] };
  return data.filter((m) => m.name.startsWith(PREFIX));
}

export async function listMonitors() {
  const monitors = await ownMonitors();
  return Promise.all(
    monitors.map(async (m) => {
      let diff: string | null = null;
      if (m.last_changed_at) {
        const res = await spicrawl(`/v1/monitors/${encodeURIComponent(m.id)}/changes?limit=1`);
        const { data } = (await res.json()) as { data: { diff?: string | null }[] };
        diff = data[0]?.diff?.slice(0, 2000) ?? null;
      }
      return {
        id: m.id,
        url: m.url,
        enabled: m.enabled,
        problem: m.disabled_reason ?? m.last_error ?? null,
        lastCheckedAt: m.last_checked_at ?? null,
        lastChangedAt: m.last_changed_at ?? null,
        diff,
      };
    }),
  );
}

/** The fragment never reaches the server, so it must not make a second monitor. */
function pageAddress(url: string): string {
  const parsed = URL.parse(url);
  if (!parsed) return url;
  parsed.hash = "";
  return parsed.href;
}

/** Creates one daily monitor per page. Stops when Spicrawl refuses and keeps what was made. */
export async function createMonitors(urls: string[]) {
  const watched = new Set((await ownMonitors()).map((m) => pageAddress(m.url)));
  const webhook = (process.env.SPICRAWL_WEBHOOK_ID ?? "").trim();
  const created: string[] = [];
  const existing: string[] = [];
  const errors: string[] = [];
  for (const url of urls) {
    try {
      const target = await assertPublicHttpUrl(url);
      target.hash = "";
      if (watched.has(target.href)) {
        existing.push(url);
        continue;
      }
      await spicrawl("/v1/monitors", {
        body: {
          url: target.href,
          name: (PREFIX + target.host).slice(0, 100),
          interval_seconds: 86_400,
          ...(webhook ? { webhook_endpoint_id: webhook } : {}),
        },
      });
      watched.add(target.href);
      created.push(url);
    } catch (err) {
      errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`);
      // A bad address does not stop the rest; a refusal from Spicrawl does.
      if (err instanceof SpicrawlError) break;
    }
  }
  return { created, existing, errors };
}

async function own(id: string) {
  if (!(await ownMonitors()).some((m) => m.id === id))
    throw new Error("No such monitor in this app.");
  return `/v1/monitors/${encodeURIComponent(id)}`;
}

export async function checkMonitor(id: string) {
  const res = await spicrawl(`${await own(id)}/check`, { method: "POST", timeoutMs: 60_000 });
  return (await res.json()) as { outcome: string; last_error?: string };
}

export async function deleteMonitor(id: string) {
  await spicrawl(await own(id), { method: "DELETE" });
  return { deleted: id };
}

export type PageMonitor = Awaited<ReturnType<typeof listMonitors>>[number];
