"use client";

import { useState } from "react";
import type { CitedPages, Mention } from "@/lib/server/cited-pages";
import { Card, Cost, ErrorLine, asUrl, buttonClass, inputClass, lines, list, post, useAction } from "./shared";

const counts = (found: Mention[], none: string) =>
  found.map((m) => `${m.name} ×${m.count}`).join(", ") || none;

export function CitedPagesCard({
  suggested,
  brandTerms,
  competitorTerms,
}: {
  suggested: string[];
  brandTerms: string;
  competitorTerms: string;
}) {
  const [text, setText] = useState("");
  const [brand, setBrand] = useState<string | null>(null);
  const [competitors, setCompetitors] = useState<string | null>(null);
  const [job, setJob] = useState<string | null>(null);
  const [result, setResult] = useState<CitedPages | null>(null);
  const [skipped, setSkipped] = useState<CitedPages["pages"]>([]);
  const { busy, error, run } = useAction();
  const urls = [...new Set(lines(text).map(asUrl))];

  async function follow(id: string) {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const next = await post<CitedPages>("cited-pages", {
        id,
        brandTerms: list(brand ?? brandTerms),
        competitorTerms: list(competitors ?? competitorTerms),
      });
      setResult(next);
      if (next.finished) return;
    }
    throw new Error("The pages are still being read. Press Check again.");
  }

  return (
    <Card
      title="Who do the cited pages mention?"
      what="Reads up to 10 pages that AI answers cite and shows which of them name you or a competitor."
    >
      <textarea aria-label="Cited pages" className={`${inputClass} h-28 w-full`} placeholder="One page address per line, up to 10" value={text} onChange={(e) => setText(e.target.value)} />
      {suggested.length > 0 && (
        <button className="text-sm underline text-th-text-secondary" onClick={() => setText(suggested.slice(0, 10).join("\n"))}>
          Use the most cited pages
        </button>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <input aria-label="Your brand names" className={inputClass} placeholder="Your brand names, comma separated" value={brand ?? brandTerms} onChange={(e) => setBrand(e.target.value)} />
        <input aria-label="Competitor names" className={inputClass} placeholder="Competitor names, comma separated" value={competitors ?? competitorTerms} onChange={(e) => setCompetitors(e.target.value)} />
      </div>
      <Cost>
        {urls.length} Spicrawl scrape request{urls.length === 1 ? "" : "s"} (one per page), at most {urls.length * 2} credits.
      </Cost>
      <button
        className={buttonClass}
        disabled={busy || urls.length < 1 || urls.length > 10}
        onClick={() =>
          void run(async () => {
            setResult(null);
            setJob(null);
            setSkipped([]);
            const started = await post<{ id: string | null; skipped: CitedPages["pages"] }>("cited-pages", { urls });
            setSkipped(started.skipped);
            if (!started.id) return;
            setJob(started.id);
            await follow(started.id);
          })
        }
      >
        {busy ? "Reading…" : "Read pages"}
      </button>
      {urls.length > 10 && <p className="text-sm text-th-danger">Keep it to 10 pages.</p>}
      <ErrorLine error={error} />
      {job && !busy && !result?.finished && (
        <button className="text-sm underline" onClick={() => void run(() => follow(job))}>
          Check again
        </button>
      )}
      {result && !result.finished && (
        <p className="text-sm text-th-text-secondary">{result.done} of {result.total} pages read…</p>
      )}
      {(result?.finished || skipped.length > 0) && (
        <ul className="divide-y divide-th-border text-sm">
          {result?.finished && result.pages.length === 0 && <li className="py-2">No pages came back. Job {result.status}.</li>}
          {[...skipped, ...(result?.finished ? result.pages : [])].map((p) => (
            <li key={p.url} className="py-2">
              <span className="text-th-text">{p.url}</span>
              <span className={`block ${p.error ? "text-th-danger" : "text-th-text-secondary"}`}>
                {p.error ??
                  `You: ${counts(p.brand, "not mentioned")} · Competitors: ${counts(p.competitors, "none")} · ${p.words} words${p.partial ? " (first part only)" : ""}`}
              </span>
              {[...p.brand, ...p.competitors].map((m) => (
                <span key={m.name} className="block text-xs text-th-text-muted">
                  {m.name}: “…{m.quote}…”
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
