import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PendingSnapshot, runAiScraper } from "@/lib/server/brightdata-scraper";

export const maxDuration = 300;

const InputSchema = z.object({
  provider: z.enum(["chatgpt", "perplexity", "gemini", "google_ai"]),
  prompt: z.string().min(3).max(2000),
  resumeToken: z.string().min(1).max(256).optional(),
  requireSources: z.boolean().optional(),
  country: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .transform((c) => c.toUpperCase())
    .default("US"),
});

export async function POST(req: NextRequest) {
  const input = InputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: input.error.message }, { status: 400 });
  }
  const { provider, prompt, country } = input.data;
  try {
    const result = await runAiScraper({ ...input.data, deferPending: true });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof PendingSnapshot) {
      return NextResponse.json(
        {
          provider,
          prompt,
          country,
          status: "pending",
          resumeToken: error.resumeToken,
        },
        { status: 202 },
      );
    }
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
