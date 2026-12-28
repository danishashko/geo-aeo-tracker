import { NextRequest } from "next/server";
import { z } from "zod";
import { readBrandProfile } from "@/lib/server/brand-profile";
import { spicrawlRoute } from "@/lib/server/spicrawl-route";

export const runtime = "nodejs";
export const maxDuration = 120;

const bodySchema = z.object({ url: z.string().url().max(2000) });

export async function POST(req: NextRequest) {
  return spicrawlRoute(async () => readBrandProfile(bodySchema.parse(await req.json()).url));
}
