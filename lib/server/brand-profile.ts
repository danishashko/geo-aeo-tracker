// Brand name, description and website read from a homepage, to fill in Project settings.
import { SpicrawlError, spicrawl } from "./spicrawl";
import { assertPublicHttpUrl } from "./ssrf";

export async function readBrandProfile(url: string) {
  const target = await assertPublicHttpUrl(url);
  const res = await spicrawl("/v1/brand", {
    body: { url: target.href, include: ["identity"] },
    timeoutMs: 45_000,
  }).catch((err) => {
    // Spicrawl's own advice here is about request options the user cannot set.
    if (err instanceof SpicrawlError && err.status === 504)
      throw new SpicrawlError("The site took too long to read. Nothing was charged. Please try again.", 504);
    throw err;
  });
  const data = (await res.json()) as {
    final_url?: string;
    identity?: { name?: string; description?: string; tagline?: string };
    credits?: number;
  };
  const identity = data.identity ?? {};
  const site = URL.parse(data.final_url ?? "") ?? target;
  return {
    brandName: identity.name ?? "",
    description: identity.description || identity.tagline || "",
    website: site.origin,
    credits: data.credits ?? null,
  };
}

export type BrandProfile = Awaited<ReturnType<typeof readBrandProfile>>;
