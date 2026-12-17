"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight } from "lucide-react";
import { changes } from "@/lib/analytics";
import type { ScrapeRun } from "../types";
import { Delta, Drawer, EngineLogo, Filter, engineName } from "./controls";
import css from "./analytics.module.css";

type Change = ReturnType<typeof changes>[number];
const directions = { all: "All changes", gains: "Gains", drops: "Drops" };

function Source({ href }: { href: string }) {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  return (
    <a
      href={url.href}
      title={url.href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {url.hostname.replace(/^www\./, "")} <ArrowUpRight size={12} />
    </a>
  );
}

function Answer({ run }: { run: ScrapeRun }) {
  const terms = (run.brandMentions ?? [])
    .filter(Boolean)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = terms.length
    ? run.answer.split(new RegExp(`(${terms.join("|")})`, "gi"))
    : [run.answer];
  return (
    <div className={css.quote}>
      <div className={css.meta}>
        <b>
          {run.createdAt.slice(0, 10)} · {run.country || "Unspecified"}
        </b>
        <small>{terms.length ? "Mentioned" : "Absent"}</small>
        <strong>{run.visibilityScore}/100</strong>
      </div>
      <p>
        {parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}
      </p>
      {[...new Set(run.sources)].map((url) => (
        <Source key={url} href={url} />
      ))}
    </div>
  );
}

function Comparison({
  item,
  brand,
  close,
}: {
  item: Change;
  brand: string;
  close: () => void;
}) {
  const { current, previous, delta, crossCountry } = item;
  const present = !!current.brandMentions?.length;
  const changed = present !== !!previous.brandMentions?.length;
  return (
    <Drawer
      title={
        <>
          <EngineLogo id={current.provider} />
          {engineName(current.provider)}
        </>
      }
      onClose={close}
    >
      <h2>{current.prompt}</h2>
      <div className={css.meta}>
        <Delta value={delta} />
        <b>
          {previous.visibilityScore} → {current.visibilityScore}
        </b>
        {changed && `${brand} ${present ? "gained" : "lost"} a mention`}
      </div>
      {crossCountry && (
        <p className={css.hint}>These answers come from different markets.</p>
      )}
      <h3>Latest answer</h3>
      <Answer run={current} />
      <h3>Previous answer</h3>
      <Answer run={previous} />
    </Drawer>
  );
}

export function PromptChanges({
  runs,
  brand,
}: {
  runs: ScrapeRun[];
  brand: string;
}) {
  const [same, setSame] = useState(true);
  const [dir, setDir] = useState<keyof typeof directions>("all");
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<Change | null>(null);
  const rows = useMemo(() => changes(runs, !same, dir), [runs, same, dir]);
  return (
    <section className={`${css.card} ${css.table}`}>
      <div className={css.bar}>
        <h2>Prompt changes</h2>
        <button
          role="switch"
          aria-checked={same}
          className={css.toggle}
          onClick={() => setSame(!same)}
        >
          <i aria-hidden />
          Same country
        </button>
        <Filter
          label="Change direction"
          options={directions}
          value={dir}
          onChange={setDir}
        />
      </div>
      <div className={`${css.row} ${css.head}`} aria-hidden>
        <span>Prompt</span>
        <span>Engine</span>
        <span>Country</span>
        <span>Score</span>
        <span>Change</span>
      </div>
      {(expanded ? rows : rows.slice(0, 5)).map((item) => {
        const { previous, current, crossCountry, delta } = item;
        return (
          <button
            key={`${current.provider}|${current.prompt}`}
            className={css.row}
            onClick={() => setSelected(item)}
            aria-haspopup="dialog"
          >
            <span className={css.prompt}>{current.prompt}</span>
            <span className={css.name}>
              <EngineLogo id={current.provider} />
              {engineName(current.provider)}
            </span>
            <span className={css.country}>
              {crossCountry && `${previous.country || "?"} → `}
              {current.country || "?"}
            </span>
            <span className={css.score}>
              {previous.visibilityScore}
              <ArrowRight size={14} />
              <b>{current.visibilityScore}</b>
            </span>
            <Delta value={delta} />
            <ChevronRight size={15} />
          </button>
        );
      })}
      {!rows.length && (
        <div className={css.blank}>
          No matching changes. Compare two runs of the same prompt on the same
          engine.
        </div>
      )}
      {rows.length > 5 && (
        <button
          className={css.footer}
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
        >
          {expanded ? "Show top 5" : `View all ${rows.length} changes`}
          <ArrowRight size={17} />
        </button>
      )}
      <p className={css.hint}>
        {same
          ? "Only prompt and engine pairs whose two latest answers came from the same country appear here."
          : "Country changes can affect scores. Check both answers before attributing a change to the brand."}
      </p>
      {selected && (
        <Comparison
          item={selected}
          brand={brand}
          close={() => setSelected(null)}
        />
      )}
    </section>
  );
}
