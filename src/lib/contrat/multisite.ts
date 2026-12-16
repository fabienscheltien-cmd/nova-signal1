// Contrats multi-sites : scission en une ligne par site + activité (jamais de répartition automatique des montants).
import { lireDate, type IsoDate } from "./dates";
import { valider, type Activite, type ContratJSON, type Periodicite } from "./schema";

export const CHAMPS_LIGNE = ["site", "activite", "montant_ht", "periodicite", "date_effet", "date_echeance", "date_limite_denonciation", "date_revision"] as const;
export type LigneScission = {
  site: string | null; activite: string | null; montant_ht: number | string | null; periodicite: string | null;
  date_effet: IsoDate | null; date_echeance: IsoDate | null; date_limite_denonciation: IsoDate | null; date_revision: IsoDate | null; preuve?: string | null;
};

/** Une ligne par site détecté ; les valeurs absentes reprennent celles du contrat global (sauf le montant). */
export function lignesInitiales(c: ContratJSON): LigneScission[] {
  return c.sites_detectes.map((s) => ({
    site: s.site, activite: s.activite ?? c.activite, montant_ht: s.montant_ht, periodicite: s.periodicite ?? c.periodicite,
    date_effet: s.date_effet ?? c.date_effet, date_echeance: s.date_echeance ?? c.date_echeance,
    date_limite_denonciation: s.date_limite_denonciation, date_revision: s.date_revision ?? c.indexation.date_revision, preuve: s.preuve,
  }));
}

const vide = (v: unknown) => v === null || v === undefined || (typeof v === "string" && !v.trim()) || (typeof v === "number" && Number.isNaN(v));

/** Contrat « commun » + lignes → un ContratJSON par ligne. Tout ou rien : la moindre erreur bloque l'enregistrement. */
export function scinder(commun: ContratJSON, lignes: LigneScission[]): { contrats: ContratJSON[]; erreurs: string[] } {
  const erreurs: string[] = [];
  const contrats: ContratJSON[] = [];
  const vus = new Map<string, number>();
  const utiles = lignes.filter((l) => !CHAMPS_LIGNE.every((c) => vide(l[c])));
  if (utiles.length < 2) erreurs.push("Le contrat concerne plusieurs sites : il faut au moins 2 lignes (site + activité).");
  utiles.forEach((ligne, idx) => {
    const i = idx + 1;
    // Le montant global n'est jamais réparti : chaque ligne apporte le sien (ou reste vide).
    const brut: Record<string, unknown> = { ...commun, multi_site: false, sites_detectes: [], montant_ht: null, indexation: { ...commun.indexation }, preuves: { ...commun.preuves } };
    for (const champ of CHAMPS_LIGNE) if (!vide(ligne[champ])) brut[champ] = ligne[champ];
    const echLigne = vide(ligne.date_echeance) ? null : lireDate(ligne.date_echeance);
    if (vide(ligne.date_limite_denonciation) && echLigne && echLigne !== lireDate(commun.date_echeance)) brut["date_limite_denonciation"] = null;
    if (!vide(ligne.preuve)) (brut["preuves"] as Record<string, string>)["ligne"] = String(ligne.preuve);
    if (!vide(ligne.date_revision)) (brut["indexation"] as Record<string, unknown>)["date_revision"] = ligne.date_revision;
    const { donnees, erreurs: errs } = valider(brut);
    if (!donnees) { erreurs.push(...errs.map((e) => `Ligne ${i} : ${e}`)); return; }
    const manquants = ([["site", donnees.site], ["activité", donnees.activite]] as const).filter(([, v]) => !v).map(([n]) => n);
    if (!donnees.client) manquants.unshift("client" as never);
    if (manquants.length) { erreurs.push(`Ligne ${i} : ${manquants.join(", ")} manquant(s).`); return; }
    const cle = `${donnees.client}|${donnees.site}|${donnees.activite}`.toLowerCase();
    if (vus.has(cle)) erreurs.push(`Ligne ${i} : le couple site + activité « ${donnees.site} – ${donnees.activite} » est déjà dans la ligne ${vus.get(cle)}.`);
    vus.set(cle, i);
    contrats.push(donnees);
  });
  return { contrats: erreurs.length ? [] : contrats, erreurs };
}
export type { Activite, Periodicite };
