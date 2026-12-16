// Transcription d'un échange vocal (Groq Whisper) puis compte rendu et fiche client (passerelle IA Lovable).
// Le fichier audio n'est PAS conservé : seul le texte transcrit est enregistré.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GROQ = "https://api.groq.com/openai/v1/audio/transcriptions";
const GROQ_MODELE = "whisper-large-v3-turbo";
const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODELE_IA = "google/gemini-3.7-flash";
export const TAILLE_MAX_AUDIO = 25 * 1024 * 1024; // limite du plan gratuit Groq

export const RUBRIQUES = ["personnel", "professionnel", "besoins_projets", "engagements"] as const;
export type Rubrique = (typeof RUBRIQUES)[number];
export type Fiche = Record<Rubrique, string[]>;
export const LIBELLES_RUBRIQUES: Record<Rubrique, string> = {
  personnel: "Personnel", professionnel: "Professionnel", besoins_projets: "Besoins et projets", engagements: "Engagements pris",
};

const Entree = z.object({ contactId: z.string().uuid(), occurredAt: z.string().datetime({ offset: true }) });

async function transcrire(audio: File): Promise<string> {
  const cle = process.env["GROQ_API_KEY"];
  if (!cle) throw new Error("Transcription indisponible : la clé GROQ_API_KEY n'est pas configurée sur le serveur.");
  const corps = new FormData();
  corps.append("file", audio, audio.name || "echange.webm");
  corps.append("model", GROQ_MODELE);
  corps.append("language", "fr");
  corps.append("response_format", "json");
  corps.append("temperature", "0");
  const res = await fetch(GROQ, { method: "POST", headers: { Authorization: `Bearer ${cle}` }, body: corps });
  if (res.status === 429) throw new Error("Limite gratuite de transcription atteinte : réessayez plus tard.");
  if (res.status === 401 || res.status === 403) throw new Error("Clé de transcription refusée : vérifiez GROQ_API_KEY.");
  if (res.status === 413) throw new Error("Fichier trop volumineux pour la transcription (25 Mo maximum).");
  if (!res.ok) throw new Error(`Transcription impossible (erreur ${res.status}).`);
  const json = (await res.json()) as { text?: string };
  const texte = (json.text ?? "").trim();
  if (!texte) throw new Error("Aucune parole détectée dans l'enregistrement.");
  return texte;
}

type Analyse = { resume: string; fiche: Fiche };

async function analyser(transcription: string): Promise<Analyse> {
  const cle = process.env["LOVABLE_API_KEY"];
  if (!cle) throw new Error("Service IA indisponible : clé manquante.");
  const systeme = [
    "Tu analyses la transcription d'un échange commercial (visite ou appel) pour compléter la fiche d'un contact.",
    "Règles : n'invente rien ; ne note que ce qui est dit dans la transcription ; phrases courtes ; en français.",
    "Réponds UNIQUEMENT par un objet JSON de cette forme :",
    '{"resume":"3 à 6 lignes : sujets abordés, décisions, prochaine étape","fiche":{"personnel":[],"professionnel":[],"besoins_projets":[],"engagements":[]}}',
    "personnel = famille, loisirs, centres d'intérêt, préférences ; professionnel = poste, équipe, organisation, parcours ;",
    "besoins_projets = besoins exprimés, projets, budget, calendrier ; engagements = ce que chacun s'est engagé à faire (qui, quoi, quand si dit).",
    "Une rubrique sans information reste une liste vide.",
  ].join("\n");
  const res = await fetch(GATEWAY, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cle}` },
    body: JSON.stringify({ model: MODELE_IA, messages: [{ role: "system", content: systeme }, { role: "user", content: transcription.slice(0, 60000) }] }),
  });
  if (res.status === 429) throw new Error("Limite de requêtes IA atteinte, réessayez dans un instant.");
  if (res.status === 402) throw new Error("Crédits IA épuisés : ajoutez des crédits dans Lovable.");
  if (!res.ok) throw new Error(`Erreur IA (${res.status}).`);
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const brut = (json.choices?.[0]?.message?.content ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try {
    const o = JSON.parse(brut) as { resume?: unknown; fiche?: Record<string, unknown> };
    const liste = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 20) : []);
    return { resume: typeof o.resume === "string" ? o.resume.trim() : "", fiche: Object.fromEntries(RUBRIQUES.map((r) => [r, liste(o.fiche?.[r])])) as Fiche };
  } catch {
    // Mieux vaut garder la transcription que tout perdre si l'IA ne renvoie pas du JSON valide.
    return { resume: "", fiche: { personnel: [], professionnel: [], besoins_projets: [], engagements: [] } };
  }
}

export function fusionnerFiche(ancienne: unknown, nouvelle: Fiche): Fiche {
  const a = (ancienne && typeof ancienne === "object" ? ancienne : {}) as Record<string, unknown>;
  const sortie = {} as Fiche;
  for (const r of RUBRIQUES) {
    const avant = Array.isArray(a[r]) ? (a[r] as unknown[]).map(String) : [];
    const vus = new Set(avant.map((x) => x.toLowerCase()));
    sortie[r] = [...avant, ...nouvelle[r].filter((x) => !vus.has(x.toLowerCase()))].slice(-60);
  }
  return sortie;
}

export const traiterAudio = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error("Requête invalide.");
    const audio = data.get("audio");
    if (!(audio instanceof File) || audio.size === 0) throw new Error("Aucun fichier audio reçu.");
    if (audio.size > TAILLE_MAX_AUDIO) throw new Error("Fichier trop volumineux (25 Mo maximum).");
    const meta = Entree.parse({ contactId: data.get("contactId"), occurredAt: data.get("occurredAt") });
    return { audio, ...meta };
  })
  .handler(async ({ data, context }) => {
    const { data: contact, error } = await context.supabase.from("contacts").select("id,memory").eq("id", data.contactId).maybeSingle();
    if (error || !contact) throw new Error("Contact introuvable ou inaccessible.");
    const transcription = await transcrire(data.audio);
    const analyse = await analyser(transcription);
    const memoire = fusionnerFiche(contact.memory, analyse.fiche);
    const { error: e1 } = await context.supabase.from("contact_interactions").insert({
      contact_id: data.contactId, kind: "audio", occurred_at: data.occurredAt, raw_transcript: transcription,
      summary: analyse.resume || "Résumé indisponible : voir la transcription.", insights: { fiche: analyse.fiche },
    });
    if (e1) throw new Error("Transcription faite, mais l'échange n'a pas pu être enregistré.");
    const { error: e2 } = await context.supabase.from("contacts").update({ memory: memoire }).eq("id", data.contactId);
    if (e2) throw new Error("Échange enregistré, mais la fiche du contact n'a pas pu être mise à jour.");
    return { resume: analyse.resume, resumeDisponible: Boolean(analyse.resume) };
  });
