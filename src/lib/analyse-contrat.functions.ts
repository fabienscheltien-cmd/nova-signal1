// Analyse approfondie d'un contrat par IA (passerelle IA Lovable). Complète les règles de conformite.ts.
// Garde-fous : chaque point doit citer un extrait RÉEL du contrat (sinon écarté) et ne peut citer comme référence
// légale que les articles de la liste vérifiée (ARTICLES). Indicatif, sans valeur de conseil juridique.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { withMigrationSchema } from "@/lib/migration-schema";
import { ARTICLES } from "@/lib/contrat/conformite";
import { filtrerResultat, RUBRIQUES_PILOTAGE } from "@/lib/contrat/analyse-ia";

export type { PointIA, ElementPilotage, ResultatIA } from "@/lib/contrat/analyse-ia";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODELE = "google/gemini-3.7-flash";
const MAX_TEXTE = 60000;

export const analyserContratIA = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ texte: z.string().min(50).max(MAX_TEXTE * 2), donnees: z.string().max(20000).default("") }))
  .handler(async ({ data, context }) => {
    const { data: ok, error } = await withMigrationSchema(context.supabase).rpc("has_contract_access");
    if (error || ok !== true) throw new Error("Accès aux contrats requis.");
    const cle = process.env["LOVABLE_API_KEY"];
    if (!cle) throw new Error("Service IA indisponible : clé manquante.");
    const texte = data.texte.slice(0, MAX_TEXTE);
    const references = Object.entries(ARTICLES).map(([k, [lib]]) => `- ${k} : ${lib}`).join("\n");
    const systeme = [
      "Tu es un relecteur de contrats commerciaux de droit français. Tu aides à repérer des alertes, incohérences et questions, sans donner de conseil juridique.",
      "Cherche surtout : dates ou durées contradictoires, montants ou périodicités incohérents avec les données extraites, préavis et reconduction ambigus,",
      "indexation sans indice ou date, pénalités ou responsabilité déséquilibrées, clauses d'exclusivité, résiliation unilatérale, renvois à des annexes absentes, parties ou sites mal identifiés.",
      "Règles strictes : n'invente rien ; chaque point DOIT citer en « extrait » une phrase copiée mot pour mot du contrat ; au plus 15 points critiques, les plus importants ;",
      "« reference » : l'une des clés ci-dessous si elle s'applique réellement, sinon null. N'écris jamais un numéro d'article hors de cette liste.",
      references,
      "En plus des points critiques, relève pour le PILOTAGE du contrat : KPI et indicateurs, pénalités (montant, plafond, déclencheur), niveaux de service, délais de paiement,",
      "reporting et revues périodiques, obligations et livrables, garanties et assurances, conditions de résiliation. Rubriques autorisées : " + RUBRIQUES_PILOTAGE.join(" | ") + ".",
      "Relève aussi les dates : début (date d'effet), fin (échéance), et prochaine date de renouvellement/reconduction si le contrat se reconduit. Format AAAA-MM-JJ, null si absent ou ambigu.",
      'Réponds UNIQUEMENT par du JSON : {"points":[{"niveau":"risque|verifier","categorie":"Dates|Montant|Préavis|Indexation|Responsabilité|Résiliation|Équilibre|Parties|Autre","titre":"…","probleme":"…","extrait":"phrase exacte du contrat","question":"question à poser ou vérification à faire","reference":"clé ou null"}],"pilotage":[{"rubrique":"…","libelle":"…","detail":"valeur chiffrée ou règle","extrait":"phrase exacte du contrat"}],"dates":{"date_effet":null,"date_echeance":null,"date_renouvellement":null,"extrait":"phrase exacte"}}',
    ].join("\n");
    const utilisateur = `Données extraites (à confronter au texte) :\n${data.donnees || "(aucune)"}\n\nTexte du contrat :\n${texte}`;
    const res = await fetch(GATEWAY, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cle}` },
      body: JSON.stringify({ model: MODELE, messages: [{ role: "system", content: systeme }, { role: "user", content: utilisateur }] }),
    });
    if (res.status === 429) throw new Error("Limite de requêtes IA atteinte, réessayez dans un instant.");
    if (res.status === 402) throw new Error("Crédits IA épuisés : ajoutez des crédits dans Lovable.");
    if (!res.ok) throw new Error(`Erreur IA (${res.status}).`);
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const contenu = (json.choices?.[0]?.message?.content ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    let brut: unknown;
    try { brut = JSON.parse(contenu); } catch { throw new Error("L'IA n'a pas renvoyé un résultat exploitable : relancez l'analyse."); }
    return { ...filtrerResultat(brut, texte), tronque: data.texte.length > MAX_TEXTE };
  });

/** Lecture d'un PDF : le texte est extrait par la passerelle IA (pas de dépendance PDF dans l'application). Non conservé. */
export const lirePdf = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error("Requête invalide.");
    const pdf = data.get("pdf");
    if (!(pdf instanceof File) || pdf.size === 0) throw new Error("Aucun PDF reçu.");
    if (pdf.size > 15 * 1024 * 1024) throw new Error("PDF trop volumineux (15 Mo maximum).");
    return { pdf };
  })
  .handler(async ({ data, context }) => {
    const { data: ok, error } = await withMigrationSchema(context.supabase).rpc("has_contract_access");
    if (error || ok !== true) throw new Error("Accès aux contrats requis.");
    const cle = process.env["LOVABLE_API_KEY"];
    if (!cle) throw new Error("Service IA indisponible : clé manquante.");
    const octets = new Uint8Array(await data.pdf.arrayBuffer());
    let binaire = ""; for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
    const res = await fetch(GATEWAY, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cle}` },
      body: JSON.stringify({ model: MODELE, messages: [{ role: "user", content: [
        { type: "text", text: "Transcris fidèlement et intégralement le texte de ce contrat, dans l'ordre, sans résumé, sans commentaire, sans rien ajouter. Conserve les numéros d'articles, les montants et les dates tels quels." },
        { type: "file", file: { filename: data.pdf.name || "contrat.pdf", file_data: `data:application/pdf;base64,${btoa(binaire)}` } },
      ] }] }),
    });
    if (res.status === 429) throw new Error("Limite de requêtes IA atteinte, réessayez dans un instant.");
    if (res.status === 402) throw new Error("Crédits IA épuisés : ajoutez des crédits dans Lovable.");
    if (!res.ok) throw new Error("Lecture du PDF impossible par le service IA : enregistrez le contrat en .docx ou collez le JSON d'analyse.");
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const texte = (json.choices?.[0]?.message?.content ?? "").trim();
    if (texte.length < 100) throw new Error("Aucun texte exploitable dans ce PDF (scan sans texte ?) : essayez le .docx.");
    return { texte };
  });
