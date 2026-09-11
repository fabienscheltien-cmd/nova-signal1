import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3.7-flash";

const ComposeInput = z.object({
  contactName: z.string().default(""),
  contactTitle: z.string().default(""),
  companyName: z.string().default(""),
  news: z.string().default(""),
  goal: z.string().default("obtenir un premier rendez-vous de 20 minutes"),
  tone: z.string().default("commercial"),
  senderName: z.string().default(""),
  offer: z.string().default(""),
  keyPoints: z.string().default(""),
  availability: z.string().default(""),
  reference: z.string().default(""),
  existingBody: z.string().default(""),
  mode: z.enum(["generate", "adjust"]).default("generate"),
});

type ComposeResult = { subject: string; body: string };

function parseResult(text: string, fallbackSubject: string): ComposeResult {
  const match = text.match(/^\s*(?:objet|subject)\s*:\s*(.+)$/im);
  const subject = match ? match[1]!.trim() : fallbackSubject;
  const body = match ? text.replace(match[0], "").trim() : text.trim();
  return { subject, body };
}

async function callGateway(system: string, user: string): Promise<string> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("Service IA indisponible : clé manquante.");

  const res = await fetch(GATEWAY, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (res.status === 429) throw new Error("Limite de requêtes IA atteinte, réessayez dans un instant.");
  if (res.status === 402) throw new Error("Crédits IA épuisés : ajoutez des crédits dans Lovable.");
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Erreur IA [${res.status}]: ${detail}`);
  }

  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return json.choices?.[0]?.message?.content ?? "";
}

export const composeEmail = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => ComposeInput.parse(input))
  .handler(async ({ data }): Promise<ComposeResult> => {
    const system = [
      "Tu es un directeur commercial B2B francophone.",
      "Tu rédiges des emails de prospection courts (max 140 mots), personnalisés, sans jargon ni superlatifs creux.",
      "Structure : accroche liée à l'actualité du prospect, valeur concrète, une seule question de clôture.",
      "Réponds STRICTEMENT au format :",
      "Objet: <objet>",
      "<corps du mail>",
    ].join("\n");

    const context = [
      `Contact : ${data.contactName} ${data.contactTitle ? `(${data.contactTitle})` : ""}`,
      `Entreprise : ${data.companyName}`,
      `Actualité LinkedIn à exploiter : ${data.news || "aucune"}`,
      `Objectif : ${data.goal}`,
      `Ton souhaité : ${data.tone}`,
      data.offer ? `Offre / solution proposée : ${data.offer}` : "",
      data.keyPoints ? `Points clés à intégrer : ${data.keyPoints}` : "",
      data.availability ? `Disponibilités proposées : ${data.availability}` : "",
      data.reference ? `Élément de contexte personnel / relationnel : ${data.reference}` : "",
      data.senderName ? `Signature : ${data.senderName}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const user =
      data.mode === "adjust"
        ? `Réécris ce mail avec un ton "${data.tone}" plus percutant commercialement, en gardant les faits.\n\n${context}\n\nMail actuel :\n${data.existingBody}`
        : `Rédige le mail de prospection.\n\n${context}`;

    const text = await callGateway(system, user);
    return parseResult(text, `Échange rapide — ${data.companyName || data.contactName}`);
  });
