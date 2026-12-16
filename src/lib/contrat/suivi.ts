// Suivi : situation actuelle des contrats, CA récurrent, jalons « à traiter » et timeline.
import { ajouterJours, ajouterMois, ecartJours, lireDate, type IsoDate } from "./dates";
import { dateLimiteDenonciation, libelleContrat, type Situation } from "./alertes";

export const PERIODES_PAR_AN: Record<string, number> = { mensuel: 12, trimestriel: 4, annuel: 1 };
// Champs qu'un avenant remplace quand il les renseigne (la date d'effet du contrat, elle, est conservée).
export const CHAMPS_AVENANT = ["montant_ht", "periodicite", "devise", "date_echeance", "duree_mois", "reconduction_tacite", "duree_reconduction_mois",
  "preavis_denonciation_jours", "date_limite_denonciation", "indice", "formule", "date_revision", "indice_reference"] as const;
export const LIBELLES_JALONS = { echeance: "Échéance du contrat", revision: "Révision / revalorisation", denonciation: "Date limite de dénonciation" } as const;
export type TypeJalon = keyof typeof LIBELLES_JALONS;

/** Situation actuelle = contrat courant + avenants courants (champs non vides, dans l'ordre). */
export function fusionner(lignes: Situation[]): Situation {
  const base = lignes.find((l) => l.type_document === "contrat") ?? lignes[0]!;
  const sit: Situation = { ...base };
  const avenants = lignes.filter((l) => l !== base && l.type_document === "avenant").sort((a, b) => (a.numero_avenant ?? 0) - (b.numero_avenant ?? 0));
  sit.nb_avenants = avenants.length;
  for (const av of avenants) {
    if (av.date_echeance && !av.date_limite_denonciation) sit.date_limite_denonciation = null; // sera recalculée avec la nouvelle échéance
    for (const champ of CHAMPS_AVENANT) if (av[champ] !== null && av[champ] !== undefined) (sit as Record<string, unknown>)[champ] = av[champ];
  }
  sit.devise = sit.devise || "EUR";
  return sit;
}

/** Regroupe les lignes courantes par clé (client|site|activité) puis fusionne chaque groupe. */
export function situations(lignesCourantes: Situation[]): Situation[] {
  const groupes = new Map<string, Situation[]>();
  for (const l of lignesCourantes) groupes.set(l.cle, [...(groupes.get(l.cle) ?? []), l]);
  return [...groupes.values()].map(fusionner);
}

export function caAnnuel(sit: Pick<Situation, "montant_ht" | "periodicite">) {
  if (sit.montant_ht === null || sit.montant_ht === undefined) return 0;
  return sit.montant_ht * (PERIODES_PAR_AN[sit.periodicite ?? ""] ?? 0);
}

export function dureeEffectiveMois(sit: Pick<Situation, "duree_mois" | "date_effet" | "date_echeance">): number | null {
  if (sit.duree_mois) return Math.trunc(sit.duree_mois);
  const debut = lireDate(sit.date_effet); const fin = lireDate(sit.date_echeance);
  if (debut && fin && fin >= debut) return Math.max(1, Math.round((ecartJours(debut, fin) + 1) / 30.4375));
  return null;
}

/** Montant total sur la durée : mensuel × 12 × nombre d'années (ponctuel : le montant lui-même). */
export function valeurSurDuree(sit: Situation): number | null {
  if (sit.montant_ht === null || sit.montant_ht === undefined) return null;
  if (sit.periodicite === "ponctuel") return sit.montant_ht;
  const duree = dureeEffectiveMois(sit);
  if (duree === null || !PERIODES_PAR_AN[sit.periodicite ?? ""]) return null;
  return (caAnnuel(sit) * duree) / 12;
}

/** En cours ou à venir : pas échu, ou échu mais reconduit tacitement. Le ponctuel est exclu. */
export function estActif(sit: Situation, aujourdhui: IsoDate) {
  if (!PERIODES_PAR_AN[sit.periodicite ?? ""]) return false;
  const fin = lireDate(sit.date_echeance);
  return fin === null || fin >= aujourdhui || Boolean(sit.reconduction_tacite);
}

export const caTotal = (sits: Situation[], aujourdhui: IsoDate) => sits.filter((s) => estActif(s, aujourdhui)).reduce((t, s) => t + caAnnuel(s), 0);

export function caParClient(sits: Situation[], aujourdhui: IsoDate): [string, number][] {
  const total = new Map<string, number>();
  for (const s of sits) if (estActif(s, aujourdhui)) total.set(s.client, (total.get(s.client) ?? 0) + caAnnuel(s));
  return [...total.entries()].sort((a, b) => b[1] - a[1]);
}

/** CA récurrent lissé (annuel / 12) pour chaque mois, à partir du mois en cours. */
export function caMensuel(sits: Situation[], aujourdhui: IsoDate, nbMois = 12): [IsoDate, number][] {
  const premier = `${aujourdhui.slice(0, 7)}-01`;
  return Array.from({ length: nbMois }, (_, i) => {
    const debut = ajouterMois(premier, i);
    const fin = ajouterMois(debut, 1);
    let somme = 0;
    for (const s of sits) {
      if (!PERIODES_PAR_AN[s.periodicite ?? ""]) continue;
      const eff = lireDate(s.date_effet); const ech = lireDate(s.date_echeance);
      if (eff && eff >= fin) continue;
      if (ech && ech < debut && !s.reconduction_tacite) continue;
      somme += caAnnuel(s) / 12;
    }
    return [debut, somme];
  });
}

export type Jalon = { cle: string; type: TypeJalon; date: IsoDate; contrat: string; calculee: boolean; libelle: string; identifiant: string };
const jalon = (cle: string, type: TypeJalon, date: IsoDate, contrat: string, calculee = false): Jalon =>
  ({ cle, type, date, contrat, calculee, libelle: LIBELLES_JALONS[type], identifiant: `${cle}|${type}|${date}` });

export function jalons(sit: Situation): Jalon[] {
  const lib = libelleContrat(sit);
  const sortie: Jalon[] = [];
  const echeance = lireDate(sit.date_echeance); if (echeance) sortie.push(jalon(sit.cle, "echeance", echeance, lib));
  const revision = lireDate(sit.date_revision); if (revision) sortie.push(jalon(sit.cle, "revision", revision, lib));
  const [limite, calculee] = dateLimiteDenonciation(sit); if (limite) sortie.push(jalon(sit.cle, "denonciation", limite, lib, calculee));
  return sortie;
}
export const tousLesJalons = (sits: Situation[]) => sits.flatMap(jalons).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.contrat.localeCompare(b.contrat)));

/** Jalons dépassés ou à moins de `jours` jours, non marqués « traités ». */
export function aTraiter(sits: Situation[], traites: Set<string>, aujourdhui: IsoDate, jours = 30) {
  const limite = ajouterJours(aujourdhui, jours);
  return tousLesJalons(sits).filter((j) => j.date <= limite && !traites.has(j.identifiant));
}
export function timeline(sits: Situation[], aujourdhui: IsoDate, mois: number) {
  const fin = ajouterMois(aujourdhui, mois);
  return tousLesJalons(sits).filter((j) => j.date >= aujourdhui && j.date <= fin);
}
