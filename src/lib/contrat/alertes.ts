// Alertes d'un contrat : thèmes, délais, identifiants stables, regroupement pour l'agenda.
import { ajouterJours, ajouterMois, formaterDate, formaterMontant, lireDate, nomBase, normaliser, type IsoDate } from "./dates";

/** « Situation » d'un contrat : contrat + avenants fusionnés (voir suivi.ts). Les clés reprennent le JSON du Projet claude.ai. */
export type Situation = {
  cle: string; client: string; site: string; activite: string;
  type_document: "contrat" | "avenant"; numero_avenant?: number | null;
  montant_ht: number | null; periodicite: string | null; devise: string | null;
  date_effet: IsoDate | null; date_echeance: IsoDate | null; duree_mois: number | null;
  reconduction_tacite: boolean | null; duree_reconduction_mois: number | null;
  preavis_denonciation_jours: number | null; date_limite_denonciation: IsoDate | null;
  indice: string | null; formule: string | null; date_revision: IsoDate | null; indice_reference: string | null;
  groupe_origine: string | null; nb_avenants?: number;
};

export const THEME_FIN = "Fin de contrat";
export const THEME_FIN_TACITE = "Fin de contrat / renouvellement";
export const THEME_REVISION = "Revalorisation";
export const THEME_DENONCIATION = "Dénonciation";
export const DELAIS_FIN = [["fin_6m", 6, "dans 6 mois"], ["fin_3m", 3, "dans 3 mois"]] as const;
export const DELAIS_REVISION = [["revision_3m", 3, "dans 3 mois"], ["revision_1m", 1, "dans 1 mois"]] as const;

export type Alerte = {
  uid: string; cle: string; groupe: string; type: string; date: IsoDate; titre: string; description: string;
  origine: string | null; intitule: string; client: string; siteActivite: string; resume: string;
};

/** Empreinte stable de 20 caractères hexadécimaux (deux hachages 32 bits, sans dépendance). */
function empreinte(texte: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57, h3 = 0x9e3779b9;
  for (let i = 0; i < texte.length; i++) {
    const c = texte.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); h3 = Math.imul(h3 ^ c, 2246822519);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h3 ^ (h3 >>> 13), 3266489909);
  h3 = Math.imul(h3 ^ (h3 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return (hex(h1) + hex(h2) + hex(h3)).slice(0, 20);
}

/** Même contrat + même type d'alerte = même UID, quelle que soit la date (les mises à jour ne dupliquent rien). */
export function uidAlerte(cle: string, typeAlerte: string) {
  return `${empreinte(cle)}-${typeAlerte}@nova-signal.local`;
}

/** [date, calculée ?] : la date du contrat, sinon échéance − préavis si les deux sont connus. */
export function dateLimiteDenonciation(sit: Pick<Situation, "date_limite_denonciation" | "date_echeance" | "preavis_denonciation_jours">): [IsoDate | null, boolean] {
  const declaree = lireDate(sit.date_limite_denonciation);
  if (declaree) return [declaree, false];
  const echeance = lireDate(sit.date_echeance);
  const preavis = sit.preavis_denonciation_jours;
  if (echeance && preavis) return [ajouterJours(echeance, -Number(preavis)), true];
  return [null, false];
}

export const libelleContrat = (sit: Pick<Situation, "client" | "site" | "activite">) => [sit.client, sit.site, sit.activite].filter(Boolean).join(" – ");

export function calculerAlertes(sit: Situation): Alerte[] {
  const groupe = nomBase(sit.client, sit.site, sit.activite);
  const lib = libelleContrat(sit);
  const siteActivite = `${sit.site} – ${sit.activite}`;
  const echeance = lireDate(sit.date_echeance);
  const revision = lireDate(sit.date_revision);
  const [limite, calculee] = dateLimiteDenonciation(sit);
  const contexte = [`Contrat : ${lib}`];
  const resume: string[] = [];
  if (sit.montant_ht !== null && sit.montant_ht !== undefined) {
    const montant = `${formaterMontant(sit.montant_ht, sit.devise)} (${sit.periodicite || "périodicité non précisée"})`;
    contexte.push(`Montant HT : ${montant}`); resume.push(montant);
  }
  if (echeance) { contexte.push(`Échéance : ${formaterDate(echeance)}`); resume.push(`échéance ${formaterDate(echeance)}`); }
  if (limite) contexte.push(`Date limite de dénonciation : ${formaterDate(limite)}${calculee ? " (calculée)" : ""}`);
  if (revision) contexte.push(`Prochaine révision : ${formaterDate(revision)}`);
  const base = contexte.join("\n");
  const alerte = (type: string, quand: IsoDate, theme: string, delai: string): Alerte => {
    const intitule = `${theme} (${delai})`;
    return { uid: uidAlerte(sit.cle, type), cle: sit.cle, groupe, type, date: quand, titre: `${lib} – ${intitule}`, description: base,
      origine: sit.groupe_origine, intitule, client: sit.client, siteActivite, resume: resume.join(", ") };
  };
  const sortie: Alerte[] = [];
  if (echeance) for (const [t, m, d] of DELAIS_FIN) sortie.push(alerte(t, ajouterMois(echeance, -m), sit.reconduction_tacite ? THEME_FIN_TACITE : THEME_FIN, d));
  if (revision) for (const [t, m, d] of DELAIS_REVISION) sortie.push(alerte(t, ajouterMois(revision, -m), THEME_REVISION, d));
  if (limite) {
    sortie.push(alerte("denonciation_1m", ajouterMois(limite, -1), THEME_DENONCIATION, "dans 1 mois"));
    sortie.push(alerte("denonciation_jour", limite, THEME_DENONCIATION, "dernier jour"));
  }
  return sortie;
}

/** Vue « agenda » : un seul événement par (document d'origine, type, date), pour éviter 10 rappels identiques le même jour. */
export function fusionnerAlertes(alertes: Alerte[]): Alerte[] {
  const sortie: Alerte[] = [];
  const groupes = new Map<string, Alerte[]>();
  for (const a of alertes) {
    if (!a.origine) { sortie.push(a); continue; }
    const k = `${a.origine}|${a.type}|${a.date}`;
    groupes.set(k, [...(groupes.get(k) ?? []), a]);
  }
  for (const membres of groupes.values()) {
    if (membres.length === 1) { sortie.push(membres[0]!); continue; }
    membres.sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
    const premier = membres[0]!;
    const lignes = membres.map((m) => `- ${m.siteActivite}${m.resume ? ` : ${m.resume}` : ""}`);
    sortie.push({ ...premier, titre: `${premier.client} (${membres.length} sites) – ${premier.intitule}`,
      description: `${premier.intitule} – ${premier.client}\nContrat commun à ${membres.length} sites (un seul document d'origine).\n\nSites concernés :\n${lignes.join("\n")}`,
      groupe: `${normaliser(premier.client)}_MultiSites_${(premier.origine ?? "").slice(0, 6)}` });
  }
  return sortie.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.uid < b.uid ? -1 : 1));
}
