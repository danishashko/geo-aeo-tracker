import { NextRequest } from "next/server";
import { z } from "zod";
import { MAX_CITED_PAGES, readCitedPages, startCitedPages } from "@/lib/server/cited-pages";
import { spicrawlRoute } from "@/lib/server/spicrawl-route";

export const runtime = "nodejs";
export const maxDuration = 60;

const terms = z.array(z.string().max(200)).max(50);
const bodySchema = z.union([
  z.object({ urls: z.array(z.string().min(1).max(2000)).min(1).max(MAX_CITED_PAGES) }),
  z.object({ id: z.string().regex(/^[\w-]{1,64}$/), brandTerms: terms, competitorTerms: terms }),
]);

export async function POST(req: NextRequest) {
  return spicrawlRoute(async () => {
    const body = bodySchema.parse(await req.json());
    return "id" in body
      ? readCitedPages(body.id, body.brandTerms, body.competitorTerms)
      : startCitedPages(body.urls);
  });
}
