import type { ScrapeRun } from "../components/dashboard/types";

type Runs = readonly ScrapeRun[];

/** Analytics inputs are newest first. Copy before sorting saved workspace state. */
export function history(runs: Runs, country = "", engine = "", from = "") {
  return runs
    .filter(
      (r) =>
        (!country || country === r.country) &&
        (!engine || engine === r.provider) &&
        day(r) >= from,
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** Only completed answers go in this portable export, never workspace settings. */
export function historyExport(brand: string, runs: Runs) {
  return { brand, runs: history(runs) };
}

export function day(r: ScrapeRun) {
  return r.createdAt.slice(0, 10);
}

function group<K>(runs: Runs, key: (r: ScrapeRun) => K) {
  const groups = new Map<K, ScrapeRun[]>();
  for (const r of runs) {
    const id = key(r);
    const bucket = groups.get(id);
    if (bucket) bucket.push(r);
    else groups.set(id, [r]);
  }
  return [...groups];
}

export function avg(runs: Runs) {
  if (!runs.length) return null;
  return Math.round(
    runs.reduce((sum, r) => sum + r.visibilityScore, 0) / runs.length,
  );
}

export const mentions = (runs: Runs) =>
  runs.filter((r) => r.brandMentions.length).length;
export const refs = (runs: Runs) =>
  runs.reduce((sum, r) => sum + r.sources.length, 0);

export function series(runs: Runs) {
  return group(runs, day)
    .reverse()
    .map(([date, rows]) => ({
      date,
      visibility: avg(rows)!,
      answers: rows.length,
      mentions: mentions(rows),
      sources: refs(rows),
    }));
}

export function summary(runs: Runs) {
  const mid = Math.floor(runs.length / 2);
  return {
    answers: runs.length,
    visibility: avg(runs),
    mentions: mentions(runs),
    sources: refs(runs),
    earlier: mid ? avg(runs.slice(mid)) : null,
    recent: mid ? avg(runs.slice(0, mid)) : null,
    byEngine: group(runs, (r) => r.provider)
      .map(([id, rows]) => ({
        id,
        visibility: avg(rows)!,
        answers: rows.length,
        trend: series(rows),
      }))
      .sort((a, b) => b.visibility - a.visibility),
    trend: series(runs),
  };
}

export function changes(
  runs: Runs,
  mixed = false,
  dir: "all" | "gains" | "drops" = "all",
) {
  return group(runs, (r) => `${r.provider}|${r.prompt}`)
    .flatMap(([, [current, previous]]) => {
      if (!previous) return [];
      const crossCountry = current.country !== previous.country;
      if (!mixed && crossCountry) return [];
      const delta = current.visibilityScore - previous.visibilityScore;
      if (
        !delta ||
        (dir === "gains" && delta < 0) ||
        (dir === "drops" && delta > 0)
      )
        return [];
      return [{ current, previous, delta, crossCountry }];
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

export function gaps(runs: Runs) {
  const byDomain = new Map<string, ScrapeRun[]>();
  for (const run of runs) {
    if (run.brandMentions.length) continue;
    const seen = new Set<string>();
    for (const source of run.sources) {
      let url: URL;
      try {
        url = new URL(source);
      } catch {
        continue;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") continue;
      const domain = url.hostname.replace(/^www\./, "");
      if (seen.has(domain)) continue;
      seen.add(domain);
      const answers = byDomain.get(domain);
      if (answers) answers.push(run);
      else byDomain.set(domain, [run]);
    }
  }
  return [...byDomain]
    .map(([domain, answers]) => ({ domain, count: answers.length, answers }))
    .sort((a, b) => b.count - a.count);
}
