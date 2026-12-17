// Public availability as of 2026-12-18. Sources:
// https://docs.brightdata.com/scrapers.json
// https://docs.brightdata.com/release-notes
// https://github.com/brightdata/answer-engines-country-codes
export const LIVE_ENGINES = ["chatgpt", "gemini", "google_ai"] as const;
export type LiveEngine = (typeof LIVE_ENGINES)[number];

export const PUBLIC_DATASETS = {
  chatgpt: "gd_m7aof0k82r803d5bjm",
  gemini: "gd_mbz66arm2mf9cu856y",
  google_ai: "gd_mcswdt6z2elth3zqr2",
};

export const ENGINE_LABELS = {
  chatgpt: "ChatGPT",
  perplexity: "Perplexity",
  gemini: "Gemini",
  google_ai: "Google AI Mode",
};

export const ENGINE_NOTES = {
  perplexity:
    "Bright Data lists Perplexity as unavailable since November 10, 2026. Saved answers remain available.",
};

export const RETIRED_ENGINES = [
  {
    id: "copilot",
    label: "Microsoft Copilot",
    reason:
      "The original scraper is absent from the catalog. Bing Copilot Search has no country input.",
  },
  {
    id: "grok",
    label: "Grok",
    reason: "Bright Data lists Grok as unavailable since June 14, 2026.",
  },
];

const INACTIVE_ENGINES = [
  ...RETIRED_ENGINES,
  {
    id: "bing_copilot",
    label: "Bing Copilot Search",
    reason:
      "The separate Bing scraper has no country field. Regional checks exclude it.",
  },
];

// ISO country codes from the three provider CSVs, sorted for readable diffs.
const countries: Record<LiveEngine, Set<string>> = {
  chatgpt: new Set(
    `AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BM
     BN BO BQ BR BS BT BW BZ CA CD CF CG CH CI CK CL CM CO CR CV CW CY DE DJ DK
     DM DO DZ EC EE EG ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN
     GP GQ GR GT GU GW GY HN HR HT HU ID IE IL IM IN IS IT JE JM JO JP KE KG KH
     KM KN KR KW KY KZ LA LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML
     MM MN MP MQ MR MT MU MV MW MX MY MZ NC NE NG NI NL NO NP NR NZ OM PA PE PF
     PG PH PK PL PR PT PW QA RE RO RS RW SA SB SC SE SG SI SK SL SM SN SO SR SS
     ST SV SX SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC
     VG VI VN VU WF WS XK YE YT ZA ZM ZW`.split(/\s+/),
  ),
  gemini: new Set(
    `AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL
     BM BN BO BQ BR BS BT BW BZ CA CD CF CG CH CI CK CL CM CO CR CV CW CY CZ DE
     DJ DK DM DO DZ EC EE EG ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL
     GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IS IT JE JM JO
     JP KE KG KH KI KM KN KR KW KY KZ LA LC LI LK LR LS LT LU LV LY MA MC MD ME
     MF MG MH MK ML MM MN MO MP MQ MR MT MU MV MW MX MY MZ NA NC NE NG NI NL NO
     NP NR NZ OM PA PE PF PG PH PK PL PM PR PT PW PY QA RE RO RS RW SA SB SC SE
     SG SH SI SK SL SM SN SO SR SS ST SV SX SZ TC TD TG TH TJ TL TM TN TO TR TT
     TV TW TZ UA UG US UY UZ VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW`.split(
      /\s+/,
    ),
  ),
  google_ai: new Set(
    `AD AE AF AG AI AL AM AN AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ
     BL BM BN BO BQ BR BS BT BV BW BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CV
     CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB
     GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE
     IL IM IN IO IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LI LK LR LS
     LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX
     MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PG PH PK PL PM PN PT PW
     PY QA RE RO RS RW SA SB SC SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SZ
     TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE
     VG VI VN VU WF WS XK YE YT ZA ZM ZW`.split(/\s+/),
  ),
};

export const SUPPORTED_COUNTRIES = [
  ...new Set(LIVE_ENGINES.flatMap((id) => [...countries[id]])),
];

export function skipReason(id: string, country = "US"): string | undefined {
  if (id === "perplexity") return ENGINE_NOTES.perplexity;
  const live = LIVE_ENGINES.find((engine) => engine === id);
  if (!live) {
    return (
      INACTIVE_ENGINES.find((engine) => engine.id === id)?.reason ??
      "Unknown engine."
    );
  }
  const region = country.toUpperCase();
  if (!countries[live].has(region)) {
    return `${ENGINE_LABELS[live]} does not support ${region}.`;
  }
}

/** Preserve explicit opt-outs and never replace a retired engine on a schedule. */
export function restoreEngines(
  selection: unknown,
  legacyProvider: unknown,
  country: string,
): LiveEngine[] {
  const saved = Array.isArray(selection)
    ? selection
    : [legacyProvider === undefined ? "chatgpt" : legacyProvider];
  return [...new Set(saved)].filter(
    (id): id is LiveEngine => typeof id === "string" && !skipReason(id, country),
  );
}

export function engineCoverage(country = "US") {
  const region = country.toUpperCase();
  const engines = LIVE_ENGINES.filter((id) => !skipReason(id, region)).map(
    (id) => ({
      id,
      label: ENGINE_LABELS[id],
      datasetId: PUBLIC_DATASETS[id],
    }),
  );
  const skipped = [...LIVE_ENGINES, "perplexity" as const].flatMap((id) => {
    const reason = skipReason(id, region);
    return reason ? [{ id, label: ENGINE_LABELS[id], reason }] : [];
  });
  return {
    country: region,
    engines,
    skipped: [...skipped, ...INACTIVE_ENGINES],
  };
}
