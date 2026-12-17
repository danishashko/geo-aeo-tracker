"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  CircleHelp,
  Download,
  Globe,
  Layers,
  X,
} from "lucide-react";
import { avg, day, history, summary } from "@/lib/analytics";
import { LIVE_ENGINES } from "@/lib/engine-coverage";
import { COUNTRY_LABELS, type ScrapeRun } from "../types";
import { Drawer, EngineLogo, Filter, engineName } from "../analytics/controls";
import { PromptChanges } from "../analytics/prompt-changes";
import { Sparkline, Trend, dateLabel } from "../analytics/trend";
import css from "../analytics/analytics.module.css";

type VisibilityAnalyticsTabProps = {
  runs: ScrapeRun[];
  brandName: string;
  onCoverage: () => void;
  onStart: () => void;
  onFilteredRunsChange: (runs: ScrapeRun[]) => void;
};

type Stats = ReturnType<typeof summary>;

function exportTrend(trend: Stats["trend"]) {
  const rows = trend.map(({ date, visibility }) => `${date},${visibility}`);
  const csv = ["Day,Avg Visibility (%)", ...rows].join("\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `aeo-trend-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

// Anchor presets to the most recent saved response, even for archived projects.
function dateOptions(runs: ScrapeRun[]): Record<string, string> {
  if (!runs.length) return { "": "All dates" };
  const dates = runs.map(day).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const label = (start: string) => {
    if (start === last) return dateLabel(last);
    if (start.slice(0, 4) !== last.slice(0, 4)) return `${start} to ${last}`;
    return `${dateLabel(start)} to ${dateLabel(last)}`;
  };
  const options: Record<string, string> = { "": label(first) };
  for (const days of [90, 30, 21, 7, 0]) {
    const start = new Date(last);
    start.setUTCDate(start.getUTCDate() - days);
    const iso = start.toISOString().slice(0, 10);
    if (iso > first) options[iso] = label(iso);
  }
  return options;
}

function Rankings({
  stats,
  engine,
  setEngine,
  onCoverage,
}: {
  stats: Stats;
  engine: string;
  setEngine: (engine: string) => void;
  onCoverage: () => void;
}) {
  const [help, setHelp] = useState(false);
  return (
    <section className={`${css.card} ${css.ranks}`}>
      <div className={css.bar}>
        <h2>Visibility by engine</h2>
        <button
          className={css.help}
          aria-label="About the visibility score"
          onClick={() => setHelp(true)}
        >
          <CircleHelp size={17} />
        </button>
      </div>
      <div className={css.rankList}>
        {stats.byEngine.map((row) => (
          <button
            className={css.engine}
            key={row.id}
            onClick={() => setEngine(engine ? "" : row.id)}
            title={
              engine ? "Show all engines" : `Filter by ${engineName(row.id)}`
            }
            aria-pressed={engine === row.id}
          >
            <span className={css.logo}>
              <EngineLogo id={row.id} size={22} />
            </span>
            <span>
              <b>{engineName(row.id)}</b>
              <small>
                {row.answers} answer{row.answers === 1 ? "" : "s"}
                {!LIVE_ENGINES.some((id) => id === row.id) && " · Paused"}
              </small>
            </span>
            <Sparkline engine={row} />
            <strong>{row.visibility}</strong>
            {engine ? <X size={14} /> : <ChevronRight size={14} />}
          </button>
        ))}
      </div>
      <button className={css.footer} onClick={onCoverage}>
        Check engine coverage <ArrowRight size={16} />
      </button>
      {help && (
        <Drawer title="Visibility score" onClose={() => setHelp(false)}>
          <p>
            Each answer scores up to 100 based on brand mentions, position,
            frequency, citations and sentiment. An engine’s score averages its
            answers in the selected period.
          </p>
          <h3>Change in visibility</h3>
          <p>
            The arrow compares the earlier and later halves of the selected
            answers. Each chart point shows the average for one collection date.
            The mix of engines and countries can vary by date.
          </p>
          <h3>Historical answers</h3>
          <p>
            Saved answers still count toward historical scores when an engine is
            paused.
          </p>
        </Drawer>
      )}
    </section>
  );
}

function Breakdown({ runs, stats }: { runs: ScrapeRun[]; stats: Stats }) {
  const countries = new Map<string, ScrapeRun[]>();
  const sentiments = {
    positive: 0,
    neutral: 0,
    negative: 0,
    "not-mentioned": 0,
  };
  for (const run of runs) {
    const code = run.country || "Unspecified";
    const group = countries.get(code);
    if (group) group.push(run);
    else countries.set(code, [run]);
    sentiments[run.sentiment ?? "neutral"]++;
  }
  const markets = Array.from(countries, ([code, rows]) => ({
    code,
    score: avg(rows) ?? 0,
    answers: rows.length,
  })).sort((a, b) => b.score - a.score);
  const labels = {
    positive: "Positive",
    neutral: "Neutral",
    negative: "Negative",
    "not-mentioned": "No mention",
  };
  return (
    <div className={css.grid}>
      <section className={css.card}>
        <div className={css.bar}>
          <h2>Visibility by country</h2>
          <button
            className={css.outline}
            onClick={() => exportTrend(stats.trend)}
          >
            <Download size={15} />
            Export trend CSV
          </button>
        </div>
        {markets.map(({ code, score, answers }) => (
          <div className={css.market} key={code}>
            <span>{COUNTRY_LABELS[code] ?? code}</span>
            <div>
              <i style={{ width: `${score}%` }} />
            </div>
            <small>
              {answers} answer{answers === 1 ? "" : "s"}
            </small>
            <strong>{score}</strong>
          </div>
        ))}
      </section>
      <section className={css.card}>
        <div className={css.bar}>
          <h2>Sentiment</h2>
        </div>
        {(Object.keys(labels) as ScrapeRun["sentiment"][]).map((key) => (
          <div className={css.market} key={key}>
            <span>{labels[key]}</span>
            <div>
              <i
                data-tone={key}
                style={{ width: `${(100 * sentiments[key]) / runs.length}%` }}
              />
            </div>
            <strong>{sentiments[key]}</strong>
          </div>
        ))}
      </section>
    </div>
  );
}

export function VisibilityAnalyticsTab({
  runs,
  brandName,
  onCoverage,
  onStart,
  onFilteredRunsChange,
}: VisibilityAnalyticsTabProps) {
  const [engine, setEngine] = useState("");
  const [country, setCountry] = useState("");
  const [from, setFrom] = useState("");
  const brand = brandName.trim() || "Your brand";
  const options = useMemo(() => {
    const engines: Record<string, string> = { "": "All engines" };
    const countries: Record<string, string> = { "": "All countries" };
    for (const run of runs) {
      engines[run.provider] = engineName(run.provider);
      if (run.country)
        countries[run.country] = COUNTRY_LABELS[run.country] ?? run.country;
    }
    return { engines, countries, dates: dateOptions(runs) };
  }, [runs]);
  const start = options.dates[from] ? from : "";
  const provider = options.engines[engine] ? engine : "";
  const market = options.countries[country] ? country : "";
  const filtered = useMemo(
    () => history(runs, market, provider, start),
    [runs, market, provider, start],
  );
  useEffect(() => {
    onFilteredRunsChange(filtered);
  }, [filtered, onFilteredRunsChange]);
  const stats = useMemo(() => summary(filtered), [filtered]);
  return (
    <div className={css.analytics}>
      <div className={css.title}>
        <div>
          <h1>AI visibility</h1>
          {stats.answers > 0 && (
            <p>
              {brand} appeared in{" "}
              <b>
                {stats.mentions} of {stats.answers}
              </b>{" "}
              answer{stats.answers === 1 ? "" : "s"} across{" "}
              {stats.byEngine.length} engine
              {stats.byEngine.length === 1 ? "" : "s"}.
            </p>
          )}
        </div>
        {runs.length > 0 && (
          <div className={css.filters}>
            <Filter
              label="Engine"
              icon={Layers}
              options={options.engines}
              value={provider}
              onChange={setEngine}
            />
            <Filter
              label="Country"
              icon={Globe}
              options={options.countries}
              value={market}
              onChange={setCountry}
            />
            <Filter
              label="Date range"
              icon={CalendarDays}
              options={options.dates}
              value={start}
              onChange={setFrom}
            />
          </div>
        )}
      </div>
      {stats.answers ? (
        <>
          <div className={css.grid}>
            <Trend stats={stats} />
            <Rankings
              stats={stats}
              engine={provider}
              setEngine={setEngine}
              onCoverage={onCoverage}
            />
          </div>
          <PromptChanges runs={filtered} brand={brand} />
          <Breakdown runs={filtered} stats={stats} />
        </>
      ) : (
        <div className={`${css.card} ${css.blank}`}>
          {runs.length ? (
            <>
              No matching answers.
              <button
                className={css.outline}
                onClick={() => {
                  setEngine("");
                  setCountry("");
                  setFrom("");
                }}
              >
                Clear filters
              </button>
            </>
          ) : (
            <>
              {brandName.trim()?`Run a prompt to see when AI engines mention ${brand}.`:"Set your brand and website to start tracking mentions and citations."}
              <button className={css.outline} onClick={onStart}>{brandName.trim()?"Open prompt hub":"Set up your project"}</button>
              <button className={css.outline} onClick={onCoverage}>
                Check engine coverage
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
