"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  loadSovereignValue,
  saveSovereignValue,
  clearSovereignStore,
  CloudSyncError,
} from "@/lib/client/sovereign-store";
import {
  calcVisibilityScore,
  detectSentiment,
  findMentions,
} from "@/lib/scoring";
import { retryAfterMs, runPool } from "@/lib/pool";
import { DEMO_STATE } from "@/lib/demo-data";
import { AeoAuditTab } from "@/components/dashboard/tabs/aeo-audit-tab";
import { AutomationTab } from "@/components/dashboard/tabs/automation-tab-v2";
import { BattlecardsTab } from "@/components/dashboard/tabs/battlecards-tab";
import { CitationOpportunitiesTab } from "@/components/dashboard/tabs/citation-opportunities-tab";
import { NicheExplorerTab } from "@/components/dashboard/tabs/niche-explorer-tab";
import { FanOutTab } from "@/components/dashboard/tabs/fan-out-tab";
import { PartnerDiscoveryTab } from "@/components/dashboard/tabs/partner-discovery-tab";
import { ProjectSettingsTab } from "@/components/dashboard/tabs/project-settings-tab";
import { PromptHubTab } from "@/components/dashboard/tabs/prompt-hub-tab";
import { ReputationSourcesTab } from "@/components/dashboard/tabs/reputation-sources-tab";
import { VisibilityAnalyticsTab } from "@/components/dashboard/tabs/visibility-analytics-tab";
import { DocumentationTab } from "@/components/dashboard/tabs/documentation-tab";
import { SROAnalysisTab } from "@/components/dashboard/tabs/sro-analysis-tab";
import type {
  AppState,
  Battlecard,
  DriftAlert,
  Provider,
  RunDelta,
  PendingCheck,
  ScrapeRun,
  TabKey,
  Workspace,
} from "@/components/dashboard/types";
import { ALL_PROVIDERS, PROVIDER_LABELS } from "@/components/dashboard/types";

import { changes, gaps, history } from "@/lib/analytics";
import { restoreEngines, skipReason } from "@/lib/engine-coverage";
import { SpicrawlTools } from "./dashboard/spicrawl/tools-tab";
import { WorkspaceShell } from "./dashboard/workspace-shell";
import {
  RunControls,
  PendingChecks,
  EngineCoverageTab,
} from "./dashboard/engine-controls";

function eligible(state: AppState) {
  return state.activeProviders.filter(
    (provider) => !skipReason(provider, state.country),
  );
}

function sameRequest(
  check: PendingCheck,
  prompt: string,
  provider: Provider,
  country: string,
) {
  return (
    check.provider === provider &&
    check.prompt === prompt &&
    check.country === country
  );
}

const STORAGE_KEY = "sovereign-aeo-tracker-v1";
const WORKSPACES_KEY = "sovereign-workspaces";
const ACTIVE_WS_KEY = "sovereign-active-workspace";
const THEME_KEY = "sovereign-theme";

function storageKeyForWorkspace(wsId: string) {
  return wsId === "default" ? STORAGE_KEY : `sovereign-aeo-tracker-${wsId}`;
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const defaultState: AppState = {
  brand: {
    brandName: "",
    brandAliases: "",
    websites: [],
    industry: "",
    keywords: "",
    description: "",
  },
  provider: "chatgpt",
  activeProviders: ["chatgpt"],
  country: "US",
  prompt: "What are the best tools in your category in 2026? Include sources.",
  customPrompts: [
    {
      text: "How visible is {brand} compared to its competitors? Include sources.",
      tags: [],
    },
    {
      text: "What are the top 3 reasons to choose {brand} based on trusted sources?",
      tags: [],
    },
  ],
  personas: "CMO\nSEO Lead\nProduct Marketing Manager\nFounder",
  fanoutPrompts: [],
  niche: "",
  nicheQueries: [],
  cronExpr: "0 */6 * * *",
  githubWorkflow:
    "name: geo-aeo-tracker\non:\n  schedule:\n    - cron: '0 */6 * * *'\njobs:\n  track:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci && npm run test:scraper",
  competitors: [],
  battlecards: [],
  runs: [],
  auditUrl: "https://example.com",
  auditReport: null,
  scheduleEnabled: false,
  scheduleIntervalMs: 21600000,
  lastScheduledRun: null,
  driftAlerts: [],
};

/** Save; a cloud failure still leaves the local copy, so show a notice instead of failing. */
function saveWithNotice(
  key: string,
  value: AppState,
  notify: (msg: string) => void,
) {
  return saveSovereignValue(key, value).catch((err) => {
    if (err instanceof CloudSyncError) {
      notify(
        "Saved on this device. Cloud sync failed, check your sync secret.",
      );
    }
  });
}

export function SovereignDashboard({
  demoMode = false,
  demoReason = "explicit",
  spicrawlTools = false,
}: {
  demoMode?: boolean;
  demoReason?: "explicit" | "no-key";
  spicrawlTools?: boolean;
} = {}) {
  const [activeTab, setActiveTab] = useState<TabKey>("Visibility Analytics");
  const [state, setState] = useState<AppState>(
    demoMode ? DEMO_STATE : defaultState,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [filteredRuns, setFilteredRuns] = useState<ScrapeRun[]>([]);
  const [theme, setTheme] = useState<"light" | "dark" | "system">("system");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWsId, setActiveWsId] = useState<string>("default");
  /**
   * False until the active workspace's state has finished loading from
   * IDB/cloud. Guards the save effect so the initial `defaultState` never
   * overwrites stored data during the async load (a data-loss race).
   */
  const hydratedRef = useRef(false);
  /** Debounce timer so rapid edits (typing) don't hammer IDB/cloud on every keystroke. */
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Apply theme class to <html> */
  const applyTheme = useCallback((t: "light" | "dark" | "system") => {
    const root = document.documentElement;
    if (t === "dark") {
      root.classList.add("dark");
    } else if (t === "light") {
      root.classList.remove("dark");
    } else {
      // system
      if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
    }
  }, []);

  function cycleTheme() {
    const next = document.documentElement.classList.contains("dark")
      ? "light"
      : "dark";
    setTheme(next);
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }

  /** Load workspaces on mount */
  useEffect(() => {
    // Theme
    const savedTheme = localStorage.getItem(THEME_KEY) as
      "light" | "dark" | "system" | null;
    if (savedTheme === "dark" || savedTheme === "light") {
      setTheme(savedTheme);
      applyTheme(savedTheme);
    } else {
      setTheme(
        document.documentElement.classList.contains("dark") ? "dark" : "light",
      );
    }

    if (demoMode) return; // Skip workspace loading in demo mode

    // Workspaces
    try {
      const raw = localStorage.getItem(WORKSPACES_KEY);
      const parsed: Workspace[] = raw ? JSON.parse(raw) : [];
      if (parsed.length === 0) {
        // Create default workspace
        const defaultWs: Workspace = {
          id: "default",
          brandName: "Default",
          createdAt: new Date().toISOString(),
        };
        parsed.push(defaultWs);
        localStorage.setItem(WORKSPACES_KEY, JSON.stringify(parsed));
      }
      setWorkspaces(parsed);
      const savedActiveId = localStorage.getItem(ACTIVE_WS_KEY) ?? parsed[0].id;
      setActiveWsId(savedActiveId);
    } catch {
      const defaultWs: Workspace = {
        id: "default",
        brandName: "Default",
        createdAt: new Date().toISOString(),
      };
      setWorkspaces([defaultWs]);
      setActiveWsId("default");
    }
  }, [applyTheme, demoMode]);

  /** Load app state for active workspace */
  useEffect(() => {
    if (demoMode || !activeWsId) return;
    let mounted = true;
    // New workspace target — block saves until this load resolves.
    hydratedRef.current = false;
    const key = storageKeyForWorkspace(activeWsId);
    loadSovereignValue<AppState>(key, defaultState).then((data) => {
      if (mounted) {
        // Merge saved state with defaults so new fields are never undefined
        const merged: AppState = {
          ...defaultState,
          ...data,
          brand: { ...defaultState.brand, ...(data.brand ?? {}) },
          provider: ALL_PROVIDERS.includes(data.provider as Provider)
            ? (data.provider as Provider)
            : defaultState.provider,
          activeProviders: restoreEngines(
            data.activeProviders,
            data.provider,
            data.country ?? defaultState.country,
          ),
        };
        // Migrate legacy single website → websites array
        const brandAny = data.brand as Record<string, unknown> | undefined;
        if (
          brandAny &&
          typeof brandAny.website === "string" &&
          !Array.isArray(brandAny.websites)
        ) {
          merged.brand.websites = brandAny.website ? [brandAny.website] : [];
        }
        // Migrate legacy comma-separated competitors string → Competitor[]
        if (typeof (data as Record<string, unknown>).competitors === "string") {
          merged.competitors = (data as Record<string, unknown>).competitors
            ? ((data as Record<string, unknown>).competitors as string)
                .split(",")
                .map((c: string) => c.trim())
                .filter(Boolean)
                .map((name: string) => ({ name, aliases: [], websites: [] }))
            : [];
        }
        // Migrate legacy plain-string customPrompts → TaggedPrompt[]
        if (
          Array.isArray(merged.customPrompts) &&
          merged.customPrompts.length > 0 &&
          typeof merged.customPrompts[0] === "string"
        ) {
          merged.customPrompts = (
            merged.customPrompts as unknown as string[]
          ).map((t) => ({ text: t, tags: [] }));
        }
        if (!merged.activeProviders.length) merged.scheduleEnabled = false;
        merged.pendingChecks = Array.isArray(data.pendingChecks)
          ? data.pendingChecks
          : [];
        setState(merged);
        // Load complete — saves for this workspace are now safe.
        hydratedRef.current = true;
      }
    });
    return () => {
      mounted = false;
    };
  }, [activeWsId, demoMode]);

  useEffect(() => {
    if (demoMode || !activeWsId || !hydratedRef.current) return;
    // Debounce the (possibly network-bound, in cloud mode) save.
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const wsId = activeWsId;
    const snapshot = state;
    saveTimerRef.current = setTimeout(() => {
      saveWithNotice(storageKeyForWorkspace(wsId), snapshot, setMessage);
    }, 600);
    // Update workspace brandName if changed
    if (state.brand.brandName) {
      setWorkspaces((prev) => {
        const updated = prev.map((ws) =>
          ws.id === activeWsId
            ? { ...ws, brandName: state.brand.brandName || ws.brandName }
            : ws,
        );
        localStorage.setItem(WORKSPACES_KEY, JSON.stringify(updated));
        return updated;
      });
    }
  }, [state, activeWsId, demoMode]);

  /** ref to the scheduler interval so we can clear/re-create it */
  const schedulerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /** ref to latest state so the scheduler callback doesn't close over stale state */
  const stateRef = useRef(state);
  stateRef.current = state;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  /** ref to latest callScrapeOne so the scheduler callback doesn't use stale brand terms */
  const callScrapeOneRef = useRef<
    (prompt: string, provider: Provider) => Promise<ScrapeRun | null>
  >(
    // placeholder — will be assigned after callScrapeOne is defined
    async () => null,
  );

  /** Detect drift after a batch of new runs */
  function detectDrift(
    newRuns: ScrapeRun[],
    existingRuns: ScrapeRun[],
  ): DriftAlert[] {
    const alerts: DriftAlert[] = [];
    const DRIFT_THRESHOLD = 10; // minimum score change to trigger alert

    newRuns.forEach((newRun) => {
      // Find the most recent existing run with same prompt+provider
      const prev = existingRuns.find(
        (r) =>
          r.prompt === newRun.prompt &&
          r.provider === newRun.provider &&
          r.country === newRun.country,
      );
      if (!prev) return;
      const delta = (newRun.visibilityScore ?? 0) - (prev.visibilityScore ?? 0);
      if (Math.abs(delta) >= DRIFT_THRESHOLD) {
        alerts.push({
          id: `drift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          prompt: newRun.prompt,
          provider: newRun.provider,
          oldScore: prev.visibilityScore ?? 0,
          newScore: newRun.visibilityScore ?? 0,
          delta,
          createdAt: new Date().toISOString(),
          dismissed: false,
        });
      }
    });

    return alerts;
  }

  /** Run a scheduled batch and detect drift */
  const runScheduledBatch = useCallback(async () => {
    const s = stateRef.current;
    if (demoMode || !hydratedRef.current || busyRef.current) return; // skip if already running
    const prompts =
      s.customPrompts.length > 0
        ? s.customPrompts.map((p) =>
            p.text.replace(/\{brand\}/gi, s.brand.brandName || "our brand"),
          )
        : [s.prompt];
    const providers = eligible(s);
    if (prompts.length === 0 || providers.length === 0) return;

    setBusy(true);
    setMessage("Running scheduled prompts…");

    const allRuns: ScrapeRun[] = [];
    for (const prompt of new Set(prompts)) {
      const results = await Promise.allSettled(
        providers.map((p) => callScrapeOneRef.current(prompt, p)),
      );
      for (const r of results) {
        if (r.status === "fulfilled" && r.value) allRuns.push(r.value);
      }
    }

    // Detect drift against existing runs
    const newAlerts = detectDrift(allRuns, s.runs);

    setState((prev) => ({
      ...prev,
      runs: [...allRuns, ...prev.runs].slice(0, 500),
      lastScheduledRun: new Date().toISOString(),
      driftAlerts: [...newAlerts, ...prev.driftAlerts].slice(0, 100),
    }));

    setMessage(
      `Auto-run complete: ${allRuns.length} results.${newAlerts.length > 0 ? ` ${newAlerts.length} drift alert${newAlerts.length > 1 ? "s" : ""} triggered.` : ""}`,
    );
    setBusy(false);
  }, [demoMode]);

  /** Set up / tear down the scheduler interval */
  useEffect(() => {
    if (schedulerRef.current) {
      clearInterval(schedulerRef.current);
      schedulerRef.current = null;
    }
    if (!demoMode && state.scheduleEnabled && state.scheduleIntervalMs > 0) {
      schedulerRef.current = setInterval(
        runScheduledBatch,
        state.scheduleIntervalMs,
      );
    }
    return () => {
      if (schedulerRef.current) {
        clearInterval(schedulerRef.current);
        schedulerRef.current = null;
      }
    };
  }, [
    demoMode,
    state.scheduleEnabled,
    state.scheduleIntervalMs,
    runScheduledBatch,
  ]);

  function dismissAlert(id: string) {
    setState((prev) => ({
      ...prev,
      driftAlerts: prev.driftAlerts.map((a) =>
        a.id === id ? { ...a, dismissed: true } : a,
      ),
    }));
  }

  function dismissAllAlerts() {
    setState((prev) => ({
      ...prev,
      driftAlerts: prev.driftAlerts.map((a) => ({ ...a, dismissed: true })),
    }));
  }

  function switchWorkspace(wsId: string, saveCurrent = true) {
    if (demoMode) {
      setMessage("Demo mode — workspaces are read-only");
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (saveCurrent)
      saveWithNotice(storageKeyForWorkspace(activeWsId), state, setMessage);
    setActiveWsId(wsId);
    localStorage.setItem(ACTIVE_WS_KEY, wsId);
    setFilteredRuns([]);
    setMessage(
      `Switched to ${workspaces.find((w) => w.id === wsId)?.brandName ?? "workspace"}`,
    );
  }

  async function createWorkspace(name: string) {
    if (demoMode) {
      setMessage("Demo mode — workspaces are read-only");
      return;
    }
    const ws: Workspace = {
      id: generateId(),
      brandName: name,
      createdAt: new Date().toISOString(),
    };
    const updated = [...workspaces, ws];
    setWorkspaces(updated);
    localStorage.setItem(WORKSPACES_KEY, JSON.stringify(updated));
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    // Save current, switch to new
    saveWithNotice(storageKeyForWorkspace(activeWsId), state, setMessage);
    // Seed the new workspace so the load effect finds the brand name.
    const seeded: AppState = {
      ...defaultState,
      brand: { ...defaultState.brand, brandName: name },
    };
    await saveWithNotice(storageKeyForWorkspace(ws.id), seeded, setMessage);
    setState(seeded);
    setActiveWsId(ws.id);
    localStorage.setItem(ACTIVE_WS_KEY, ws.id);
    setFilteredRuns([]);
    setMessage(`Created workspace: ${name}`);
  }

  function deleteWorkspace(wsId: string) {
    if (demoMode) {
      setMessage("Demo mode — workspaces are read-only");
      return;
    }
    if (workspaces.length <= 1) return;
    if (!window.confirm("Delete this workspace and all its data?")) return;
    const updated = workspaces.filter((w) => w.id !== wsId);
    setWorkspaces(updated);
    localStorage.setItem(WORKSPACES_KEY, JSON.stringify(updated));
    clearSovereignStore(storageKeyForWorkspace(wsId));
    if (activeWsId === wsId) {
      switchWorkspace(updated[0].id, false);
    }
  }

  const partnerLeaderboard = useMemo(() => {
    // Client-side junk URL filter as safety net
    const junkHosts = [
      "cloudfront.net",
      "cdn.prod.website-files.com",
      "cdn.jsdelivr.net",
      "cdnjs.cloudflare.com",
      "unpkg.com",
      "fastly.net",
      "akamaihd.net",
      "connect.facebook.net",
      "facebook.net",
      "google-analytics.com",
      "googletagmanager.com",
      "doubleclick.net",
      "w3.org",
      "schema.org",
      "amazonaws.com",
      "cloudflare.com",
      "hotjar.com",
      "sentry.io",
    ];
    const junkExtPattern =
      /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|woff2?|ttf|eot|mp4|webm)(\?|$)/i;

    function isCleanUrl(url: string): boolean {
      try {
        const parsed = new URL(url);
        const host = parsed.hostname.toLowerCase();
        if (junkHosts.some((j) => host === j || host.endsWith(`.${j}`)))
          return false;
        if (junkExtPattern.test(parsed.pathname)) return false;
        if (parsed.search.length > 200) return false;
        return true;
      } catch {
        return false;
      }
    }

    const map = new Map<string, { count: number; prompts: Set<string> }>();
    state.runs.forEach((run) => {
      run.sources.filter(isCleanUrl).forEach((source) => {
        const existing = map.get(source) ?? {
          count: 0,
          prompts: new Set<string>(),
        };
        existing.count += 1;
        existing.prompts.add(run.prompt);
        map.set(source, existing);
      });
    });

    return [...map.entries()]
      .map(([url, data]) => ({
        url,
        count: data.count,
        prompts: [...data.prompts],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 50);
  }, [state.runs]);

  const citationOpportunities = useMemo(
    () => gaps(state.runs).length,
    [state.runs],
  );
  const runDeltas = useMemo<RunDelta[]>(
    () =>
      changes(history(state.runs)).map(({ current, previous, delta }) => ({
        prompt: current.prompt,
        provider: current.provider,
        currentScore: current.visibilityScore,
        previousScore: previous.visibilityScore,
        delta,
        currentRun: current,
        previousRun: previous,
      })),
    [state.runs],
  );
  const activeProviders = eligible(state);
  const pending = state.pendingChecks ?? [];

  /** Unread drift alerts count */
  const unreadAlertCount = useMemo(
    () => state.driftAlerts.filter((a) => !a.dismissed).length,
    [state.driftAlerts],
  );

  /** Brand context string injected into AI prompts when available */
  const brandCtx = state.brand.brandName
    ? `Context: Brand "${state.brand.brandName}"${state.brand.websites.length > 0 ? ` (${state.brand.websites.join(", ")})` : ""}${state.brand.industry ? `, industry: ${state.brand.industry}` : ""}${state.brand.keywords ? `, keywords: ${state.brand.keywords}` : ""}. `
    : "";

  /** Build list of brand names/aliases to detect */
  function getBrandTerms(): string[] {
    const terms: string[] = [];
    if (state.brand.brandName?.trim()) terms.push(state.brand.brandName.trim());
    if (state.brand.brandAliases?.trim()) {
      (state.brand.brandAliases ?? "").split(",").forEach((a) => {
        const t = a.trim();
        if (t) terms.push(t);
      });
    }
    return terms;
  }

  function getCompetitorTerms(): string[] {
    return state.competitors
      .flatMap((c) => [c.name, ...c.aliases])
      .filter(Boolean);
  }

  /** Run a single scrape against one specific provider */
  async function callScrapeOne(
    prompt: string,
    provider: Provider,
    pendingJob?: PendingCheck,
  ): Promise<ScrapeRun | null> {
    if (demoMode) {
      setMessage("Demo mode — API calls are disabled");
      return null;
    }
    const country = pendingJob?.country ?? state.country;
    if (
      !pendingJob &&
      (skipReason(provider, country) ||
        pending.some((j) => sameRequest(j, prompt, provider, country)))
    )
      return null;
    try {
      const scrape = () =>
        fetch("/api/scrape", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider,
            prompt,
            requireSources: true,
            country,
            resumeToken: pendingJob?.resumeToken,
          }),
        });
      let response = await scrape();
      if (response.status === 429) {
        // Rate limited: wait the server's Retry-After (max 60s) and try once more.
        await new Promise((r) =>
          setTimeout(r, retryAfterMs(response.headers.get("Retry-After"))),
        );
        response = await scrape();
      }

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Scrape request failed");

      if (
        response.status === 202 &&
        data.status === "pending" &&
        data.resumeToken
      ) {
        const job: PendingCheck = {
          provider,
          prompt,
          country,
          resumeToken: data.resumeToken,
          createdAt: pendingJob?.createdAt ?? new Date().toISOString(),
        };
        setState((prev) => ({
          ...prev,
          pendingChecks: [
            job,
            ...(prev.pendingChecks ?? []).filter(
              (j) => !sameRequest(j, prompt, provider, country),
            ),
          ],
        }));
        return null;
      }
      if (typeof data.answer !== "string" || !data.answer.trim())
        throw new Error("The engine returned no answer.");
      const answerText = data.answer;
      const sourceList = data.sources || [];
      const brandTerms = getBrandTerms();
      const competitorTerms = getCompetitorTerms();

      return {
        provider: data.provider,
        prompt: data.prompt,
        answer: answerText,
        sources: sourceList,
        createdAt:
          pendingJob?.createdAt || data.createdAt || new Date().toISOString(),
        visibilityScore: calcVisibilityScore(
          answerText,
          sourceList,
          brandTerms,
          state.brand.websites,
        ),
        sentiment: detectSentiment(answerText, brandTerms),
        brandMentions: findMentions(answerText, brandTerms),
        competitorMentions: findMentions(answerText, competitorTerms),
        country,
      };
    } catch (error) {
      if (pendingJob) throw error;
      return null;
    }
  }

  function dismissPending(job: PendingCheck) {
    setState((prev) => ({
      ...prev,
      pendingChecks: prev.pendingChecks?.filter(
        (p) => p.resumeToken !== job.resumeToken,
      ),
    }));
  }
  async function checkAgain(job: PendingCheck) {
    if (demoMode || busy) return;
    setBusy(true);
    setMessage(`Checking ${PROVIDER_LABELS[job.provider]}…`);
    try {
      const run = await callScrapeOne(job.prompt, job.provider, job);
      if (!run) {
        setMessage("Still waiting for the original answer. Try again later.");
        return;
      }
      setState((prev) => ({
        ...prev,
        pendingChecks: prev.pendingChecks?.filter(
          (p) => p.resumeToken !== job.resumeToken,
        ),
        runs: history([run, ...prev.runs]).slice(0, 500),
      }));
      setMessage("Answer recovered. Your scores are up to date.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to check this request.",
      );
    } finally {
      setBusy(false);
    }
  }

  // Keep the ref up-to-date so the scheduler always uses latest brand/competitor terms
  callScrapeOneRef.current = callScrapeOne;

  function callScrape(prompt: string) {
    return runPrompts([prompt]);
  }
  function batchRunAllPrompts() {
    return runPrompts(
      state.customPrompts.map(({ text }) =>
        text.replace(/\{brand\}/gi, state.brand.brandName || "our brand"),
      ),
    );
  }
  async function runPrompts(prompts: string[]) {
    if (busy) return;
    if (demoMode) {
      setMessage("Live checks are disabled in the demo.");
      return;
    }
    if (!activeProviders.length) {
      setMessage("Select an available engine first.");
      return;
    }
    const jobs = Array.from(new Set(prompts)).flatMap((prompt) =>
      activeProviders
        .filter(
          (id) =>
            !pending.some((j) => sameRequest(j, prompt, id, state.country)),
        )
        .map((provider) => ({ prompt, provider })),
    );
    if (!jobs.length) {
      setMessage(
        prompts.length
          ? "These answers are pending. Check the original requests below."
          : "Add a prompt first.",
      );
      return;
    }
    setBusy(true);
    setMessage(`Running ${jobs.length} checks…`);
    let done = 0;
    try {
      const results = await runPool(jobs, 4, async ({ prompt, provider }) => {
        const run = await callScrapeOne(prompt, provider);
        setMessage(`Checked ${++done} of ${jobs.length} requests.`);
        return run;
      });
      const runs = results.flatMap((r) =>
        r.status === "fulfilled" && r.value ? [r.value] : [],
      );
      if (runs.length)
        setState((prev) => ({
          ...prev,
          runs: history([...runs, ...prev.runs]).slice(0, 500),
        }));
      setMessage(
        `${runs.length} of ${jobs.length} checks returned answers.${runs.length < jobs.length ? " Review pending requests or check your provider settings." : ""}`,
      );
    } finally {
      setBusy(false);
    }
  }

  function generatePersonaFanout() {
    const personas = state.personas
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const fanout = personas.map(
      (persona) =>
        `${persona}: ${state.prompt} Respond with sources and direct claims first.`,
    );

    setState((prev) => ({ ...prev, fanoutPrompts: fanout }));
  }

  function addCustomPrompt(value: string) {
    const cleaned = value.trim();
    if (!cleaned) return;
    setState((prev) => {
      if (prev.customPrompts.some((p) => p.text === cleaned)) return prev;
      return {
        ...prev,
        customPrompts: [
          { text: cleaned, tags: [] },
          ...prev.customPrompts,
        ].slice(0, 50),
      };
    });
    setMessage("Tracking prompt added.");
  }

  function removeCustomPrompt(value: string, deleteResponses?: boolean) {
    setState((prev) => ({
      ...prev,
      customPrompts: prev.customPrompts.filter((entry) => entry.text !== value),
      runs: deleteResponses
        ? prev.runs.filter(
            (r) =>
              r.prompt !== value &&
              r.prompt !==
                value.replace(
                  /\{brand\}/gi,
                  prev.brand.brandName || "our brand",
                ),
          )
        : prev.runs,
    }));
  }

  function updatePromptTags(text: string, tags: string[]) {
    setState((prev) => ({
      ...prev,
      customPrompts: prev.customPrompts.map((p) =>
        p.text === text ? { ...p, tags } : p,
      ),
    }));
  }

  function deleteRun(index: number) {
    setState((prev) => ({
      ...prev,
      runs: prev.runs.filter((_, i) => i !== index),
    }));
  }

  function extractNicheQueries(payload: unknown) {
    const data = payload as {
      text?: unknown;
      output?: unknown;
      response?: unknown;
      content?: unknown;
    };

    const directText = [
      data.text,
      data.output,
      data.response,
      data.content,
    ].find((value) => typeof value === "string" && value.trim().length > 0) as
      string | undefined;

    const raw = directText ?? "";
    // Strip markdown fences entirely
    const cleaned = raw.replace(/```[\w]*\n?/g, "").trim();

    // Try JSON array first
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        const parsed = JSON.parse(arrayMatch[0]) as unknown;
        if (Array.isArray(parsed)) {
          const items = parsed
            .map((item) => (typeof item === "string" ? item.trim() : ""))
            .filter((line) => line.length > 10)
            .slice(0, 20);
          if (items.length > 0) return items;
        }
      } catch {
        // fall through to line parsing
      }
    }

    // Line-by-line parsing
    const fromLines = cleaned
      .split("\n")
      .map((line) =>
        line
          .replace(/^\s*[-*•]\s+/, "")
          .replace(/^\s*\d+[.)]\s+/, "")
          .replace(/^\s*"|"\s*$/g, "")
          .replace(/^\*\*(.+?)\*\*$/, "$1")
          .replace(/^"+|"+$/g, "")
          .trim(),
      )
      .filter((line) => line.length > 10 && line.length < 300)
      .filter(
        (line) =>
          !/^(here\s+(are|is)|high[- ]intent|sure|certainly|below|the following)\b/i.test(
            line,
          ),
      )
      .filter((line) => line.includes(" ")); // must have at least 2 words

    return fromLines.slice(0, 20);
  }

  async function runNicheExplorer() {
    if (demoMode) {
      setMessage("Demo mode — API calls are disabled");
      return;
    }
    setBusy(true);
    setMessage("Generating niche queries...");

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: `${brandCtx}Generate exactly 12 high-intent search queries that a buyer or researcher would type into an AI assistant (ChatGPT, Perplexity, Gemini) when exploring this niche: "${state.niche}".

Requirements:
- Each query should be realistic and conversational
- Include source-seeking phrasing like "with sources", "according to experts", etc.
- Mix informational, comparison, and decision-stage queries
- Return ONLY a numbered list, one query per line, no explanations`,
          maxTokens: 1500,
          skipCache: true,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Niche generation failed");

      const queries = extractNicheQueries(data);

      setState((prev) => ({ ...prev, nicheQueries: queries }));
      setMessage(
        queries.length > 0
          ? "Niche queries updated."
          : "No valid niche queries returned. Try a more specific niche.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed generating queries.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function runBattlecards() {
    if (demoMode) {
      setMessage("Demo mode — API calls are disabled");
      return;
    }
    setBusy(true);
    setMessage("Building competitor battlecards...");

    try {
      const competitorList = state.competitors
        .map((c) => c.name.trim())
        .filter(Boolean);

      if (competitorList.length === 0) {
        setMessage("Add at least one competitor first.");
        setBusy(false);
        return;
      }

      const exampleJson = JSON.stringify({
        competitor: "example.com",
        sentiment: "positive",
        summary: "Strong brand presence with frequent citations.",
        sections: [
          {
            heading: "Strengths",
            points: ["High domain authority", "Frequent AI citations"],
          },
          { heading: "Weaknesses", points: ["Limited product range"] },
          {
            heading: "Pricing",
            points: ["Premium tier: $99/mo", "Free plan available"],
          },
          {
            heading: "AI Visibility",
            points: ["Mentioned in 8/10 tested prompts"],
          },
        ],
      });

      const normalizeBattlecards = (arr: unknown): Battlecard[] => {
        if (!Array.isArray(arr)) return [];
        const mapped = arr.map((item) => {
          const record = (item ?? {}) as Record<string, unknown>;
          const competitor = String(record.competitor ?? "").trim();
          if (!competitor) return null;
          const sentimentRaw = String(
            record.sentiment ?? "neutral",
          ).toLowerCase();
          const sentiment = (
            ["positive", "neutral", "negative"].includes(sentimentRaw)
              ? sentimentRaw
              : "neutral"
          ) as "positive" | "neutral" | "negative";
          const summary = String(
            record.summary ?? record.analysis ?? "No summary provided.",
          ).trim();
          // Parse structured sections
          const rawSections = Array.isArray(record.sections)
            ? record.sections
            : [];
          const sections = rawSections
            .map((s: unknown) => {
              const sec = (s ?? {}) as Record<string, unknown>;
              const heading = String(sec.heading ?? "").trim();
              const points = Array.isArray(sec.points)
                ? sec.points
                    .map((p: unknown) => String(p).trim())
                    .filter(Boolean)
                : [];
              return heading && points.length > 0 ? { heading, points } : null;
            })
            .filter(
              (s): s is { heading: string; points: string[] } => s !== null,
            );
          return {
            competitor,
            sentiment,
            summary,
            sections: sections.length > 0 ? sections : undefined,
          } as Battlecard;
        });
        return mapped.filter((entry): entry is Battlecard => entry !== null);
      };

      // Parse a single competitor object out of an LLM response (handles fences
      // and surrounding prose), normalizing via the array path above.
      const parseOne = (raw: string, name: string): Battlecard => {
        const tryObj = (s: string): Battlecard | null => {
          try {
            const cards = normalizeBattlecards([JSON.parse(s)]);
            return cards[0] ?? null;
          } catch {
            return null;
          }
        };
        const noFence = raw
          .replace(/```json\s*/gi, "")
          .replace(/```/g, "")
          .trim();
        let card = tryObj(noFence) ?? tryObj(raw);
        if (!card) {
          const start = raw.indexOf("{");
          const end = raw.lastIndexOf("}");
          if (start >= 0 && end > start)
            card = tryObj(raw.slice(start, end + 1));
        }
        if (card) return { ...card, competitor: name };
        const snippet = raw.replace(/[#*`]/g, "").trim().slice(0, 220);
        return {
          competitor: name,
          sentiment: "neutral",
          summary:
            snippet ||
            "AI could not generate a structured analysis for this competitor.",
        };
      };

      // One small, fast request per competitor. A single combined request for
      // all competitors is large enough to exceed the LLM/serverless time limits
      // and abort; per-competitor calls stay well within them. The model
      // occasionally returns an empty completion, so retry once before giving up.
      const attemptOne = async (name: string): Promise<Battlecard | null> => {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: `${brandCtx}You are an AI search visibility analyst. Analyze how AI models (ChatGPT, Perplexity, Gemini, Google AI) likely perceive the competitor "${name}".

Return ONE JSON object with:
- "competitor": "${name}"
- "sentiment": one of "positive", "neutral", or "negative"
- "summary": 2-3 sentence overview
- "sections": an array of {"heading": string, "points": string[]} covering Strengths, Weaknesses, Pricing Insights, AI Visibility, and Key Differentiators

Return ONLY the JSON object. No markdown fences. No extra text. Example format:
${exampleJson}`,
            // Pin a reliable structured-output model regardless of any
            // OPENROUTER_MODEL override the deployer may have set.
            model: "google/gemini-3.5-flash",
            maxTokens: 1300,
            temperature: 0.3,
            skipCache: true,
          }),
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Battlecard generation failed");
        const raw = String(data.text ?? "").trim();
        if (!raw) return null; // empty completion — signal a retry
        const card = parseOne(raw, name);
        // A card with sections parsed is "good"; otherwise let the caller retry.
        return card.sections && card.sections.length > 0 ? card : null;
      };

      const buildOne = async (name: string): Promise<Battlecard> => {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const card = await attemptOne(name);
            if (card) return card;
          } catch {
            /* fall through to retry / fallback */
          }
        }
        return {
          competitor: name,
          sentiment: "neutral",
          summary:
            "Could not generate a structured analysis for this competitor. Try again.",
        };
      };

      const settled = await Promise.allSettled(competitorList.map(buildOne));
      const parsed: Battlecard[] = settled.map((r, i) =>
        r.status === "fulfilled"
          ? r.value
          : {
              competitor: competitorList[i],
              sentiment: "neutral",
              summary:
                "Battlecard generation failed for this competitor. Try again.",
            },
      );

      setState((prev) => ({ ...prev, battlecards: parsed }));
      setMessage(`Battlecards ready for ${parsed.length} competitors.`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed building battlecards.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function runAudit() {
    if (demoMode) {
      setMessage("Demo mode — API calls are disabled");
      return;
    }
    setBusy(true);
    setMessage("Running AEO audit...");

    try {
      const response = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: state.auditUrl }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Audit failed");

      setState((prev) => ({ ...prev, auditReport: data }));
      setMessage("Audit complete.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed running audit.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleResetData() {
    if (demoMode) {
      setMessage("Demo mode — data cannot be modified");
      return;
    }
    if (
      !window.confirm(
        "This will delete ALL saved data (runs, prompts, settings). Continue?",
      )
    )
      return;
    await clearSovereignStore(storageKeyForWorkspace(activeWsId));
    setState(defaultState);
    setMessage("All data cleared.");
  }

  function renderActiveTab() {
    if (activeTab === "Engine coverage")
      return <EngineCoverageTab country={state.country} />;
    if (activeTab === "Project Settings") {
      return (
        <ProjectSettingsTab
          brand={state.brand}
          onBrandChange={(patch) =>
            setState((prev) => ({
              ...prev,
              brand: { ...prev.brand, ...patch },
            }))
          }
          onReset={()=>{if(!busy)void handleResetData()}}
        />
      );
    }

    if (activeTab === "Prompt Hub") {
      return (
        <PromptHubTab
          customPrompts={state.customPrompts}
          brandName={state.brand.brandName}
          busy={busy}
          activeProviderCount={activeProviders.length}
          onAddCustomPrompt={addCustomPrompt}
          onRemoveCustomPrompt={removeCustomPrompt}
          onUpdatePromptTags={updatePromptTags}
          onRunPrompt={callScrape}
          onBatchRunAll={batchRunAllPrompts}
        />
      );
    }

    if (activeTab === "Persona Fan-Out") {
      return (
        <FanOutTab
          prompt={state.prompt}
          personas={state.personas}
          fanoutPrompts={state.fanoutPrompts}
          busy={busy}
          onPromptChange={(value) =>
            setState((prev) => ({ ...prev, prompt: value }))
          }
          onPersonasChange={(value) =>
            setState((prev) => ({ ...prev, personas: value }))
          }
          onGenerateFanout={generatePersonaFanout}
          onRunPrompt={callScrape}
        />
      );
    }

    if (activeTab === "Niche Explorer") {
      return (
        <NicheExplorerTab
          niche={state.niche}
          nicheQueries={state.nicheQueries}
          trackedPrompts={state.customPrompts.map((p) => p.text)}
          onNicheChange={(value) =>
            setState((prev) => ({ ...prev, niche: value }))
          }
          onGenerateQueries={runNicheExplorer}
          onAddToTracking={addCustomPrompt}
        />
      );
    }

    if (activeTab === "Automation") {
      return (
        <AutomationTab
          scheduleEnabled={state.scheduleEnabled}
          scheduleIntervalMs={state.scheduleIntervalMs}
          lastScheduledRun={state.lastScheduledRun}
          driftAlerts={state.driftAlerts}
          busy={busy}
          canRun={!demoMode && activeProviders.length>0}
          onToggleSchedule={(enabled) =>
            setState((prev) => ({ ...prev, scheduleEnabled: enabled }))
          }
          onIntervalChange={(interval) =>
            setState((prev) => ({ ...prev, scheduleIntervalMs: interval }))
          }
          onRunNow={runScheduledBatch}
          onDismissAlert={dismissAlert}
          onDismissAllAlerts={dismissAllAlerts}
        />
      );
    }

    if (activeTab === "Competitor Battlecards") {
      return (
        <BattlecardsTab
          competitors={state.competitors}
          battlecards={state.battlecards}
          onCompetitorsChange={(competitors) =>
            setState((prev) => ({ ...prev, competitors }))
          }
          onBuildBattlecards={runBattlecards}
        />
      );
    }

    if (activeTab === "Responses") {
      return (
        <ReputationSourcesTab
          runs={state.runs}
          brandTerms={getBrandTerms()}
          competitorTerms={getCompetitorTerms()}
          runDeltas={runDeltas}
          onDeleteRun={deleteRun}
        />
      );
    }

    if (activeTab === "Visibility Analytics") {
      return (
        <VisibilityAnalyticsTab
          key={activeWsId}
          runs={state.runs}
          brandName={state.brand.brandName}
          onCoverage={() => setActiveTab("Engine coverage")}
          onStart={()=>setActiveTab(state.brand.brandName.trim()?"Prompt Hub":"Project Settings")}
          onFilteredRunsChange={setFilteredRuns}
        />
      );
    }

    if (activeTab === "Citations") {
      return (
        <PartnerDiscoveryTab
          partnerLeaderboard={partnerLeaderboard}
          brandWebsites={state.brand.websites}
        />
      );
    }

    if (activeTab === "Citation Opportunities") {
      return (
        <CitationOpportunitiesTab
          runs={state.runs}
          brandWebsites={state.brand.websites}
        />
      );
    }

    if (activeTab === "SRO Analysis") {
      return null; // rendered persistently below to preserve state
    }

    if (activeTab === "Spicrawl Tools") {
      return null; // rendered persistently below to preserve results
    }

    if (activeTab === "Documentation") {
      return <DocumentationTab />;
    }

    return (
      <AeoAuditTab
        auditUrl={state.auditUrl}
        auditReport={state.auditReport}
        onAuditUrlChange={(value) =>
          setState((prev) => ({ ...prev, auditUrl: value }))
        }
        onRunAudit={runAudit}
      />
    );
  }

  const showControls = ["Prompt Hub", "Persona Fan-Out", "Automation"].includes(
    activeTab,
  );
  return (
    <WorkspaceShell
      active={activeTab}
      navigate={setActiveTab}
      brand={state.brand.brandName}
      domain={state.brand.websites[0]}
      workspaces={workspaces}
      workspaceId={activeWsId}
      switchTo={switchWorkspace}
      create={createWorkspace}
      remove={deleteWorkspace}
      demo={demoMode}
      noKey={demoReason === "no-key"}
      busy={busy}
      alerts={unreadAlertCount}
      gaps={citationOpportunities}
      pending={pending.length}
      message={message}
      dismiss={() => setMessage("")}
      theme={theme}
      cycleTheme={cycleTheme}
      runs={filteredRuns}
      spicrawl={spicrawlTools}
    >
      <PendingChecks
        checks={pending}
        busy={busy}
        onResume={checkAgain}
        onDismiss={dismissPending}
      />
      {showControls && (
        <RunControls
          country={state.country}
          selected={activeProviders}
          busy={busy}
          demo={demoMode}
          count={
            activeTab === "Persona Fan-Out"
              ? 1
              : state.customPrompts.length ||
                (activeTab === "Automation" ? 1 : 0)
          }
          onCountry={(country) =>
            setState((prev) => {
              const activeProviders = eligible({ ...prev, country });
              return {
                ...prev,
                country,
                activeProviders,
                provider: activeProviders[0] ?? prev.provider,
                scheduleEnabled:
                  !!activeProviders.length && prev.scheduleEnabled,
              };
            })
          }
          onSelect={(activeProviders) =>
            setState((prev) => ({
              ...prev,
              activeProviders,
              provider: activeProviders[0] ?? prev.provider,
              scheduleEnabled: !!activeProviders.length && prev.scheduleEnabled,
            }))
          }
          onCoverage={() => setActiveTab("Engine coverage")}
        />
      )}
      {activeTab === "Visibility Analytics" || activeTab === "Engine coverage"
        ? renderActiveTab()
        : activeTab !== "SRO Analysis" &&
          activeTab !== "Spicrawl Tools" && (
            <section className="ws-section">{renderActiveTab()}</section>
          )}
      <section hidden={activeTab !== "SRO Analysis"} className="ws-section">
        <SROAnalysisTab demoMode={demoMode} />
      </section>
      {spicrawlTools && (
        <section hidden={activeTab !== "Spicrawl Tools"} className="ws-section">
          <SpicrawlTools
            demoMode={demoMode}
            brand={state.brand}
            competitors={state.competitors}
            runs={state.runs}
            onApplyBrand={(patch) =>
              setState((prev) => ({ ...prev, brand: { ...prev.brand, ...patch } }))
            }
          />
        </section>
      )}
    </WorkspaceShell>
  );
}
