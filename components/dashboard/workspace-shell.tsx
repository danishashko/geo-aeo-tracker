"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Compass,
  Download,
  FileJson,
  Globe,
  LayoutDashboard,
  Lightbulb,
  Link2,
  Menu,
  MessagesSquare,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  ScanSearch,
  Settings2,
  Sun,
  Table2,
  Timer,
  Wrench,
  Trash2,
  Users,
  Utensils,
  X,
  Boxes,
  MessageSquareText,
  Check,
  type LucideIcon,
} from "lucide-react";
import { historyExport } from "@/lib/analytics";
import type { TabKey, Workspace, ScrapeRun } from "./types";
import "./workspace.css";

const items: Record<TabKey, [string, LucideIcon]> = {
  "Visibility Analytics": ["Overview", LayoutDashboard],
  Responses: ["Answers", MessagesSquare],
  Citations: ["Citations", Link2],
  "Citation Opportunities": ["Citation gaps", Lightbulb],
  "Competitor Battlecards": ["Competitors", Boxes],
  "Project Settings": ["Project settings", Settings2],
  "Prompt Hub": ["Prompt hub", MessageSquareText],
  "Persona Fan-Out": ["Persona fan-out", Users],
  "Niche Explorer": ["Niche explorer", Compass],
  "AEO Audit": ["AEO audit", ScanSearch],
  "SRO Analysis": ["SRO analysis", ChartNoAxesCombined],
  Automation: ["Automation", Timer],
  "Engine coverage": ["Engine coverage", Activity],
  Documentation: ["Documentation", BookOpen],
  "Spicrawl Tools": ["Spicrawl tools", Wrench],
};
const groups: [string, TabKey[]][] = [
  [
    "Analytics",
    [
      "Visibility Analytics",
      "Responses",
      "Citations",
      "Citation Opportunities",
      "Competitor Battlecards",
    ],
  ],
  [
    "Research",
    [
      "Prompt Hub",
      "Persona Fan-Out",
      "Niche Explorer",
      "AEO Audit",
      "SRO Analysis",
    ],
  ],
  ["Workspace", ["Engine coverage", "Automation", "Project Settings"]],
];
function Logo() {
  return (
    <div className="ws-brand">
      <svg
        width="31"
        height="31"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 23 17 9l14 1"
          stroke="#4cdeba"
          strokeWidth="5.5"
          strokeLinejoin="round"
        />
        <path d="M4 31 18 17h14L18 31Z" fill="#92ffcb" />
        <path d="M4 14 14 4h8L4 22Z" fill="#39ac98" />
      </svg>
      <div>
        GEO/AEO <span>Tracker</span>
      </div>
    </div>
  );
}
function Waves() {
  return (
    <svg
      className="ws-wave"
      viewBox="0 0 232 180"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: 30 }, (_, i) => (
        <path
          key={i}
          fill="none"
          stroke="#45ebbb"
          strokeWidth=".68"
          opacity={0.08 + i * 0.009}
          d={`M-20 ${32 + 4 * i} C60 ${170 + i * 2} 150 ${-75 + i * 7} 259 ${75 + i * 2}`}
        />
      ))}
    </svg>
  );
}
function csvCell(value: unknown) {
  const cell = String(value ?? "");
  return (
    '"' +
    (/^[\s]*[=+@-]/.test(cell) ? "'" : "") +
    cell.replaceAll('"', '""') +
    '"'
  );
}
function download(runs: ScrapeRun[], brand: string, kind: "csv" | "json") {
  const body =
    kind === "json"
      ? JSON.stringify(historyExport(brand, runs), null, 2)
      : [
          [
            "Date",
            "Engine",
            "Country",
            "Prompt",
            "Visibility score",
            "Sentiment",
            "Brand mentions",
            "Competitor mentions",
            "Source count",
            "Sources",
            "Answer",
          ],
          ...runs.map((r) => [
            r.createdAt,
            r.provider,
            r.country,
            r.prompt,
            r.visibilityScore,
            r.sentiment,
            r.brandMentions.join("; "),
            r.competitorMentions.join("; "),
            r.sources.length,
            r.sources.join("; "),
            r.answer,
          ]),
        ]
          .map((row) => row.map(csvCell).join(","))
          .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([body], {
      type: kind === "json" ? "application/json" : "text/csv;charset=utf-8",
    }),
  );
  link.download = `geo-aeo-${new Date().toISOString().slice(0, 10)}.${kind}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function ExportMenu({ runs, brand }: { runs: ScrapeRun[]; brand: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function dismiss(ev: Event) {
      if (ref.current && !ref.current.contains(ev.target as Node))
        ref.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  if (!runs.length) return null;
  return (
    <details
      ref={ref}
      className="ws-export"
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.open = false;
      }}
    >
      <summary aria-label="Export answers">
        <Download size={16} />
        <span>Export</span>
        <ChevronDown size={14} />
      </summary>
      <div className="ws-fly">
        <small>
          {runs.length} filtered {runs.length === 1 ? "answer" : "answers"}
        </small>
        {(["csv", "json"] as const).map((kind) => (
          <button
            key={kind}
            onClick={() => {
              download(runs, brand, kind);
              if (ref.current) ref.current.open = false;
            }}
          >
            {kind === "csv" ? (
              <>
                <Table2 size={16} />
                Export CSV
              </>
            ) : (
              <>
                <FileJson size={16} />
                JSON for CLI
              </>
            )}
          </button>
        ))}
      </div>
    </details>
  );
}
type ShellProps = {
  active: TabKey;
  navigate: (key: TabKey) => void;
  brand: string;
  domain?: string;
  workspaces: Workspace[];
  workspaceId: string;
  switchTo: (id: string) => void;
  create: (name: string) => void;
  remove: (id: string) => void;
  demo: boolean;
  noKey: boolean;
  busy: boolean;
  alerts: number;
  gaps: number;
  pending: number;
  message: string;
  dismiss: () => void;
  theme: "system" | "light" | "dark";
  cycleTheme: () => void;
  runs: ScrapeRun[];
  spicrawl: boolean;
  children: ReactNode;
};
export function WorkspaceShell(p: ShellProps) {
  const [picker, setPicker] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const aside = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const title = items[p.active][0];
  const overview = p.active === "Visibility Analytics";
  const name =
    p.brand ||
    p.workspaces.find((w) => w.id === p.workspaceId)?.brandName ||
    "My workspace";
  const go = (key: TabKey) => {
    p.navigate(key);
    setPicker(false);
    setMobile(false);
    main.current?.scrollTo(0, 0);
  };
  useEffect(() => {
    const mq = window.matchMedia("(min-width:1161px)");
    function clear() {
      setMobile(false);
    }
    mq.addEventListener("change", clear);
    return () => mq.removeEventListener("change", clear);
  }, []);
  useEffect(() => {
    if (mobile)
      aside.current?.querySelector<HTMLElement>("[aria-current=page]")?.focus();
  }, [mobile]);
  function navItem(key: TabKey) {
    const [label, Icon] = items[key];
    const count =
      key === "Automation"
        ? p.alerts
        : key === "Citation Opportunities"
          ? p.gaps
          : key === "Engine coverage"
            ? p.pending
            : 0;
    return (
      <button
        key={key}
        aria-current={p.active === key ? "page" : undefined}
        onClick={() => go(key)}
      >
        <Icon size={17} />
        {label}
        {count > 0 && <span className="ws-badge">{count}</span>}
      </button>
    );
  }
  const ThemeIcon =
    p.theme === "system" ? Monitor : p.theme === "dark" ? Sun : Moon;
  const project = (
    <>
      <span className="ws-tile">
        {p.demo ? <Utensils size={18} /> : name.slice(0, 2).toUpperCase()}
      </span>
      <span className="min-w-0 truncate">
        {name}
        <small className="block truncate">
          {p.domain?.replace(/^https?:\/\//, "").replace(/\/$/, "") ||
            "Switch workspace"}
        </small>
      </span>
    </>
  );
  return (
    <div
      className={`ws-shell ${collapsed ? "ws-small" : ""} ${mobile ? "ws-open" : ""}`}
      onKeyDown={(ev) => {
        if (ev.key === "Escape") {
          setPicker(false);
          if (mobile) {
            setMobile(false);
            menuButton.current?.focus();
          }
        }
      }}
    >
      {mobile && (
        <button
          aria-label="Close navigation"
          tabIndex={-1}
          className="ws-shade"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        id="workspace-nav"
        ref={aside}
        className="ws-nav"
        aria-label="Tracker navigation"
      >
        <Logo />
        {p.demo ? (
          <div className="ws-project">{project}</div>
        ) : (
          <button
            disabled={p.busy}
            className="ws-project"
            aria-expanded={picker}
            onClick={() => setPicker(!picker)}
          >
            {project}
            <ChevronsUpDown className="ml-auto" size={16} />
          </button>
        )}
        {picker && (
          <div className="ws-picker">
            {p.workspaces.map((ws) => (
              <div className="flex items-center" key={ws.id}>
                <button
                  disabled={p.busy}
                  className="flex-1 min-w-0"
                  onClick={() => {
                    if (ws.id !== p.workspaceId) p.switchTo(ws.id);
                    setPicker(false);
                    setMobile(false);
                  }}
                >
                  <span className="truncate">{ws.brandName}</span>
                  {ws.id === p.workspaceId && <Check size={14} />}
                </button>
                {p.workspaces.length > 1 && (
                  <button
                    disabled={p.busy}
                    aria-label={`Delete ${ws.brandName}`}
                    onClick={() => p.remove(ws.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
            <button
              disabled={p.busy}
              onClick={() => {
                const name = window.prompt("Name the new workspace")?.trim();
                if (name) {
                  p.create(name);
                  setPicker(false);
                  setMobile(false);
                }
              }}
            >
              <Plus size={16} />
              New workspace
            </button>
          </div>
        )}
        <nav>
          {groups.map(([label, keys]) => (
            <div key={label}>
              <p>{label}</p>
              {keys.map(navItem)}
              {label === "Research" && p.spicrawl && navItem("Spicrawl Tools")}
            </div>
          ))}
        </nav>
        <Waves />
        <nav>{navItem("Documentation")}</nav>
        <a
          className="ws-credit"
          href="https://brightdata.com/?utm_source=geo-tracker-os"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Globe size={15} />
          Powered by <b>Bright Data</b>
          <ArrowUpRight size={14} className="ml-auto" />
        </a>
      </aside>
      <div className="ws-surface" inert={mobile}>
        <header className="ws-bar">
          <button
            ref={menuButton}
            aria-label="Toggle navigation"
            aria-controls="workspace-nav"
            className="ws-toggle"
            onClick={() =>
              window.matchMedia("(min-width:1161px)").matches
                ? setCollapsed(!collapsed)
                : setMobile(!mobile)
            }
          >
            <PanelLeft size={18} />
            <Menu size={18} />
          </button>
          <span className="ws-crumb">
            <span className="truncate max-w-48">{name}</span>
            <ChevronRight size={14} />
          </span>
          <span className="truncate">{title}</span>
          <span className="ml-auto" />
          {p.demo && (
            <span
              className="ws-demo"
              title={
                p.noKey
                  ? "Set BRIGHT_DATA_KEY to run live checks. Demo edits are temporary."
                  : "Demo edits are temporary. Live calls are disabled."
              }
            >
              Demo data
            </span>
          )}
          <button
            className="ws-button"
            aria-label={`Theme: ${p.theme}. Change theme`}
            title={`Theme: ${p.theme}`}
            onClick={p.cycleTheme}
          >
            <ThemeIcon size={16} />
          </button>
          {overview && <ExportMenu runs={p.runs} brand={p.brand} />}
        </header>
        <main ref={main} className="ws-main">
          <div className="ws-content">
            {p.message && (
              <div className="ws-status" role="status">
                {p.message}
                {!p.busy && (
                  <button
                    className="ml-auto"
                    onClick={p.dismiss}
                    aria-label="Dismiss message"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            )}
            {!overview && <h1 className="ws-title">{title}</h1>}
            {p.children}
            <footer className="ws-footer">
              {p.demo && (
                <span>
                  {p.noKey
                    ? "Demo data only. Set BRIGHT_DATA_KEY to track live answers."
                    : "Demo data only. Edits are temporary and live requests are off."}
                </span>
              )}
              <a
                href="https://github.com/danishashko/geo-aeo-tracker"
                target="_blank"
                rel="noopener noreferrer"
              >
                Free prompt tracker by Daniel Shashko <ArrowUpRight size={14} />
              </a>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
