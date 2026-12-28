"use client";

import { useState } from "react";
import type { SiteCheck } from "@/lib/server/site-check";
import { Card, Cost, ErrorLine, asUrl, buttonClass, inputClass, post, useAction } from "./shared";

export function SiteCheckCard({ website }: { website: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [maxPages, setMaxPages] = useState(10);
  const [report, setReport] = useState<SiteCheck | null>(null);
  const { busy, error, run } = useAction();
  const value = url ?? website;

  return (
    <Card
      title="Check a whole site"
      what="Lists the pages of a site and runs the AEO audit on each one, so you see which pages need work and which fixes repeat."
    >
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            setReport(null);
            setReport(await post<SiteCheck>("site-check", { url: asUrl(value), maxPages }));
          });
        }}
      >
        <input aria-label="Site to check" className={`${inputClass} flex-1`} placeholder="https://example.com" value={value} onChange={(e) => setUrl(e.target.value)} />
        <label className="flex items-center gap-2 text-sm text-th-text-secondary">
          Page limit
          <input type="number" min={1} max={25} className={`${inputClass} w-20`} value={maxPages} onChange={(e) => setMaxPages(Math.min(25, Math.max(1, Number(e.target.value) || 1)))} />
        </label>
        <button className={buttonClass} disabled={busy || !value.trim()}>
          {busy ? "Checking…" : "Check site"}
        </button>
      </form>
      <Cost>
        1 Spicrawl map request (1 credit for each start page or sitemap file it reads). The audit then fetches up to {maxPages} pages directly, which uses no Spicrawl requests.
      </Cost>
      <ErrorLine error={error} />
      {report && (
        <div className="space-y-3 text-sm">
          <p className="text-lg font-semibold text-th-text">
            {report.needWork} of {report.checked} pages need work
          </p>
          <p className="text-th-text-secondary">
            A page needs work when its score is under 80. The first page is the one you entered; the rest are
            spread across the site&apos;s sections.{" "}
            {report.found === null ? "The site has more pages than one map request lists." : `Pages found: ${report.found}.`}
          </p>
          {report.topFixes.length > 0 && (
            <div>
              <h3 className="mb-1 font-semibold text-th-text">Top fixes</h3>
              <ul className="space-y-1.5">
                {report.topFixes.map((f) => (
                  <li key={f.id} className="rounded-lg border border-th-border bg-th-card-alt p-2.5">
                    <b className="text-th-text">{f.label}</b> fails on {f.pages} of {report.checked} pages
                    <span className="block text-th-text-secondary">{f.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="divide-y divide-th-border">
            {report.pages.map((p) => (
              <li key={p.url} className="flex gap-3 py-2">
                <b className={`w-8 shrink-0 ${p.score === null || p.score < 80 ? "text-th-danger" : "text-th-success"}`}>{p.score ?? "–"}</b>
                <span className="min-w-0">
                  <span className="text-th-text">{p.url}</span>
                  <span className="block text-xs text-th-text-muted">{p.error ?? p.failed.join(", ")}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
