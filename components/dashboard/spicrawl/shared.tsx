"use client";

import { useState, type ReactNode } from "react";

export async function post<T>(path: string, body: unknown, headers?: Record<string, string>): Promise<T> {
  const res = await fetch(`/api/spicrawl/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (HTTP ${res.status}).`);
  return data as T;
}

/** Busy and error state for one action. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function Card({ title, what, children }: { title: string; what: string; children: ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border border-th-border bg-th-card p-5 wrap-anywhere">
      <div>
        <h2 className="text-base font-semibold text-th-text">{title}</h2>
        <p className="mt-1 text-sm text-th-text-secondary">{what}</p>
      </div>
      {children}
    </div>
  );
}

/** What the next click spends, shown before it runs. */
export const Cost = ({ children }: { children: ReactNode }) => (
  <p className="text-xs text-th-text-muted">Uses: {children}</p>
);

export const ErrorLine = ({ error }: { error: string }) =>
  error ? (
    <p role="alert" className="rounded-lg bg-th-danger-soft p-2.5 text-sm text-th-danger">
      {error}
    </p>
  ) : null;

export const inputClass = "bd-input min-w-0 rounded-lg p-2.5 text-sm";
export const buttonClass = "bd-btn-primary whitespace-nowrap rounded-lg px-4 py-2.5 text-sm disabled:opacity-50";
export const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
export const list = (text: string) => text.split(",").map((l) => l.trim()).filter(Boolean);
/** "example.com" is accepted as well as a full URL. */
export const asUrl = (text: string) => {
  const t = text.trim();
  return !t || /^https?:\/\//i.test(t) ? t : `https://${t}`;
};
