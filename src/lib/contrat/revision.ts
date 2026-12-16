// Révision de prix : suggestion uniquement, à partir d'un indice saisi à la main. Aucune valeur d'indice n'est inventée.
import { formaterDate, formaterMontant } from "./dates";

/** Lit un nombre seulement si le texte EST un nombre (ex. « 123,45 »). Rien n'est déduit d'un nom d'indice. */
export function extraireNombre(texte: string | null | undefined): number | null {
  if (!texte) return null;
  const s = texte.replace(/[\s  ]/g, "").replace(",", ".");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

/** P = P0 × (part fixe + part variable × I / I0). Sans part fixe : P0 × I / I0. */
export function montantRevise(montant: number, indiceReference: number, indiceNouveau: number, partFixePct = 0) {
  if (indiceReference <= 0 || indiceNouveau <= 0) throw new Error("Les indices doivent être strictement positifs.");
  if (partFixePct < 0 || partFixePct > 100) throw new Error("La part fixe doit être comprise entre 0 et 100 %.");
  const a = partFixePct / 100;
  return Math.round(montant * (a + (1 - a) * (indiceNouveau / indiceReference)) * 100) / 100;
}
export const variationPct = (ancien: number, nouveau: number) => (ancien ? (nouveau / ancien - 1) * 100 : 0);
const virgule = (x: number) => x.toFixed(2).replace(".", ",");

export function modeleCourrier(p: {
  client: string; site: string; activite: string; dateRevision: string | null; indice: string | null; indiceReference: number; indiceNouveau: number;
  ancienMontant: number; nouveauMontant: number; periodicite: string | null; devise: string | null; formule: string | null; partFixePct?: number;
}) {
  const variation = variationPct(p.ancienMontant, p.nouveauMontant);
  const nom = p.indice || "indice contractuel";
  const l = [`Objet : Révision annuelle du prix – ${p.activite} – ${p.site}`, "", "Madame, Monsieur,", "",
    `Conformément à la clause d'indexation de notre contrat (${p.activite}, site ${p.site}), nous vous informons de la révision de nos prix à compter du ${formaterDate(p.dateRevision)}.`, ""];
  if (p.formule) l.push(`Formule contractuelle : ${p.formule}`, "");
  l.push(`- ${nom} de référence : ${virgule(p.indiceReference)}`, `- ${nom} nouveau : ${virgule(p.indiceNouveau)}`);
  if (p.partFixePct) l.push(`- Part fixe retenue : ${virgule(p.partFixePct)} %`);
  l.push(`- Montant HT ${p.periodicite ?? ""} actuel : ${formaterMontant(p.ancienMontant, p.devise)}`.replace("  ", " "),
    `- Nouveau montant HT : ${formaterMontant(p.nouveauMontant, p.devise)} (${variation >= 0 ? "+" : ""}${virgule(variation)} %)`, "",
    "Nous restons à votre disposition pour tout complément d'information.", "", "Cordialement,", "", "[Nom, fonction et société]", `[Client : ${p.client}]`);
  return l.join("\n");
}
