"use client";

import { useState } from "react";
import type { BrandProfile } from "@/lib/server/brand-profile";
import type { BrandConfig } from "@/components/dashboard/types";
import { Card, Cost, ErrorLine, asUrl, buttonClass, inputClass, post, useAction } from "./shared";

export function BrandProfileCard({
  websites,
  onApply,
}: {
  websites: string[];
  onApply: (patch: Partial<BrandConfig>) => void;
}) {
  const [url, setUrl] = useState("");
  const [profile, setProfile] = useState<BrandProfile | null>(null);
  const [applied, setApplied] = useState(false);
  const { busy, error, run } = useAction();

  return (
    <Card title="Fill in the brand profile" what="Reads the brand name and description from a homepage, ready to copy into Project settings.">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            setApplied(false);
            setProfile(null);
            setProfile(await post<BrandProfile>("brand-profile", { url: asUrl(url) }));
          });
        }}
      >
        <input aria-label="Homepage to read" className={`${inputClass} flex-1`} placeholder="https://example.com" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className={buttonClass} disabled={busy || !url.trim()}>
          {busy ? "Reading…" : "Read homepage"}
        </button>
      </form>
      <Cost>1 Spicrawl brand request, 8 credits.</Cost>
      <ErrorLine error={error} />
      {profile && (
        <div className="space-y-1 rounded-lg border border-th-border bg-th-card-alt p-3 text-sm">
          <p><b>Name:</b> {profile.brandName || "not found"}</p>
          <p><b>Description:</b> {profile.description || "not found"}</p>
          <p><b>Website:</b> {profile.website}</p>
          <button
            className="underline"
            disabled={applied}
            onClick={() => {
              onApply({
                ...(profile.brandName ? { brandName: profile.brandName } : {}),
                ...(profile.description ? { description: profile.description } : {}),
                websites: [...new Set([...websites, profile.website])],
              });
              setApplied(true);
            }}
          >
            {applied ? "Added to Project settings" : "Use in Project settings"}
          </button>
        </div>
      )}
    </Card>
  );
}
