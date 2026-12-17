"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Globe,
  RefreshCw,
  X,
  CircleCheck,
  Clock3,
  CirclePause,
} from "lucide-react";
import {
  engineCoverage,
  LIVE_ENGINES,
  skipReason,
} from "@/lib/engine-coverage";
import {
  COUNTRIES,
  PROVIDER_LABELS,
  type PendingCheck,
  type Provider,
} from "./types";

function Region({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="ws-control-label">
      <Globe size={16} />
      Country
      <select
        className="ws-select text-th-text"
        disabled={disabled}
        value={value}
        onChange={(ev) => onChange(ev.target.value)}
      >
        {COUNTRIES.map((r) => (
          <option key={r.code} value={r.code}>
            {r.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function RunControls({
  country,
  selected,
  busy,
  onCountry,
  onSelect,
  onCoverage,
  count,
  demo,
}: {
  country: string;
  selected: Provider[];
  busy: boolean;
  onCountry: (v: string) => void;
  onSelect: (v: Provider[]) => void;
  onCoverage: () => void;
  count: number;
  demo: boolean;
}) {
  const available = LIVE_ENGINES.filter((id) => !skipReason(id, country));
  const enabled = available.filter((id) => selected.includes(id));
  const all = enabled.length === available.length;
  const total = enabled.length * count;
  return (
    <section aria-label="Run settings" className="ws-controls">
      <Region disabled={busy} value={country} onChange={onCountry} />
      {LIVE_ENGINES.map((id) => {
        const active = selected.includes(id),
          reason = skipReason(id, country);
        return (
          <button
            type="button"
            key={id}
            className="ws-chip"
            disabled={busy || !!reason}
            title={reason}
            aria-pressed={active && !reason}
            onClick={() =>
              onSelect(
                active ? selected.filter((x) => x !== id) : [...selected, id],
              )
            }
          >
            {active && !reason && <Check size={14} />}
            {PROVIDER_LABELS[id]}
          </button>
        );
      })}
      <button
        type="button"
        disabled={busy || !available.length}
        className="ws-chip"
        onClick={() => onSelect(all ? enabled.slice(0, 1) : available)}
      >
        {all ? "Select one" : "Select all"}
      </button>
      <button
        type="button"
        className="text-th-text-accent font-medium ml-auto"
        onClick={onCoverage}
      >
        Engine coverage <ArrowUpRight size={14} />
      </button>
      <p className="w-full text-th-text-secondary">
        {demo
          ? "Demo data only. Live checks are off."
          : enabled.length === 0
            ? "Choose an available engine before running prompts."
            : `${count} ${count === 1 ? "prompt" : "prompts"} × ${enabled.length} ${enabled.length === 1 ? "engine" : "engines"} · Up to ${total} Bright Data ${total === 1 ? "request" : "requests"}. Provider charges may apply.`}
      </p>
    </section>
  );
}
export function PendingChecks({
  checks,
  busy,
  onResume,
  onDismiss,
}: {
  checks: PendingCheck[];
  busy: boolean;
  onResume: (check: PendingCheck) => void;
  onDismiss: (check: PendingCheck) => void;
}) {
  if (!checks.length) return null;
  return (
    <section className="ws-section mb-4">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Clock3 size={18} />
        Pending answers ({checks.length})
      </h2>
      <p className="text-sm text-th-text-secondary mt-1 mb-3">
        Check the existing request again without starting a new scrape. Pending
        answers stay out of the scores.
      </p>
      {checks.map((job) => (
        <div
          className="flex flex-wrap items-center gap-3 py-3 border-t border-th-border"
          key={job.resumeToken}
        >
          <div className="min-w-0 flex-1 basis-52">
            <p className="text-xs font-semibold text-th-text-accent">
              {PROVIDER_LABELS[job.provider]} · {job.country}
            </p>
            <p className="wrap-anywhere">{job.prompt}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            className="ws-chip"
            onClick={() => onResume(job)}
          >
            <RefreshCw size={14} />
            Check again
          </button>
          <button
            type="button"
            className="p-2"
            aria-label="Dismiss pending answer"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Remove this pending check? This will forget the saved request. Running the prompt again may incur a new charge.",
                )
              )
                onDismiss(job);
            }}
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}
export function EngineCoverageTab({ country }: { country: string }) {
  const [region, setRegion] = useState(country);
  const { engines, skipped } = engineCoverage(region);
  return (
    <section className="ws-section">
      <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold">
            {engines.length} eligible{" "}
            {engines.length === 1 ? "engine" : "engines"}
          </h2>
          <p className="mt-1 text-th-text-secondary text-sm">
            Bright Data catalog, Dec 18, 2026. This preview sends no requests.
          </p>
        </div>
        <Region value={region} onChange={setRegion} />
      </div>
      {[...engines, ...skipped].map((row) => {
        const available = "datasetId" in row,
          Icon = available ? CircleCheck : CirclePause;
        return (
          <div
            className="flex flex-wrap items-center py-5 gap-4 border-t border-th-border"
            key={row.id}
          >
            <Icon
              size={21}
              className={
                available ? "text-th-text-accent" : "text-th-text-muted"
              }
            />
            <div className="min-w-0 flex-1 basis-40">
              <h3 className="font-semibold">{row.label}</h3>
              <p className="text-th-text-secondary text-[13px] mt-1 wrap-anywhere">
                {available ? `Default dataset · ${row.datasetId}` : row.reason}
              </p>
            </div>
            <span
              className={
                available
                  ? "text-th-text-accent font-semibold text-xs"
                  : "text-th-text-muted text-xs"
              }
            >
              {available ? "Supported" : "Skipped"}
            </span>
          </div>
        );
      })}
      <p className="text-sm text-th-text-secondary border-t border-th-border pt-4">
        Past answers remain available. A listed engine can still be slow or
        temporarily unavailable.
      </p>
      <div className="flex gap-4 flex-wrap mt-4 text-th-text-accent text-sm">
        {Object.entries({
          "Scraper catalog": "https://docs.brightdata.com/scrapers.json",
          "Release notes": "https://docs.brightdata.com/release-notes",
          Countries:
            "https://github.com/brightdata/answer-engines-country-codes",
        }).map(([name, url]) => (
          <a
            className="inline-flex items-center gap-1"
            key={url}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {name}
            <ArrowUpRight size={14} />
          </a>
        ))}
      </div>
    </section>
  );
}
