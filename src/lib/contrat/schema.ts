// Schéma JSON attendu (version_schema = 1) : validation tolérante, messages d'erreur en français.
// Le JSON vient du Projet claude.ai « analyste contrats » : l'application n'appelle aucune IA.
import { lireDate, sansAccents, type IsoDate } from "./dates";

export const VERSION_SCHEMA = 1;
export const ACTIVITES = ["Accueil", "Conciergerie", "Hospitalité"] as const;
export const TYPES_DOCUMENT = ["contrat", "avenant"] as const;
export const PERIODICITES = ["mensuel", "trimestriel", "annuel", "ponctuel"] as const;
export type Activite = (typeof ACTIVITES)[number];
export type TypeDocument = (typeof TYPES_DOCUMENT)[number];
export type Periodicite = (typeof PERIODICITES)[number];

export type SiteDetecte = {
  site: string | null; activite: Activite | null; montant_ht: number | null; periodicite: Periodicite | null;
  date_effet: IsoDate | null; date_echeance: IsoDate | null; date_limite_denonciation: IsoDate | null; date_revision: IsoDate | null; preuve: string | null;
};
export type Indexation = { indice: string | null; formule: string | null; date_revision: IsoDate | null; indice_reference: string | null };
export type ContratJSON = {
  version_schema: number; client: string | null; site: string | null; activite: Activite | null; multi_site: boolean | null;
  sites_detectes: SiteDetecte[]; type_document: TypeDocument | null; numero_avenant: number | null; contrat_parent: string | null;
  montant_ht: number | null; periodicite: Periodicite | null; devise: string | null; date_effet: IsoDate | null; date_echeance: IsoDate | null;
  duree_mois: number | null; reconduction_tacite: boolean | null; duree_reconduction_mois: number | null; preavis_denonciation_jours: number | null;
  date_limite_denonciation: IsoDate | null; indexation: Indexation; preuves: Record<string, string>; points_a_verifier: string[];
};

const LIBELLES: Record<string, string> = {
  version_schema: "Version du schéma", client: "Client", site: "Site", activite: "Activité", multi_site: "Contrat multi-site",
  sites_detectes: "Sites détectés", type_document: "Type de document", numero_avenant: "Numéro d'avenant", contrat_parent: "Contrat parent",
  montant_ht: "Montant HT", periodicite: "Périodicité", devise: "Devise", date_effet: "Date d'effet", date_echeance: "Date d'échéance",
  duree_mois: "Durée (mois)", reconduction_tacite: "Reconduction tacite", duree_reconduction_mois: "Durée de reconduction (mois)",
  preavis_denonciation_jours: "Préavis de dénonciation (jours)", date_limite_denonciation: "Date limite de dénonciation", indexation: "Indexation",
  "indexation.indice": "Indice (indexation)", "indexation.formule": "Formule (indexation)", "indexation.date_revision": "Date de révision (indexation)",
  "indexation.indice_reference": "Indice de référence (indexation)", preuves: "Preuves", points_a_verifier: "Points à vérifier",
};

class Refus extends Error {}

function texte(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) v = v.map(String).join(" | ");
  if (typeof v === "object") throw new Refus("doit être un texte");
  const s = String(v).trim();
  return s || null;
}
function nombre(v: unknown, entier: boolean): number | null {
  if (v === null || v === undefined) return null;
  let n: number;
  if (typeof v === "number") n = v;
  else if (typeof v === "string") {
    const s = v.replace(/[\s  €]/g, "").replace(",", ".");
    if (!s) return null;
    n = /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  } else n = NaN;
  if (!Number.isFinite(n)) throw new Refus(entier ? "doit être un nombre entier" : "doit être un nombre (exemple : 1250.50)");
  if (entier && !Number.isInteger(n)) throw new Refus("doit être un nombre entier (sans décimales)");
  return n;
}
function booleen(v: unknown): boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = sansAccents(v).trim().toLowerCase();
    if (["oui", "o", "true"].includes(s)) return true;
    if (["non", "n", "false"].includes(s)) return false;
    if (["", "null", "none"].includes(s)) return null;
  }
  throw new Refus("doit être vrai ou faux (true/false, oui/non)");
}
function date(v: unknown): IsoDate | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new Refus("doit être une date au format AAAA-MM-JJ (exemple : 2026-03-31)");
  const s = v.trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Refus("doit être une date au format AAAA-MM-JJ (exemple : 2026-03-31)");
  const d = lireDate(s);
  if (!d) throw new Refus("n'est pas une date qui existe dans le calendrier");
  return d;
}
function choix<T extends string>(v: unknown, valeurs: readonly T[]): T | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new Refus(`valeur « ${String(v)} » non reconnue (valeurs possibles : ${valeurs.join(", ")})`);
  const s = v.trim();
  if (!s) return null;
  const trouve = valeurs.find((x) => sansAccents(x).toLowerCase() === sansAccents(s).toLowerCase());
  if (!trouve) throw new Refus(`valeur « ${s} » non reconnue (valeurs possibles : ${valeurs.join(", ")})`);
  return trouve;
}
const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function valider(brut: unknown): { donnees: ContratJSON | null; erreurs: string[] } {
  const erreurs: string[] = [];
  if (!estObjet(brut)) return { donnees: null, erreurs: ["« JSON » : doit être un bloc { ... }."] };
  const lire = <T,>(cle: string, f: (v: unknown) => T, source: Record<string, unknown> = brut, prefixe = ""): T | null => {
    try { return f(source[cle]); } catch (e) {
      if (e instanceof Refus) { const loc = `${prefixe}${cle}`; erreurs.push(`« ${LIBELLES[loc] ?? loc} » : ${e.message}.`); return null; }
      throw e;
    }
  };
  const versionBrute = brut["version_schema"];
  const version = lire("version_schema", (v) => (v === null || v === undefined ? VERSION_SCHEMA : nombre(v, true) ?? VERSION_SCHEMA));
  const sitesBruts = brut["sites_detectes"];
  const sites: SiteDetecte[] = [];
  if (sitesBruts !== null && sitesBruts !== undefined) {
    if (!Array.isArray(sitesBruts)) erreurs.push("« Sites détectés » : doit être une liste [ ... ].");
    else sitesBruts.forEach((s, i) => {
      const o: Record<string, unknown> = typeof s === "string" ? { site: s } : estObjet(s) ? s : {};
      const p = `sites_detectes.${i}.`;
      const l = <T,>(c: string, f: (v: unknown) => T) => lire(c, f, o, p);
      sites.push({ site: l("site", texte), activite: l("activite", (v) => choix(v, ACTIVITES)), montant_ht: l("montant_ht", (v) => nombre(v, false)),
        periodicite: l("periodicite", (v) => choix(v, PERIODICITES)), date_effet: l("date_effet", date), date_echeance: l("date_echeance", date),
        date_limite_denonciation: l("date_limite_denonciation", date), date_revision: l("date_revision", date), preuve: l("preuve", texte) });
    });
  }
  const idxBrut = brut["indexation"];
  const idxSource = estObjet(idxBrut) ? idxBrut : {};
  if (idxBrut !== null && idxBrut !== undefined && !estObjet(idxBrut)) erreurs.push("« Indexation » : doit être un bloc { ... }.");
  const idx: Indexation = {
    indice: lire("indice", texte, idxSource, "indexation."), formule: lire("formule", texte, idxSource, "indexation."),
    date_revision: lire("date_revision", date, idxSource, "indexation."), indice_reference: lire("indice_reference", texte, idxSource, "indexation."),
  };
  const preuves: Record<string, string> = {};
  const preuvesBrutes = brut["preuves"];
  if (preuvesBrutes !== null && preuvesBrutes !== undefined) {
    if (!estObjet(preuvesBrutes)) erreurs.push("« Preuves » : doit être un bloc { ... }.");
    else for (const [k, v] of Object.entries(preuvesBrutes)) {
      try { const t = texte(v); if (t) preuves[k] = t; } catch { erreurs.push(`« Preuve « ${k} » » : doit être un texte.`); }
    }
  }
  const pointsBruts = brut["points_a_verifier"];
  const points: string[] = [];
  if (pointsBruts !== null && pointsBruts !== undefined) {
    if (!Array.isArray(pointsBruts)) erreurs.push("« Points à vérifier » : doit être une liste [ ... ].");
    else for (const p of pointsBruts) { const t = typeof p === "string" ? texte(p) : p == null ? null : String(p); if (t) points.push(t); }
  }
  const donnees: ContratJSON = {
    version_schema: version ?? VERSION_SCHEMA,
    client: lire("client", texte), site: lire("site", texte), activite: lire("activite", (v) => choix(v, ACTIVITES)), multi_site: lire("multi_site", booleen),
    sites_detectes: sites, type_document: lire("type_document", (v) => choix(v, TYPES_DOCUMENT)), numero_avenant: lire("numero_avenant", (v) => nombre(v, true)),
    contrat_parent: lire("contrat_parent", texte), montant_ht: lire("montant_ht", (v) => nombre(v, false)), periodicite: lire("periodicite", (v) => choix(v, PERIODICITES)),
    devise: lire("devise", texte), date_effet: lire("date_effet", date), date_echeance: lire("date_echeance", date), duree_mois: lire("duree_mois", (v) => nombre(v, true)),
    reconduction_tacite: lire("reconduction_tacite", booleen), duree_reconduction_mois: lire("duree_reconduction_mois", (v) => nombre(v, true)),
    preavis_denonciation_jours: lire("preavis_denonciation_jours", (v) => nombre(v, true)), date_limite_denonciation: lire("date_limite_denonciation", date),
    indexation: idx, preuves, points_a_verifier: points,
  };
  void versionBrute;
  return erreurs.length ? { donnees: null, erreurs } : { donnees, erreurs: [] };
}

// --------------------------------------------------------------------------- extraction du JSON dans un texte collé

const CLES_ATTENDUES = ["version_schema", "client", "date_echeance", "montant_ht"];
export type ResultatAnalyse = { donnees: ContratJSON | null; brut: Record<string, unknown> | null; jsonTexte: string | null; erreurs: string[] };

/** Fin (exclusive) de l'objet JSON qui commence en `debut`, en respectant guillemets et échappements ; -1 si non refermé. */
function finObjet(texte: string, debut: number) {
  let profondeur = 0; let dansChaine = false; let echappe = false;
  for (let i = debut; i < texte.length; i++) {
    const c = texte[i]!;
    if (dansChaine) { if (echappe) echappe = false; else if (c === "\\") echappe = true; else if (c === '"') dansChaine = false; continue; }
    if (c === '"') dansChaine = true;
    else if (c === "{") profondeur++;
    else if (c === "}" && --profondeur === 0) return i + 1;
  }
  return -1;
}

/** Tous les blocs JSON d'analyse du texte, dans l'ordre (texte autour et ```json tolérés). */
export function extraireTousJson(texte: string): { blocs: Record<string, unknown>[]; erreur: string | null } {
  const blocs: Record<string, unknown>[] = [];
  let accoladeVue = false; let malForme: string | null = null;
  let pos = texte.indexOf("{");
  while (pos !== -1) {
    accoladeVue = true;
    const fin = finObjet(texte, pos);
    let objet: unknown;
    let ok = false;
    if (fin !== -1) { try { objet = JSON.parse(texte.slice(pos, fin)); ok = true; } catch (e) { malForme ??= (e as Error).message; } }
    else malForme ??= "accolade fermante manquante";
    if (ok && estObjet(objet) && CLES_ATTENDUES.some((c) => c in objet)) { blocs.push(objet); pos = texte.indexOf("{", fin); }
    else pos = texte.indexOf("{", pos + 1);
  }
  if (blocs.length) return { blocs, erreur: null };
  if (malForme) return { blocs: [], erreur: `Le JSON est mal formé (${malForme}). Vérifiez qu'il est complet (accolade fermante, guillemets, virgules).` };
  if (accoladeVue) return { blocs: [], erreur: "Un bloc { ... } a été trouvé, mais il ne ressemble pas à une analyse de contrat." };
  return { blocs: [], erreur: "Aucun bloc JSON trouvé dans le texte collé." };
}

function analyserBloc(brut: Record<string, unknown>): ResultatAnalyse {
  const version = brut["version_schema"];
  if (version === null || version === undefined)
    return { donnees: null, brut, jsonTexte: null, erreurs: [`Le champ « version_schema » est absent : ce JSON ne vient pas du bon modèle d'analyse (version attendue : ${VERSION_SCHEMA}).`] };
  if (Number(version) !== VERSION_SCHEMA)
    return { donnees: null, brut, jsonTexte: null, erreurs: [`Version de schéma non reconnue (« ${String(version)} »). Cette application gère uniquement la version ${VERSION_SCHEMA} : relancez l'analyse avec le bon Projet, ou mettez l'application à jour.`] };
  const { donnees, erreurs } = valider(brut);
  return { donnees, brut, jsonTexte: JSON.stringify(brut, null, 2), erreurs };
}

/** Analyse tous les blocs JSON collés (un seul bloc = un lot de 1). */
export function analyserLot(texte: string): ResultatAnalyse[] {
  if (!texte || !texte.trim()) return [{ donnees: null, brut: null, jsonTexte: null, erreurs: ["Rien n'a été collé : collez le résultat de l'analyse."] }];
  const { blocs, erreur } = extraireTousJson(texte);
  if (!blocs.length) return [{ donnees: null, brut: null, jsonTexte: null, erreurs: [erreur ?? "Aucun bloc JSON trouvé dans le texte collé."] }];
  return blocs.map(analyserBloc);
}
