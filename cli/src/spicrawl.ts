// CLI commands for the Spicrawl features. They need SPICRAWL_API_KEY only.
import { checkSite, MAX_PAGES } from "../../lib/server/site-check";
import { MAX_CITED_PAGES, readCitedPages, startCitedPages, type Mention } from "../../lib/server/cited-pages";
import { readBrandProfile } from "../../lib/server/brand-profile";
import { checkMonitor, createMonitors, deleteMonitor, listMonitors } from "../../lib/server/page-monitors";
import { waitFor } from "../../lib/server/spicrawl-wait";
import type { CliDeps, ParsedValues } from "./run";

export const SPICRAWL_COMMANDS = ["site-check", "cited-pages", "brand-profile", "alerts"];

const withScheme = (url: string) => (url.includes("://") ? url : `https://${url}`);

export async function runSpicrawlCommand(
  command: string,
  args: string[],
  o: ParsedValues,
  deps: CliDeps,
  usage: (message: string) => Error,
): Promise<number> {
  const print = (data: unknown, lines: string[]) => {
    deps.out(o.json ? JSON.stringify(data, null, 2) : lines.join("\n"));
    return 0;
  };
  const whole = (name: "limit" | "timeout", min: number, max: number, fallback: number) => {
    const n = o[name] === undefined ? fallback : Number(o[name]);
    if (!Number.isInteger(n) || n < min || n > max) throw usage(`--${name} must be a whole number from ${min} to ${max}`);
    return n;
  };
  const oneUrl = () => {
    if (args.length !== 1) throw usage(`${command} needs one URL`);
    return withScheme(args[0]);
  };
  // Checked after the arguments, so a usage mistake is reported first.
  const needKey = () => {
    if (!deps.env.SPICRAWL_API_KEY?.trim())
      throw usage("SPICRAWL_API_KEY is not set. Get one at https://spicrawl.com, then export it or put it in .env.");
  };

  if (command === "site-check") {
    const url = oneUrl();
    const limit = whole("limit", 1, MAX_PAGES, 10);
    needKey();
    deps.err(`Uses 1 Spicrawl map request, then checks up to ${limit} pages.`);
    const site = await checkSite(url, limit, deps.audit);
    return print(site, [
      `${site.needWork} of ${site.checked} pages need work (${site.found === null ? "the site has more pages than one map request lists" : `${site.found} found`})`,
      ...site.topFixes.map((f) => `FIX   ${f.label} (${f.pages} pages): ${f.detail}`),
      ...site.pages.map((p) => `${String(p.score ?? "ERR").padEnd(5)} ${p.url}${p.error ? `  ${p.error}` : ""}`),
    ]);
  }

  if (command === "brand-profile") {
    const url = oneUrl();
    needKey();
    deps.err("Uses 1 Spicrawl brand request (8 credits).");
    const profile = await readBrandProfile(url);
    return print(profile, [
      `Name:        ${profile.brandName || "not found"}`,
      `Website:     ${profile.website}`,
      `Description: ${profile.description || "not found"}`,
    ]);
  }

  const timeoutMs = () => whole("timeout", 10, 1800, 300) * 1000;

  if (command === "cited-pages") {
    const brand = o.brand?.trim();
    if (!brand) throw usage("cited-pages needs --brand <name>");
    if (!o.id && (!args.length || args.length > MAX_CITED_PAGES))
      throw usage(`cited-pages needs 1 to ${MAX_CITED_PAGES} URLs, or --id`);
    const wait = timeoutMs();
    needKey();
    const terms = (values: string[] = []) => values.flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
    if (!o.id) deps.err(`Uses ${args.length} Spicrawl scrapes in one batch.`);
    const { id, skipped } = o.id ? { id: o.id, skipped: [] } : await startCitedPages(args.map(withScheme));
    for (const row of skipped) deps.err(`Skipped ${row.url}: ${row.error}`);
    const read = id
      ? await waitFor(
          () => readCitedPages(id, [brand, ...terms(o.alias)], terms(o.competitor)),
          (r) => r.finished,
          wait,
        )
      : { finished: true as const, pages: [] };
    if (!read.finished) throw new Error(`Still reading (${read.done} of ${read.total}). Run again with --id ${id}`);
    const pages = [...skipped, ...read.pages];
    const names = (found: Mention[]) => found.map((m) => `${m.name} x${m.count}`).join(", ");
    return print({ batchId: id, ...read, pages }, pages.flatMap((p) =>
      p.error
        ? [`ERR   ${p.url}  ${p.error}`]
        : [
            `${p.brand.length ? "YES" : "NO "}   ${p.url}${p.brand.length ? `  ${names(p.brand)}` : ""}${p.competitors.length ? `  competitors: ${names(p.competitors)}` : ""}`,
            ...[...p.brand, ...p.competitors].map((m) => `        ${m.name}: "...${m.quote}..."`),
          ],
    ));
  }

  // alerts
  const [action = "list", ...values] = args;
  if (!["list", "add", "check", "remove"].includes(action) || (action !== "list" && !values.length))
    throw usage("Use alerts list, alerts add <url...>, alerts check <id> or alerts remove <id>");
  needKey();
  if (action === "list") {
    const monitors = await listMonitors();
    return print(
      monitors,
      monitors.length
        ? monitors.map((m) => `${m.id}  ${m.url}  ${m.problem ?? (m.lastChangedAt ? `changed ${m.lastChangedAt}` : "no change yet")}`)
        : ["No alerts."],
    );
  }
  if (action === "add") {
    deps.err(`Creates up to ${values.length} daily Spicrawl monitors.`);
    const made = await createMonitors(values.map(withScheme));
    print(made, [
      ...made.created.map((u) => `Watching ${u}`),
      ...made.existing.map((u) => `Already watched: ${u}`),
      ...made.errors,
      ...(made.created.length && !deps.env.SPICRAWL_WEBHOOK_ID?.trim()
        ? ["Nobody is notified of changes unless SPICRAWL_WEBHOOK_ID is set: check with alerts list."]
        : []),
    ]);
    return made.errors.length ? 1 : 0;
  }
  if (action === "check") {
    const result = await checkMonitor(values[0]);
    return print(result, [`${result.outcome}${result.last_error ? `: ${result.last_error}` : ""}`]);
  }
  return print(await deleteMonitor(values[0]), [`Removed ${values[0]}`]);
}
