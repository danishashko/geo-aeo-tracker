import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkMcpAuth } from "@/lib/server/mcp-auth";
import { checkMonitor, createMonitors, deleteMonitor, listMonitors } from "@/lib/server/page-monitors";
import { spicrawlEnabled } from "@/lib/server/spicrawl";
import { spicrawlRoute } from "@/lib/server/spicrawl-route";

export const runtime = "nodejs";
export const maxDuration = 120;

const id = z.string().regex(/^[\w-]{1,64}$/);
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("create"), urls: z.array(z.string().url().max(2000)).min(1).max(5) }),
  z.object({ action: z.literal("check"), id }),
  z.object({ action: z.literal("delete"), id }),
]);

export async function POST(req: NextRequest) {
  // A monitor keeps spending credits after the request ends, so it needs a token.
  if (spicrawlEnabled()) {
    const auth = checkMcpAuth(
      `Bearer ${req.headers.get("x-monitor-token") ?? ""}`,
      process.env.SPICRAWL_MONITOR_TOKEN,
    );
    if (!auth.ok)
      return NextResponse.json(
        {
          error:
            auth.status === 503
              ? "Page alerts are off. Set SPICRAWL_MONITOR_TOKEN on the server to turn them on."
              : "Missing or wrong monitor token.",
        },
        { status: auth.status },
      );
  }
  return spicrawlRoute(async () => {
    const body = bodySchema.parse(await req.json());
    if (body.action === "create") return createMonitors(body.urls);
    if (body.action === "check") return checkMonitor(body.id);
    if (body.action === "delete") return deleteMonitor(body.id);
    return { monitors: await listMonitors() };
  });
}
