export type SearchResult = {
  url: string;
  title: string;
  snippet: string;
};

const SEARCH_TIMEOUT_MS = 20_000;
const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 10)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, " ").replace(/\s{2,}/g, " ").trim();
}

function cleanResult(url: string, title: string, snippet: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  return {
    url: parsed.toString(),
    title: stripTags(decodeXmlEntities(title)).slice(0, 160),
    snippet: stripTags(decodeXmlEntities(snippet)).slice(0, 240),
  };
}

/**
 * Keyless fallback provider. Bing exposes search results as RSS; only the
 * result metadata (url, title, snippet) is consumed. Fragile by nature, so
 * callers must treat failures as "no results", never as a hard error.
 */
async function searchBingRss(query: string): Promise<SearchResult[]> {
  const endpoint = new URL("https://www.bing.com/search");
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("format", "rss");
  endpoint.searchParams.set("count", "10");
  endpoint.searchParams.set("setmkt", "id-ID");

  const response = await fetch(endpoint, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Bing RSS responded with status ${response.status}.`);
  }

  const xml = await response.text();
  const results: SearchResult[] = [];

  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const item = match[1];
    const link = item.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim();
    const title = item.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
    const description =
      item.match(/<description>([\s\S]*?)<\/description>/)?.[1] ?? "";

    if (!link) continue;

    const cleaned = cleanResult(link, title, description);
    if (cleaned) {
      results.push(cleaned);
    }
  }

  return results;
}

async function searchFirecrawl(
  query: string,
  apiKey: string,
): Promise<SearchResult[]> {
  const response = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, limit: 8, sources: ["web"] }),
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Firecrawl responded with status ${response.status}.`);
  }

  const payload: unknown = await response.json();
  const web =
    typeof payload === "object" &&
    payload !== null &&
    "data" in payload &&
    typeof payload.data === "object" &&
    payload.data !== null &&
    "web" in payload.data &&
    Array.isArray(payload.data.web)
      ? payload.data.web
      : [];

  const results: SearchResult[] = [];

  for (const entry of web) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.url !== "string") continue;

    const cleaned = cleanResult(
      record.url,
      typeof record.title === "string" ? record.title : "",
      typeof record.description === "string"
        ? record.description
        : typeof record.snippet === "string"
          ? record.snippet
          : "",
    );

    if (cleaned) {
      results.push(cleaned);
    }
  }

  return results;
}

export function activeSearchProvider(): "firecrawl" | "bing-rss" {
  return process.env.FIRECRAWL_API_KEY ? "firecrawl" : "bing-rss";
}

export async function searchWeb(query: string): Promise<SearchResult[]> {
  const apiKey = process.env.FIRECRAWL_API_KEY;

  if (apiKey) {
    return searchFirecrawl(query, apiKey);
  }

  return searchBingRss(query);
}
