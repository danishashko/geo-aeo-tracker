"use client";

import { useMemo } from "react";
import type { BrandConfig, Competitor, ScrapeRun } from "@/components/dashboard/types";
import { BrandProfileCard } from "./brand-profile";
import { CitedPagesCard } from "./cited-pages";
import { PageAlertsCard } from "./page-alerts";
import { SiteCheckCard } from "./site-check";

/** Each card is independent: delete one line here and its files to drop it. */
export function SpicrawlTools({
  demoMode,
  brand,
  competitors,
  runs,
  onApplyBrand,
}: {
  demoMode: boolean;
  brand: BrandConfig;
  competitors: Competitor[];
  runs: ScrapeRun[];
  onApplyBrand: (patch: Partial<BrandConfig>) => void;
}) {
  // Sample data must never be sent to a paid request.
  const cited = useMemo(() => {
    if (demoMode) return [];
    const counts = new Map<string, number>();
    for (const url of runs.flatMap((r) => r.sources)) counts.set(url, (counts.get(url) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([url]) => url);
  }, [runs, demoMode]);
  const website = demoMode ? "" : (brand.websites[0] ?? "");
  const brandTerms = demoMode ? "" : [brand.brandName, brand.brandAliases].filter(Boolean).join(", ");
  const competitorTerms = demoMode ? "" : competitors.map((c) => c.name).join(", ");

  return (
    <div className="space-y-4">
      <p className="text-sm text-th-text-secondary">
        These tools make live requests with your Spicrawl key. They read web pages; they do not track AI answers or search results.
        {demoMode && " The other tabs show sample data, and Project settings are not saved."}
      </p>
      <SiteCheckCard website={website} />
      <CitedPagesCard suggested={cited} brandTerms={brandTerms} competitorTerms={competitorTerms} />
      <PageAlertsCard suggested={cited} />
      <BrandProfileCard websites={demoMode ? [] : brand.websites} onApply={onApplyBrand} />
    </div>
  );
}
