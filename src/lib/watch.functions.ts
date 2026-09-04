import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const WatchInput = z.object({
  companyName: z.string().min(1),
  domain: z.string().optional().default(""),
});

export type WatchItem = {
  source: string;
  author: string;
  content: string;
  url: string;
  published_at: string;
};

function decode(text: string) {
  return text
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRss(xml: string, source: string, limit: number): WatchItem[] {
  const items: WatchItem[] = [];
  const blocks = xml.split("<item>").slice(1);
  for (const block of blocks.slice(0, limit)) {
    const pick = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
      return m ? decode(m[1] ?? "") : "";
    };
    const title = pick("title");
    if (!title) continue;
    const date = pick("pubDate");
    const parsed = date ? new Date(date) : new Date();
    items.push({
      source,
      author: pick("source") || source,
      content: title,
      url: pick("link"),
      published_at: (Number.isNaN(parsed.getTime()) ? new Date() : parsed).toISOString(),
    });
  }
  return items;
}

async function rss(url: string, source: string, limit: number): Promise<WatchItem[]> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 NovaSignalCRM" } });
    if (!res.ok) return [];
    return parseRss(await res.text(), source, limit);
  } catch {
    return [];
  }
}

/** Veille automatique internet + mentions LinkedIn pour un compte cible. */
export const runCompanyWatch = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => WatchInput.parse(input))
  .handler(async ({ data }): Promise<{ items: WatchItem[] }> => {
    const name = data.companyName.trim();
    const base = "https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=";

    const queries: Array<[string, string]> = [
      [`${base}${encodeURIComponent(`"${name}"`)}`, "web"],
      [`${base}${encodeURIComponent(`"${name}" site:linkedin.com`)}`, "linkedin"],
    ];
    if (data.domain) {
      queries.push([`${base}${encodeURIComponent(`"${name}" OR site:${data.domain}`)}`, "web"]);
    }

    const results = await Promise.all(queries.map(([url, source]) => rss(url, source, 8)));

    const seen = new Set<string>();
    const items: WatchItem[] = [];
    for (const item of results.flat()) {
      const key = (item.url || item.content).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
    items.sort((a, b) => b.published_at.localeCompare(a.published_at));
    return { items: items.slice(0, 12) };
  });
