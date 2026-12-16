// Filtre des résultats renvoyés par l'IA : citation réelle obligatoire, références légales limitées à la liste vérifiée.
import { ARTICLES } from "./conformite";

export type PointIA = { niveau: "risque" | "verifier"; categorie: string; titre: string; probleme: string; extrait: string; question: string; reference: [string, string] | null };
export const RUBRIQUES_PILOTAGE = ["KPI / indicateurs", "Pénalités", "Niveaux de service (SLA)", "Reporting / revues", "Obligations / livrables", "Garanties / assurances", "Facturation / paiement", "Résiliation / sortie", "Autre"] as const;
export type ElementPilotage = { rubrique: string; libelle: string; detail: string; extrait: string };
export type DatesIA = { date_effet: string | null; date_echeance: string | null; date_renouvellement: string | null; extrait: string | null };
export type ResultatIA = { points: PointIA[]; pilotage: ElementPilotage[]; dates: DatesIA | null; ecartes: number };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const texte = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const objet = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);

export function filtrerResultat(brut: unknown, contrat: string): ResultatIA {
  const racine = objet(brut);
  const source = norm(contrat);
  const retrouve = (e: string) => e.length >= 8 && source.includes(norm(e));
  let ecartes = 0;
  const points: PointIA[] = [];
  for (const p of (Array.isArray(racine["points"]) ? racine["points"] : []).slice(0, 30)) {
    const o = objet(p);
    const extrait = texte(o["extrait"]); const titre = texte(o["titre"]);
    if (!titre || !retrouve(extrait)) { ecartes++; continue; } // sans citation retrouvable : écarté
    const cle = texte(o["reference"]);
    points.push({ niveau: o["niveau"] === "risque" ? "risque" : "verifier", categorie: texte(o["categorie"]) || "Autre", titre, probleme: texte(o["probleme"]),
      extrait, question: texte(o["question"]), reference: Object.hasOwn(ARTICLES, cle) ? ARTICLES[cle]! : null });
  }
  const pilotage: ElementPilotage[] = [];
  for (const p of (Array.isArray(racine["pilotage"]) ? racine["pilotage"] : []).slice(0, 60)) {
    const o = objet(p);
    const extrait = texte(o["extrait"]); const libelle = texte(o["libelle"]);
    if (!libelle || !retrouve(extrait)) { ecartes++; continue; }
    const r = texte(o["rubrique"]);
    pilotage.push({ rubrique: (RUBRIQUES_PILOTAGE as readonly string[]).includes(r) ? r : "Autre", libelle, detail: texte(o["detail"]), extrait });
  }
  const d = objet(racine["dates"]);
  const extraitDates = texte(d["extrait"]);
  const dates: DatesIA | null = retrouve(extraitDates) || iso(d["date_effet"]) || iso(d["date_echeance"])
    ? { date_effet: iso(d["date_effet"]), date_echeance: iso(d["date_echeance"]), date_renouvellement: iso(d["date_renouvellement"]), extrait: retrouve(extraitDates) ? extraitDates : null }
    : null;
  return { points, pilotage, dates, ecartes };
}
