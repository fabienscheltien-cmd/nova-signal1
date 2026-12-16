import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { analyserTexte, phrases, trouverDates } from "../lib/contrat/prefill";
import { lireTexte, LectureErreur } from "../lib/contrat/lecture";
import { analyserConformite, demandeClaude, rapportMarkdown } from "../lib/contrat/conformite";
import { calculerAlertes } from "../lib/contrat/alertes";
import { cleContrat } from "../lib/contrat/dates";
import type { ContratJSON } from "../lib/contrat/schema";

const EXEMPLE = readFileSync(new URL("./fixtures/contrat_exemple.txt", import.meta.url), "utf8");

/** Archive zip minimale (une entrée, compression deflate) : suffit à tester la lecture d'un .docx. */
function zip(nom: string, contenu: string, methode: 0 | 8 = 8): Uint8Array {
  const brut = Buffer.from(contenu, "utf8");
  const donnees = methode === 8 ? deflateRawSync(brut) : brut;
  const n = Buffer.from(nom);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(methode, 8); local.writeUInt32LE(donnees.length, 18); local.writeUInt32LE(brut.length, 22); local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(methode, 10); central.writeUInt32LE(donnees.length, 20); central.writeUInt32LE(brut.length, 24); central.writeUInt16LE(n.length, 28); central.writeUInt32LE(0, 42);
  const debutCentral = local.length + n.length + donnees.length;
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(central.length + n.length, 12); fin.writeUInt32LE(debutCentral, 16);
  return new Uint8Array(Buffer.concat([local, n, donnees, central, n, fin]));
}
const docx = (paragraphes: string[], methode: 0 | 8 = 8) => zip("word/document.xml",
  `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${paragraphes.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p.replace(/&/g, "&amp;")}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`, methode);

describe("lecture des fichiers", () => {
  test(".txt en UTF-8 avec BOM, et en Windows-1252", async () => {
    const utf8 = new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from(EXEMPLE)]);
    expect((await lireTexte("c.txt", utf8)).texte).toContain("Groupe Acme");
    const cp1252 = new Uint8Array(Buffer.from("Société prestataire — résiliation à tout moment. ".repeat(4), "latin1"));
    expect((await lireTexte("c.txt", cp1252)).texte).toContain("Société prestataire");
  });
  test(".docx compressé ou non, entités XML décodées", async () => {
    const lignes = ["Contrat entre A & B", "La société SAS Groupe Acme, ci-après « le Client »", "Le prix est de 1 000 euros HT par mois pour le site de Lyon."];
    for (const m of [8, 0] as const) {
      const { texte, format } = await lireTexte("c.docx", docx(lignes, m));
      expect(format).toBe("docx"); expect(texte).toContain("Contrat entre A & B"); expect(texte.split("\n")).toHaveLength(3);
    }
  });
  test("refus lisibles : PDF, .doc, format inconnu, fichier corrompu, texte trop court", async () => {
    const vide = new Uint8Array(10);
    for (const [nom, attendu] of [["a.pdf", "PDF"], ["a.doc", "docx"], ["a.xyz", "non pris en charge"], ["a.docx", "valide"], ["a.txt", "trop peu"]] as const) {
      let message = "";
      try { await lireTexte(nom, vide); } catch (e) { expect(e instanceof LectureErreur).toBe(true); message = (e as Error).message; }
      expect(message).toContain(attendu);
    }
  });
});

describe("pré-remplissage par règles", () => {
  const r = analyserTexte(EXEMPLE, "2026-10-08");
  test("le contrat d'exemple est lu et validé", () => {
    expect(r.erreurs).toEqual([]);
    const d = r.donnees!;
    expect(d.client).toBe("Groupe Acme"); expect(d.site).toBe("Lyon Part-Dieu"); expect(d.activite).toBe("Accueil");
    expect(d.montant_ht).toBe(4250); expect(d.periodicite).toBe("mensuel");
    expect(d.date_effet).toBe("2026-01-01"); expect(d.date_echeance).toBe("2028-12-31"); expect(d.duree_mois).toBe(36);
    expect(d.reconduction_tacite).toBe(true); expect(d.duree_reconduction_mois).toBe(12);
    expect(d.preavis_denonciation_jours).toBe(90); expect(d.indexation.indice).toBe("Syntec");
    expect(d.indexation.formule).toContain("P1 = P0");
  });
  test("chaque valeur est citée, et le préavis converti est signalé", () => {
    const d = r.donnees!;
    expect(d.preuves["montant_ht"]).toContain("4 250,00 euros HT");
    expect(d.preuves["date_echeance"]).toContain("31 décembre 2028");
    expect(d.points_a_verifier.join(" ")).toContain("converti en 90 jours");
    expect(d.points_a_verifier.join(" ")).toContain("CALCULÉE"); // date de révision = prochaine date anniversaire
    expect(d.indexation.date_revision).toBe("2027-01-01");
  });
  test("rien n'est inventé sur un texte sans informations", () => {
    const v = analyserTexte("Ceci est un texte sans aucune information contractuelle utile. ".repeat(3), "2026-10-08");
    const d = v.donnees!;
    expect(d.client).toBeNull(); expect(d.montant_ht).toBeNull(); expect(d.date_echeance).toBeNull(); expect(d.activite).toBeNull();
    expect(d.points_a_verifier.length).toBeGreaterThan(4);
  });
  test("plusieurs lignes « Site : » = contrat multi-site, sans montant réparti", () => {
    const t = `${EXEMPLE}\nSite : Paris La Défense\nSite : Nice Étoile\n`.replace("sur le site de Lyon Part-Dieu", "sur les sites");
    const d = analyserTexte(t, "2026-10-08").donnees!;
    expect(d.multi_site).toBe(true); expect(d.sites_detectes.map((s) => s.site)).toEqual(["Paris La Défense", "Nice Étoile"]);
    expect(d.montant_ht).toBeNull();
  });
  test("dates françaises", () => {
    expect(trouverDates("du 1er janvier 2026 au 31/12/2028 et le 30 février 2027")).toEqual(["2026-01-01", "2028-12-31"]);
    expect(phrases("Première phrase. Deuxième phrase;\nTroisième ligne").length).toBeGreaterThanOrEqual(3);
  });
  test("les alertes du contrat d'exemple suivent les nouveaux délais", () => {
    const d = r.donnees!;
    const sit = { cle: cleContrat(d.client, d.site, d.activite), client: d.client!, site: d.site!, activite: d.activite!, type_document: "contrat" as const, montant_ht: d.montant_ht,
      periodicite: d.periodicite, devise: "EUR", date_effet: d.date_effet, date_echeance: d.date_echeance, duree_mois: d.duree_mois, reconduction_tacite: d.reconduction_tacite,
      duree_reconduction_mois: d.duree_reconduction_mois, preavis_denonciation_jours: d.preavis_denonciation_jours, date_limite_denonciation: null, indice: d.indexation.indice,
      formule: d.indexation.formule, date_revision: d.indexation.date_revision, indice_reference: null, groupe_origine: null };
    const a = calculerAlertes(sit);
    expect(a).toHaveLength(6);
    expect(a.find((x) => x.type === "fin_6m")!.date).toBe("2028-06-30");
    expect(a.find((x) => x.type === "denonciation_jour")!.date).toBe("2028-10-02"); // 31/12/2028 − 90 jours
  });
});

describe("conformité (droit français, règles)", () => {
  test("le contrat d'exemple : pénalité élevée signalée, délai de 45 jours accepté", () => {
    const d = analyserTexte(EXEMPLE, "2026-10-08").donnees!;
    const c = analyserConformite(EXEMPLE, d);
    const par = (nom: string) => c.find((x) => x.clause === nom);
    expect(par("Clause pénale")!.niveau).toBe("risque"); // 15 000 € ≥ 25 % de 51 000 € annuels
    expect(par("Délai de paiement")!.niveau).toBe("ok");
    expect(par("Reconduction tacite")!.niveau).toBe("verifier");
    expect(par("Indexation")!.niveau).toBe("verifier");
    expect(c.every((x, i, t) => i === 0 || ["risque", "verifier", "ok"].indexOf(t[i - 1]!.niveau) <= ["risque", "verifier", "ok"].indexOf(x.niveau))).toBe(true);
    expect(c.flatMap((x) => x.references).every(([, url]) => url.startsWith("https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI"))).toBe(true);
  });
  test("délai de 90 jours, indexation sur l'IPC et tacite sans préavis = risques", () => {
    const t = "Les factures sont payables à 90 jours. Le contrat est reconduit tacitement. Les prix sont indexés sur l'IPC chaque année.";
    const c = analyserConformite(t, null);
    expect(c.find((x) => x.clause === "Délai de paiement")!.niveau).toBe("risque");
    expect(c.find((x) => x.clause === "Indexation")!.niveau).toBe("risque");
    expect(c.find((x) => x.clause === "Reconduction tacite")!.niveau).toBe("risque");
  });
  test("rapport et demande pour claude.ai", () => {
    const c = analyserConformite(EXEMPLE, analyserTexte(EXEMPLE, "2026-10-08").donnees as ContratJSON);
    expect(rapportMarkdown("Acme", c)).toContain("Aucune jurisprudence recherchée");
    expect(demandeClaude("Acme")).toContain("Ne cite aucun texte ni aucune décision que tu n'as pas retrouvé");
  });
});

import { filtrerResultat } from "../lib/contrat/analyse-ia";
describe("analyse IA : garde-fous", () => {
  const texte = "Le présent contrat est conclu pour une durée de trois ans. Le préavis est de trois mois.";
  test("écarte un point dont l'extrait n'est pas dans le contrat", () => {
    const r = filtrerResultat({ points: [
      { niveau: "risque", titre: "Durée", extrait: "pour une durée de trois ans", reference: "cc1171" },
      { niveau: "risque", titre: "Inventé", extrait: "clause de non-concurrence de dix ans", reference: null },
    ] }, texte);
    expect(r.points).toHaveLength(1);
    expect(r.ecartes).toBe(1);
  });
  test("ignore une référence légale hors de la liste vérifiée", () => {
    const r = filtrerResultat({ points: [{ niveau: "verifier", titre: "Préavis", extrait: "Le préavis est de trois mois", reference: "cc9999" }] }, texte);
    expect(r.points[0]?.reference).toBeNull();
  });
});
