import { NextRequest } from "next/server";
import { z } from "zod";
import { MAX_PAGES, checkSite } from "@/lib/server/site-check";
import { spicrawlRoute } from "@/lib/server/spicrawl-route";

export const runtime = "nodejs";
export const maxDuration = 300;

const bodySchema = z.object({
  url: z.string().url().max(2000),
  maxPages: z.number().int().min(1).max(MAX_PAGES).default(10),
});

export async function POST(req: NextRequest) {
  return spicrawlRoute(async () => {
    const { url, maxPages } = bodySchema.parse(await req.json());
    return checkSite(url, maxPages);
  });
}
