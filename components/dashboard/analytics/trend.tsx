"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AtSign, Eye, Link2 } from "lucide-react";
import type { summary } from "@/lib/analytics";
import { Delta } from "./controls";
import css from "./analytics.module.css";

type Stats = ReturnType<typeof summary>;
type Point = { x: number; y: number };
const metrics = [
  {
    key: "visibility",
    label: "Visibility",
    title: "Average visibility",
    Icon: Eye,
  },
  { key: "mentions", label: "Mentions", title: "Brand mentions", Icon: AtSign },
  { key: "sources", label: "Sources", title: "Captured sources", Icon: Link2 },
] as const;
type Metric = (typeof metrics)[number]["key"];

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
export function dateLabel(iso: string) {
  return shortDate.format(new Date(iso));
}

// Use the same horizontal tangents for the overview and engine sparklines.
// Each segment stays between the actual scores of the adjacent samples.
function curve(points: Point[]) {
  return points
    .map(({ x, y }, i) => {
      if (!i) return `M${x} ${y}`;
      const prev = points[i - 1];
      const offset = (x - prev.x) * 0.39;
      return `C${prev.x + offset} ${prev.y} ${x - offset} ${y} ${x} ${y}`;
    })
    .join(" ");
}

export function Sparkline({ engine }: { engine: Stats["byEngine"][number] }) {
  const fill = useId();
  const color = {
    chatgpt: "#04ae7d",
    perplexity: "#10a1a4",
    gemini: "#8467ed",
    google_ai: "#4887ed",
    copilot: "#0a84ff",
  }[engine.id];
  const points = engine.trend.map((row, i, all) => ({
    x: all.length === 1 ? 50 : 2 + (i * 96) / (all.length - 1),
    y: 32 - row.visibility * 0.29,
  }));
  const path = curve(points);
  return (
    <svg className={css.spark} viewBox="0 0 100 36" aria-hidden>
      <defs>
        <linearGradient id={fill} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".2" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {points.length === 1 ? (
        <circle cx={50} cy={points[0].y} r={3} fill={color} />
      ) : (
        <>
          <path d={`${path}V36H2Z`} fill={`url(#${fill})`} />
          <path d={path} stroke={color} strokeWidth="2" fill="none" />
        </>
      )}
    </svg>
  );
}

function Plot({ trend, metric }: { trend: Stats["trend"]; metric: Metric }) {
  const plot = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 620, height: 212 });
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(plot.current!);
    return () => observer.disconnect();
  }, []);

  const { width, height } = size;
  const base = height - 32;
  const peak = trend.reduce((max, row) => Math.max(max, row[metric]), 1);
  const top = metric === "visibility" ? 100 : Math.ceil(peak / 4) * 4;
  const step = (width - 62) / Math.max(1, trend.length - 1);
  const points = trend.map((row, i) => ({
    x: trend.length === 1 ? width / 2 : 36 + i * step,
    y: base - (row[metric] / top) * (base - 18),
  }));
  const path = curve(points);
  const last = trend.length - 1;
  const stride = Math.max(1, Math.ceil(55 / step));
  const selected = hover === null ? undefined : trend[hover];

  return (
    <div
      className={css.plot}
      ref={plot}
      onPointerMove={(event) => {
        const x =
          event.clientX - event.currentTarget.getBoundingClientRect().left;
        setHover(Math.min(last, Math.max(0, Math.round((x - 36) / step))));
      }}
      onPointerLeave={() => setHover(null)}
      onFocus={() => setHover(last)}
      onBlur={() => setHover(null)}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          setHover(
            Math.min(
              last,
              Math.max(
                0,
                (hover ?? last) + (event.key === "ArrowLeft" ? -1 : 1),
              ),
            ),
          );
        }
      }}
      tabIndex={0}
      role="group"
      aria-label={`Daily ${metric}. Use arrow keys to read each date.`}
    >
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#14cc99" stopOpacity=".29" />
            <stop offset="1" stopColor="#27d5b5" stopOpacity=".015" />
          </linearGradient>
          <pattern
            id={id + "lines"}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(35)"
          >
            <line
              x2="0"
              y2="6"
              stroke="var(--a)"
              opacity=".16"
              strokeWidth="1.2"
            />
          </pattern>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} transform={`translate(0 ${base - ((base - 18) * i) / 4})`}>
            <text fill="var(--sub)" fontSize="11" y="4">
              {(i * top) / 4}
            </text>
            <path
              d={`M35 0H${width - 20}`}
              stroke="var(--line)"
              strokeDasharray={i ? "3 4" : "0"}
            />
          </g>
        ))}
        {[id, id + "lines"].map((fill) => (
          <path
            key={fill}
            d={`${path}V${base}H${points[0].x}Z`}
            fill={`url(#${fill})`}
          />
        ))}
        <path d={path} stroke="var(--a)" strokeWidth="3" fill="none" />
        {points.map(({ x, y }, i) => {
          const active = i === (selected ? hover : last);
          const label = i === last || (i % stride === 0 && i <= last - stride);
          if (step < 12 && !label && !active) return null;
          return (
            <g key={trend[i].date}>
              {active && (
                <circle cx={x} cy={y} r="10" fill="var(--a)" opacity=".14" />
              )}
              {(active || step >= 12) && (
                <circle
                  cx={x}
                  cy={y}
                  r={active ? 5 : 3.6}
                  fill={active ? "var(--a)" : "var(--card)"}
                  stroke={active ? "var(--card)" : "var(--a)"}
                  strokeWidth="2"
                />
              )}
              {label && (
                <text
                  x={x}
                  y={height - 8}
                  fill="var(--sub)"
                  fontSize="11"
                  textAnchor="middle"
                >
                  {dateLabel(trend[i].date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <span className={css.tip} aria-live="polite">
        {selected &&
          `${selected.date} · ${selected[metric]} · ${selected.answers} answer${selected.answers === 1 ? "" : "s"}`}
      </span>
    </div>
  );
}

export function Trend({ stats }: { stats: Stats }) {
  const [metric, setMetric] = useState<Metric>("visibility");
  const { earlier, recent, trend } = stats;
  const comparison = earlier !== null && recent !== null;
  return (
    <section className={`${css.card} ${css.chart}`} aria-label="Trends">
      <div className={css.metrics}>
        {metrics.map(({ key, label, Icon }) => (
          <button
            key={key}
            aria-pressed={metric === key}
            onClick={() => setMetric(key)}
          >
            <span>
              <Icon size={16} />
              {label}
            </span>
            <span className={css.value}>
              <strong>{stats[key]}</strong>
              {key !== "sources" && (
                <small>/ {key === "visibility" ? 100 : stats.answers}</small>
              )}
              {key === "visibility" && comparison && (
                <Delta value={recent - earlier} />
              )}
            </span>
          </button>
        ))}
      </div>
      <div className={css.legend}>
        <b>{metrics.find((m) => m.key === metric)?.title}</b>
        <span>
          {metric === "visibility" && comparison
            ? `First half ${earlier} · Second half ${recent}`
            : `${trend.length} date${trend.length === 1 ? "" : "s"}`}
        </span>
      </div>
      <Plot trend={trend} metric={metric} />
    </section>
  );
}
