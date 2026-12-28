"use client";

import { useState } from "react";
import type { PageMonitor } from "@/lib/server/page-monitors";
import { Card, Cost, ErrorLine, asUrl, buttonClass, inputClass, lines, post, useAction } from "./shared";

export function PageAlertsCard({ suggested }: { suggested: string[] }) {
  const [token, setToken] = useState("");
  const [text, setText] = useState("");
  const [monitors, setMonitors] = useState<PageMonitor[] | null>(null);
  const [notice, setNotice] = useState("");
  const { busy, error, run } = useAction();
  const urls = lines(text).map(asUrl);
  const call = <T,>(body: unknown) => post<T>("monitors", body, { "x-monitor-token": token });
  const refresh = async () => setMonitors((await call<{ monitors: PageMonitor[] }>({ action: "list" })).monitors);

  return (
    <Card
      title="Alerts when a cited page changes"
      what="Spicrawl re-reads each page about once a day. Changes show here with the lines that differ. Nobody is notified unless SPICRAWL_WEBHOOK_ID is set on the server."
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <input type="password" aria-label="Monitor token" autoComplete="off" className={`${inputClass} flex-1`} placeholder="SPICRAWL_MONITOR_TOKEN value" value={token} onChange={(e) => setToken(e.target.value)} />
        <button className={buttonClass} disabled={busy || !token} onClick={() => void run(refresh)}>
          Show alerts
        </button>
      </div>
      <textarea aria-label="Pages to watch" className={`${inputClass} h-24 w-full`} placeholder="One page address per line, up to 5" value={text} onChange={(e) => setText(e.target.value)} />
      {suggested.length > 0 && (
        <button className="text-sm underline text-th-text-secondary" onClick={() => setText(suggested.slice(0, 5).join("\n"))}>
          Use the most cited pages
        </button>
      )}
      <Cost>
        1 monitor per page (the free plan holds 5). A new monitor is checked once when created. Each daily check is 1 credit per page and continues until you delete the monitor. Paid plans check a page more often after it changes.
      </Cost>
      <button
        className={buttonClass}
        disabled={busy || !token || urls.length < 1 || urls.length > 5}
        onClick={() =>
          void run(async () => {
            setNotice("");
            const made = await call<{ existing: string[]; errors: string[] }>({ action: "create", urls });
            if (made.existing.length) setNotice(`Already watched: ${made.existing.join(", ")}`);
            await refresh();
            if (made.errors.length) throw new Error(made.errors.join(" "));
            setText("");
          })
        }
      >
        {busy ? "Working…" : `Watch ${urls.length || ""} ${urls.length === 1 ? "page" : "pages"}`}
      </button>
      <ErrorLine error={error} />
      {notice && <p role="status" className="text-sm text-th-text-secondary">{notice}</p>}
      {monitors?.length === 0 && <p className="text-sm text-th-text-secondary">No pages watched yet.</p>}
      {monitors?.map((m) => (
        <div key={m.id} className="rounded-lg border border-th-border bg-th-card-alt p-2.5 text-sm">
          <b className="text-th-text">{m.url}</b>
          <span className="block text-th-text-secondary">
            {m.lastChangedAt
              ? `Changed ${new Date(m.lastChangedAt).toLocaleString()}`
              : m.lastCheckedAt
                ? "No change yet"
                : "Waiting for the first check"}
            {m.problem ? ` · ${m.problem}` : ""}
          </span>
          {m.diff && <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap text-xs text-th-text-muted">{m.diff}</pre>}
          <span className="mt-1 flex gap-4">
            <button className="underline" disabled={busy} onClick={() => void run(async () => { await call({ action: "check", id: m.id }); await refresh(); })}>
              Check now (1 credit)
            </button>
            <button className="underline text-th-danger" disabled={busy} onClick={() => void run(async () => { await call({ action: "delete", id: m.id }); await refresh(); })}>
              Delete
            </button>
          </span>
        </div>
      ))}
    </Card>
  );
}
