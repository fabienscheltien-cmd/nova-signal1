// Filtre des points renvoyés par l'IA : citation réelle obligatoire, références légales limitées à la liste vérifiée.
import { ARTICLES } from "./conformite";

export type PointIA = { niveau: "risque" | "verifier"; categorie: string; titre: string; probleme: string; extrait: string; question: string; reference: [string, string] | null };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function filtrerPoints(brut: unknown, texte: string): { points: PointIA[]; ecartes: number } {
  const liste = Array.isArray((brut as { points?: unknown })?.points) ? ((brut as { points: unknown[] }).points) : [];
  const source = norm(texte);
  const points: PointIA[] = []; let ecartes = 0;
  for (const p of liste.slice(0, 30)) {
    const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
    const extrait = typeof o["extrait"] === "string" ? o["extrait"].trim() : "";
    const titre = typeof o["titre"] === "string" ? o["titre"].trim() : "";
    // Un point sans citation retrouvable dans le contrat est écarté : c'est la protection contre les inventions.
    if (!titre || extrait.length < 8 || !source.includes(norm(extrait))) { ecartes++; continue; }
    const ref = typeof o["reference"] === "string" ? ARTICLES[o["reference"]] ?? null : null;
    points.push({
      niveau: o["niveau"] === "risque" ? "risque" : "verifier", categorie: typeof o["categorie"] === "string" ? o["categorie"].trim() : "Autre", titre,
      probleme: typeof o["probleme"] === "string" ? o["probleme"].trim() : "", extrait, question: typeof o["question"] === "string" ? o["question"].trim() : "", reference: ref,
    });
  }
  return { points, ecartes };
}

