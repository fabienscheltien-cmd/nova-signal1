// Accès aux données : enregistrement des contrats analysés, lecture des situations, jalons « traités ».
import { supabase as generatedClient } from "@/integrations/supabase/client";
import { withMigrationSchema } from "@/lib/migration-schema";
import { PRIVATE_FILE_BUCKET } from "@/lib/private-files";
import type { Json } from "@/integrations/supabase/types";
import { cleContrat, nomBase, nomFichier, normaliser } from "./dates";
import { libelleContrat, type Situation } from "./alertes";
import type { ContratJSON } from "./schema";
import { situations } from "./suivi";

export const EXTENSIONS_ACCEPTEES = [".pdf", ".docx", ".txt"];
const supabase = withMigrationSchema(generatedClient);
const COLONNES = "id,reference,title,client_nom,site,activite,cle,montant_ht,periodicite,devise:currency,start_date,end_date,duree_mois,reconduction_tacite,duree_reconduction_mois,preavis_denonciation_jours,date_limite_denonciation,pilotage,indice,formule,date_revision,indice_reference,preuves,points_a_verifier,type_document,numero_avenant,contrat_parent,parent_id,groupe_origine,fichier_origine,file_url,courant,company_id,created_at";

export type LigneContrat = Situation & {
  id: string; reference: string; title: string; preuves: Record<string, string>; pilotage: unknown; points_a_verifier: string[]; contrat_parent: string | null;
  parent_id: string | null; fichier_origine: string | null; file_url: string | null; courant: boolean; company_id: string | null; created_at: string;
};

type LigneBrute = Record<string, unknown>;
export function versLigne(r: LigneBrute): LigneContrat {
  const s = (k: string) => (r[k] as string | null) ?? null;
  const n = (k: string) => (r[k] === null || r[k] === undefined ? null : Number(r[k]));
  return {
    id: r["id"] as string, reference: r["reference"] as string, title: r["title"] as string,
    cle: s("cle") ?? "", client: s("client_nom") ?? "", site: s("site") ?? "", activite: s("activite") ?? "",
    type_document: (s("type_document") as "contrat" | "avenant") ?? "contrat", numero_avenant: n("numero_avenant"),
    montant_ht: n("montant_ht"), periodicite: s("periodicite"), devise: s("devise") ?? "EUR",
    date_effet: s("start_date"), date_echeance: s("end_date"), duree_mois: n("duree_mois"),
    reconduction_tacite: (r["reconduction_tacite"] as boolean | null) ?? null, duree_reconduction_mois: n("duree_reconduction_mois"),
    preavis_denonciation_jours: n("preavis_denonciation_jours"), date_limite_denonciation: s("date_limite_denonciation"),
    indice: s("indice"), formule: s("formule"), date_revision: s("date_revision"), indice_reference: s("indice_reference"),
    groupe_origine: s("groupe_origine"), preuves: (r["preuves"] as Record<string, string>) ?? {}, pilotage: r["pilotage"] ?? null, points_a_verifier: (r["points_a_verifier"] as string[]) ?? [],
    contrat_parent: s("contrat_parent"), parent_id: s("parent_id"), fichier_origine: s("fichier_origine"), file_url: s("file_url"),
    courant: Boolean(r["courant"]), company_id: s("company_id"), created_at: r["created_at"] as string,
  };
}

/** Toutes les versions (courantes ou non) des contrats importés par Contrathèque. */
export async function chargerLignes(): Promise<LigneContrat[]> {
  const { data, error } = await supabase.from("contracts").select(COLONNES).not("cle", "is", null).order("created_at", { ascending: false });
  if (error) throw new Error("Impossible de charger les contrats.");
  return ((data ?? []) as unknown as LigneBrute[]).map(versLigne);
}

/** Situations actuelles : pour chaque client + site + activité, contrat courant + avenants courants fusionnés. */
export const situationsDepuis = (lignes: LigneContrat[]) => situations(lignes.filter((l) => l.courant));

export async function jalonsTraites(): Promise<Set<string>> {
  const { data, error } = await supabase.from("contract_milestones_done").select("identifiant");
  if (error) throw new Error("Impossible de charger les jalons traités.");
  return new Set((data ?? []).map((d) => d.identifiant));
}
export async function marquerTraite(identifiant: string) {
  const { error } = await supabase.from("contract_milestones_done").upsert({ identifiant }, { onConflict: "owner_id,identifiant", ignoreDuplicates: true });
  if (error) throw new Error("Impossible de marquer ce jalon comme traité.");
}

const uuid = () => crypto.randomUUID();
const extensionDe = (nom: string) => (nom.includes(".") ? nom.slice(nom.lastIndexOf(".")).toLowerCase() : "");

export type Fichier = { nom: string; type: string; contenu: Blob };

/** Dépose le fichier dans le stockage privé, sans jamais écraser : …_Contrat.pdf, puis …_Contrat_v2.pdf, etc. */
async function deposer(userId: string, c: ContratJSON, fichier: Fichier): Promise<{ chemin: string; nom: string }> {
  const base = nomFichier(c.client ?? "", c.site ?? "", c.activite ?? "", c.type_document ?? "contrat", c.numero_avenant, extensionDe(fichier.nom));
  const dossier = `${userId}/contrats/${normaliser(c.client)}/${nomBase(c.client ?? "", c.site ?? "", c.activite ?? "")}`;
  const point = base.lastIndexOf(".");
  const racine = point === -1 ? base : base.slice(0, point); const ext = point === -1 ? "" : base.slice(point);
  for (let v = 1; v <= 50; v++) {
    const nom = v === 1 ? base : `${racine}_v${v}${ext}`;
    const { error } = await supabase.storage.from(PRIVATE_FILE_BUCKET).upload(`${dossier}/${nom}`, fichier.contenu, { ...(fichier.type ? { contentType: fichier.type } : {}), upsert: false });
    if (!error) return { chemin: `${dossier}/${nom}`, nom };
    if (!/exists|duplicate|already/i.test(error.message)) throw new Error("Impossible de ranger le fichier du contrat. Réessayez.");
  }
  throw new Error("Trop de versions de ce fichier : renommez-le.");
}

export type BilanEnregistrement = { ids: string[]; fichiers: string[]; groupe: string | null };

/**
 * Enregistre un ou plusieurs contrats (plusieurs = contrat multi-site scindé, même document d'origine).
 * Tout ou rien : si une ligne échoue, les lignes déjà créées et les fichiers déposés sont retirés.
 * Une nouvelle version remplace l'ancienne comme « courante » ; l'historique est conservé.
 */
export async function enregistrerContrats(contrats: ContratJSON[], userId: string, fichier?: Fichier | null, pilotage: unknown[] = []): Promise<BilanEnregistrement> {
  if (!contrats.length) throw new Error("Aucun contrat à enregistrer.");
  const groupe = contrats.length > 1 ? uuid() : null;
  const { data: entreprises } = await supabase.from("companies").select("id,name");
  const parNom = new Map((entreprises ?? []).map((e) => [e.name.trim().toLowerCase(), e.id]));
  const ids: string[] = []; const chemins: string[] = []; const remplaces: string[] = [];
  try {
    for (const c of contrats) {
      if (!c.client || !c.site || !c.activite) throw new Error("Client, site et activité sont obligatoires pour identifier le contrat.");
      const cle = cleContrat(c.client, c.site, c.activite);
      const type = c.type_document ?? "contrat";
      let depot: { chemin: string; nom: string } | null = null;
      if (fichier) { depot = await deposer(userId, c, fichier); chemins.push(depot.chemin); }
      // Le contrat précédent (ou l'avenant de même numéro) cesse d'être « courant » ; rien n'est supprimé.
      let ancien = supabase.from("contracts").select("id").eq("cle", cle).eq("type_document", type).eq("courant", true);
      if (type === "avenant" && c.numero_avenant) ancien = ancien.eq("numero_avenant", c.numero_avenant);
      const { data: anciens } = await ancien;
      const parent = type === "avenant" ? (await supabase.from("contracts").select("id").eq("cle", cle).eq("type_document", "contrat").eq("courant", true).limit(1)).data?.[0]?.id ?? null : null;
      const lib = libelleContrat({ client: c.client, site: c.site, activite: c.activite });
      const { data, error } = await supabase.from("contracts").insert({
        title: type === "avenant" ? `${lib} – Avenant ${c.numero_avenant ?? ""}`.trim() : lib, company_id: parNom.get(c.client.trim().toLowerCase()) ?? null,
        amount: c.montant_ht ?? 0, currency: c.devise || "EUR", status: "signe", start_date: c.date_effet, end_date: c.date_echeance,
        notice_period_days: c.preavis_denonciation_jours ?? 0, renewal: c.reconduction_tacite ? "tacite" : "aucun", signed_at: c.date_effet ? `${c.date_effet}T12:00:00Z` : null,
        file_url: depot?.chemin ?? null, fichier_origine: fichier?.nom ?? null,
        client_nom: c.client, site: c.site, activite: c.activite, cle, montant_ht: c.montant_ht, periodicite: c.periodicite, duree_mois: c.duree_mois,
        reconduction_tacite: c.reconduction_tacite, duree_reconduction_mois: c.duree_reconduction_mois, preavis_denonciation_jours: c.preavis_denonciation_jours,
        date_limite_denonciation: c.date_limite_denonciation, indice: c.indexation.indice, formule: c.indexation.formule, date_revision: c.indexation.date_revision,
        indice_reference: c.indexation.indice_reference, preuves: c.preuves as unknown as NonNullable<Json>, points_a_verifier: c.points_a_verifier as unknown as NonNullable<Json>,
        pilotage: (pilotage.length ? pilotage : null) as unknown as Json, type_document: type, numero_avenant: c.numero_avenant, contrat_parent: c.contrat_parent, parent_id: parent, groupe_origine: groupe, courant: true,
      }).select("id").single();
      if (error || !data) throw new Error("Impossible d'enregistrer le contrat. Vérifiez les informations.");
      ids.push(data.id);
      const aRetirer = (anciens ?? []).map((a) => a.id).filter((id) => id !== data.id);
      if (aRetirer.length) { await supabase.from("contracts").update({ courant: false }).in("id", aRetirer); remplaces.push(...aRetirer); }
    }
    return { ids, fichiers: chemins, groupe };
  } catch (e) {
    // Retour arrière : on supprime ce qui vient d'être créé et on réactive les versions remplacées.
    if (ids.length) await supabase.from("contracts").delete().in("id", ids);
    if (remplaces.length) await supabase.from("contracts").update({ courant: true }).in("id", remplaces);
    if (chemins.length) await supabase.storage.from(PRIVATE_FILE_BUCKET).remove(chemins);
    throw e;
  }
}
