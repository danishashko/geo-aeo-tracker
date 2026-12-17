import { readFileSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";
import { z } from "zod";
import { changes, day, gaps, history, summary } from "../../lib/analytics";
import { DEMO_STATE } from "../../lib/demo-data";
import { ENGINE_LABELS } from "../../lib/engine-coverage";
import type { ScrapeRun } from "../../components/dashboard/types";
import type { ParsedValues } from "./run";

const labels = { ...ENGINE_LABELS, copilot: "Microsoft Copilot" };

const exportSchema = z.object({
  brand: z.string(),
  runs: z.array(
    z.object({
      provider: z.enum(Object.keys(labels) as (keyof typeof labels)[]),
      prompt: z.string(),
      answer: z.string(),
      createdAt: z
        .string()
        .refine(
          (s) =>
            /^\d{4}-\d{2}-\d{2}T/.test(s) && Number.isFinite(Date.parse(s)),
        ),
      country: z
        .string()
        .regex(/^[A-Za-z]{2}$/)
        .toUpperCase()
        .optional(),
      visibilityScore: z.number().min(0).max(100),
      sentiment: z.enum(["positive", "neutral", "negative", "not-mentioned"]),
      sources: z.array(z.string()),
      brandMentions: z.array(z.string()),
      competitorMentions: z.array(z.string()),
    }),
  ),
});

function loadHistory(file?: string) {
  if (!file)
    return { brand: DEMO_STATE.brand.brandName, runs: DEMO_STATE.runs };
  const raw = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Invalid JSON. Use a dashboard answer export.");
  }
  const result = exportSchema.safeParse(value);
  if (!result.success) {
    throw new Error(
      `Invalid dashboard export at ${result.error.issues[0].path.join(".") || "root"}.`,
    );
  }
  return result.data;
}

function describeAnswer(r: ScrapeRun) {
  return [
    `${day(r)} ${r.country ?? "Unknown"}  ${labels[r.provider]}  ${r.visibilityScore}/100`,
    r.prompt,
    r.answer,
    ...r.sources,
  ].join("\n");
}

export function historyOutput(
  command: "report" | "answers" | "changes" | "gaps",
  o: ParsedValues,
  engines: string[],
  limit: number,
  evidence?: number,
) {
  const { brand, runs } = loadHistory(o.file);
  const selected = history(runs, o.country, "", o.from).filter(
    (r) => !engines.length || engines.includes(r.provider),
  );
  const header = `${brand}${o.demo ? " demo" : ""}  /  ${selected.length} answers  /  ${o.country ?? "All countries"}  /  ${engines.join(", ") || "All engines"}`;
  const format = (results: unknown, lines: string[]) =>
    o.json
      ? JSON.stringify(
          { brand, demo: Boolean(o.demo), answers: selected.length, results },
          null,
          2,
        )
      : stripVTControlCharacters([header, ...lines].join("\n"));

  switch (command) {
    case "report": {
      const s = summary(selected);
      const gapDomains = gaps(selected).length;
      return format({ ...s, gapDomains }, [
        `Visibility ${s.visibility === null ? "n/a" : s.visibility + "/100"}   Mentions ${s.mentions}/${s.answers}   Sources ${s.sources}   Gap domains ${gapDomains}`,
        ...(s.recent === null
          ? []
          : [`Earlier half ${s.earlier}/100   Recent half ${s.recent}/100`]),
        ...s.byEngine.map(
          (x) =>
            `${labels[x.id].padEnd(18)} ${x.visibility}/100    ${x.answers} answers`,
        ),
        ...s.trend.map((t) => `${t.date}    ${t.visibility}/100`),
      ]);
    }
    case "answers":
      return format(selected, o.json ? [] : selected.map(describeAnswer));
    case "gaps": {
      const domains = gaps(selected);
      return format(
        domains,
        domains.map(
          (x) => `${x.domain.padEnd(30)} ${x.count} answers without ${brand}`,
        ),
      );
    }
    case "changes": {
      const rows = changes(
        selected,
        o.mixed,
        o.gains ? "gains" : o.drops ? "drops" : "all",
      ).slice(0, limit);
      if (evidence !== undefined) {
        const row = rows[evidence - 1];
        if (!row) throw new Error("No such change in these results.");
        return format(
          [row],
          [describeAnswer(row.previous), describeAnswer(row.current)],
        );
      }
      const lines = rows.map(
        ({ current, previous, crossCountry, delta }, i) => {
          const country = previous.country ?? "Unknown";
          const region = crossCountry
            ? `${country} → ${current.country ?? "Unknown"} (different countries)`
            : country;
          return `${i + 1}. ${labels[current.provider]}  ${region}  ${previous.visibilityScore} → ${current.visibilityScore} (${delta > 0 ? "+" : ""}${delta})\n   ${current.prompt}`;
        },
      );
      return format(rows, rows.length ? lines : ["No matching changes."]);
    }
  }
}
