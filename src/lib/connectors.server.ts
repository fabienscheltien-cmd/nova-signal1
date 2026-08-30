const GATEWAY = "https://connector-gateway.lovable.dev";

export type GatewayResult =
  | { connected: false; ok: false; status: 0; data: null }
  | { connected: true; ok: boolean; status: number; data: unknown };

export async function gatewayFetch(
  connectorId: string,
  envName: string,
  path: string,
  init: { method: string; body?: unknown; headers?: Record<string, string> },
): Promise<GatewayResult> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env[envName];
  if (!lovableKey || !connectionKey) {
    return { connected: false, ok: false, status: 0, data: null };
  }

  const res = await fetch(`${GATEWAY}/${connectorId}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });

  const text = await res.text();
  if (!res.ok) {
    console.error(`Connecteur ${connectorId} [${res.status}]: ${text}`);
  }
  return {
    connected: true,
    ok: res.ok,
    status: res.status,
    data: text ? (JSON.parse(text) as unknown) : null,
  };
}

export type FeedItem = { author: string; content: string; url: string; published_at: string };

type LinkedInPost = {
  id?: string;
  commentary?: string;
  author?: string;
  createdAt?: number;
  publishedAt?: number;
  specificContent?: {
    "com.linkedin.ugc.ShareContent"?: { shareCommentary?: { text?: string } };
  };
  created?: { time?: number };
};

export function mapLinkedInPosts(raw: unknown, authorName: string): FeedItem[] {
  const elements = (raw as { elements?: LinkedInPost[] } | null)?.elements ?? [];
  return elements
    .map((p) => {
      const text =
        p.commentary ??
        p.specificContent?.["com.linkedin.ugc.ShareContent"]?.shareCommentary?.text ??
        "";
      const ts = p.publishedAt ?? p.createdAt ?? p.created?.time;
      return {
        author: authorName,
        content: text.trim(),
        url: p.id ? `https://www.linkedin.com/feed/update/${p.id}` : "",
        published_at: ts ? new Date(ts).toISOString() : new Date().toISOString(),
      };
    })
    .filter((item) => item.content.length > 0);
}
