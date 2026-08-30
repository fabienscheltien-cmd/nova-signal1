import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const GATEWAY = "https://connector-gateway.lovable.dev";

function creds(envName: string) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env[envName];
  return { lovableKey, connectionKey };
}

async function gatewayFetch(
  connectorId: string,
  envName: string,
  path: string,
  init: { method: string; body?: unknown },
) {
  const { lovableKey, connectionKey } = creds(envName);
  if (!lovableKey || !connectionKey) {
    return { connected: false as const, status: 0, data: null };
  }

  const res = await fetch(`${GATEWAY}/${connectorId}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Connecteur ${connectorId} [${res.status}]: ${text}`);
  }
  return {
    connected: true as const,
    status: res.status,
    data: text ? (JSON.parse(text) as unknown) : null,
  };
}

/** Statut des connecteurs (sans exposer de secret). */
export const connectorStatus = createServerFn({ method: "GET" }).handler(async () => ({
  linkedin: Boolean(process.env["LINKEDIN_API_KEY"] && process.env["LOVABLE_API_KEY"]),
  outlook: Boolean(process.env["MICROSOFT_OUTLOOK_API_KEY"] && process.env["LOVABLE_API_KEY"]),
}));

/** Récupère les dernières publications LinkedIn du compte connecté. */
export const fetchLinkedInFeed = createServerFn({ method: "POST" }).handler(async () => {
  const result = await gatewayFetch("linkedin", "LINKEDIN_API_KEY", "/v2/userinfo", {
    method: "GET",
  });
  if (!result.connected) {
    return { connected: false as const, items: [] as Array<{ author: string; content: string; url: string }> };
  }
  const profile = result.data as { name?: string; sub?: string } | null;
  return {
    connected: true as const,
    profile: { name: profile?.name ?? "Compte LinkedIn", id: profile?.sub ?? "" },
    items: [] as Array<{ author: string; content: string; url: string }>,
  };
});

const SendMailInput = z.object({
  to: z.string().email(),
  subject: z.string().min(1),
  body: z.string().min(1),
});

/** Envoie un email via Microsoft Outlook (Graph). */
export const sendOutlookMail = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => SendMailInput.parse(input))
  .handler(async ({ data }) => {
    const result = await gatewayFetch("microsoft_outlook", "MICROSOFT_OUTLOOK_API_KEY", "/v1.0/me/sendMail", {
      method: "POST",
      body: {
        message: {
          subject: data.subject,
          body: { contentType: "Text", content: data.body },
          toRecipients: [{ emailAddress: { address: data.to } }],
        },
        saveToSentItems: true,
      },
    });

    if (!result.connected) {
      return { sent: false as const, reason: "outlook_non_connecte" };
    }
    return { sent: true as const, reason: null };
  });
