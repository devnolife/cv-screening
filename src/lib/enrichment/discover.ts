import type { SearchResult } from "@/lib/enrichment/search";

export type LinkKind = "linkedin" | "github" | "portfolio" | "other";

export type DiscoveredLink = {
  kind: LinkKind;
  url: string;
  title: string;
  snippet: string;
  confidence: number;
};

export type EnrichmentSubject = {
  name: string;
  location: string;
  headline: string;
};

const MIN_CONFIDENCE = 0.4;
const MAX_LINKS = 5;

export function buildSearchQueries(subject: EnrichmentSubject): string[] {
  const name = subject.name.trim();
  const location = subject.location.split(",")[0]?.trim() ?? "";
  const headline = subject.headline.split("·")[0]?.trim() ?? "";

  return [
    `"${name}" site:linkedin.com/in`,
    `"${name}" site:github.com`,
    [`"${name}"`, headline, location].filter(Boolean).join(" "),
  ];
}

export function classifyUrl(url: string): LinkKind {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "other";
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "other";
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (
    (host === "linkedin.com" || host.endsWith(".linkedin.com")) &&
    (segments[0] === "in" || segments[0] === "pub")
  ) {
    return "linkedin";
  }

  if (host === "github.com" && segments.length === 1) {
    return "github";
  }

  if (
    host === "linkedin.com" ||
    host.endsWith(".linkedin.com") ||
    host === "github.com"
  ) {
    return "other";
  }

  const socialHosts = [
    "facebook.com",
    "instagram.com",
    "twitter.com",
    "x.com",
    "tiktok.com",
    "youtube.com",
    "medium.com",
  ];

  if (socialHosts.some((social) => host === social || host.endsWith(`.${social}`))) {
    return "other";
  }

  return "portfolio";
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3);
}

export function scoreResult(
  subject: EnrichmentSubject,
  result: SearchResult,
): number {
  const nameTokens = [...new Set(tokenize(subject.name))];

  if (nameTokens.length === 0) {
    return 0;
  }

  const haystack = `${result.title} ${result.snippet} ${result.url}`
    .toLowerCase()
    .normalize("NFKD");

  const matched = nameTokens.filter((token) => haystack.includes(token));

  // A single matching token on a multi-token name is too weak to trust.
  if (matched.length < Math.min(2, nameTokens.length)) {
    return 0;
  }

  let confidence = matched.length / nameTokens.length;

  const locationToken = tokenize(subject.location)[0];
  if (locationToken && haystack.includes(locationToken)) {
    confidence += 0.15;
  }

  const headlineTokens = tokenize(subject.headline).slice(0, 3);
  if (headlineTokens.some((token) => haystack.includes(token))) {
    confidence += 0.1;
  }

  return Math.min(1, Math.round(confidence * 100) / 100);
}

export function discoverLinks(
  subject: EnrichmentSubject,
  results: SearchResult[],
): DiscoveredLink[] {
  const byUrl = new Map<string, DiscoveredLink>();

  for (const result of results) {
    const kind = classifyUrl(result.url);
    const confidence = scoreResult(subject, result);

    if (confidence < MIN_CONFIDENCE) {
      continue;
    }

    const key = result.url.replace(/[?#].*$/, "").replace(/\/$/, "");
    const existing = byUrl.get(key);

    if (!existing || existing.confidence < confidence) {
      byUrl.set(key, {
        kind,
        url: result.url,
        title: result.title || result.url,
        snippet: result.snippet,
        confidence,
      });
    }
  }

  const kindPriority: Record<LinkKind, number> = {
    linkedin: 0,
    github: 1,
    portfolio: 2,
    other: 3,
  };

  return [...byUrl.values()]
    .sort(
      (a, b) =>
        b.confidence - a.confidence ||
        kindPriority[a.kind] - kindPriority[b.kind],
    )
    .slice(0, MAX_LINKS);
}

export function parseStoredLinks(value: unknown): DiscoveredLink[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const kinds: LinkKind[] = ["linkedin", "github", "portfolio", "other"];

  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const record = entry as Record<string, unknown>;

    if (
      typeof record.url !== "string" ||
      typeof record.title !== "string" ||
      typeof record.snippet !== "string" ||
      typeof record.confidence !== "number" ||
      typeof record.kind !== "string" ||
      !kinds.some((kind) => kind === record.kind)
    ) {
      return [];
    }

    return [
      {
        kind: record.kind as LinkKind,
        url: record.url,
        title: record.title,
        snippet: record.snippet,
        confidence: record.confidence,
      },
    ];
  });
}
