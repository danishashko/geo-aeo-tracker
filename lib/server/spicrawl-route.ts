// Shared wrapper for /api/spicrawl/*: 404 when off, errors as `{ error }`.
// Kept apart from spicrawl.ts so the CLI bundle does not pull in Next.
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { SpicrawlError, spicrawlEnabled } from "./spicrawl";

function plain(error: ZodError): string {
  const field = String(error.issues[0]?.path[0] ?? "request");
  return field.startsWith("url")
    ? "Enter a full web address, such as https://example.com."
    : `Check the ${field} value.`;
}

export async function spicrawlRoute(run: () => Promise<unknown>) {
  if (!spicrawlEnabled())
    return NextResponse.json({ error: "Spicrawl tools are not enabled." }, { status: 404 });
  try {
    return NextResponse.json(await run());
  } catch (error) {
    const message =
      error instanceof ZodError
        ? plain(error)
        : error instanceof Error ? error.message : "Unknown error";
    const status = error instanceof SpicrawlError ? error.status : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
