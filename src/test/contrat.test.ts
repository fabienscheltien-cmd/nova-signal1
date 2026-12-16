import { describe, expect, test } from "bun:test";
import { ajouterMois, cleContrat, nomFichier, normaliser } from "../lib/contrat/dates";
import { analyserLot, extraireTousJson } from "../lib/contrat/schema";
import { calculerAlertes, fusionnerAlertes, uidAlerte, type Situation } from "../lib/contrat/alertes";
import { genererIcs, plier } from "../lib/contrat/ics";
import { aTraiter, caAnnuel, caMensuel, caParClient, caTotal, fusionner, timeline, valeurSurDuree } from "../lib/contrat/suivi";
import { lignesInitiales, scinder } from "../lib/contrat/multisite";
import { modeleCourrier, montantRevise } from "../lib/contrat/revision";

const JSON_OK = { version_schema: 1, client: "Acme", site: "Paris", activite: "Accueil", multi_site: false, sites_detectes: [], type_document: "contrat",
  montant_ht: "1 200,50 €", periodicite: "Mensuel", date_effet: "2026-01-01", date_echeance: "2028-12-31", preavis_denonciation_jours: 90,
  indexation: { indice: "Syntec", date_revision: "2027-01-01" }, preuves: { date_echeance: "Le contrat expire le 31 décembre 2028." }, points_a_verifier: ["Vérifier l'indice"] };

function sit(extra: Partial<Situation> = {}): Situation {
  return { cle: cleContrat("Acme", "Paris", "Accueil"), client: "Acme", site: "Paris", activite: "Accueil", type_document: "contrat", montant_ht: 1000, periodicite: "mensuel",
    devise: "EUR", date_effet: "2026-01-01", date_echeance: "2027-03-31", duree_mois: null, reconduction_tacite: null, duree_reconduction_mois: null,
    preavis_denonciation_jours: 90, date_limite_denonciation: null, indice: null, formule: null, date_revision: "2027-03-31", indice_reference: null, groupe_origine: null, ...extra };
}

describe("dates et noms", () => {
  test("fin de mois et années bissextiles", () => {
    expect(ajouterMois("2027-03-31", -1)).toBe("2027-02-28");
    expect(ajouterMois("2028-03-31", -1)).toBe("2028-02-29");
    expect(ajouterMois("2028-02-29", 12)).toBe("2029-02-28");
    expect(ajouterMois("2026-12-15", 3)).toBe("2027-03-15");
  });
  test("clé et noms de fichiers", () => {
    expect(cleContrat("Société Générale", "Tour Défense", "Accueil")).toBe("societe generale|tour defense|accueil");
    expect(normaliser("Société Générale")).toBe("Societe-Generale");
    expect(normaliser("CON")).toBe("CON-");
    expect(nomFichier("Acme", "Paris 8", "Accueil", "avenant", 2, "PDF")).toBe("Acme_Paris-8_Accueil_Avenant2.pdf");
  });
});

describe("extraction du JSON", () => {
  test("texte autour, ```json et accolades parasites", () => {
    const texte = `Voici l'analyse {pas du json}\n\`\`\`json\n${JSON.stringify(JSON_OK)}\n\`\`\`\nFin.`;
    const { blocs, erreur } = extraireTousJson(texte);
    expect(erreur).toBeNull();
    expect(blocs).toHaveLength(1);
  });
  test("plusieurs blocs = un lot", () => {
    const lot = analyserLot(`${JSON.stringify(JSON_OK)}\n\n${JSON.stringify({ ...JSON_OK, client: "Beta" })}`);
    expect(lot).toHaveLength(2);
    expect(lot.every((r) => r.erreurs.length === 0)).toBe(true);
  });
  test("normalisation tolérante : montant français, périodicité, activité", () => {
    const [r] = analyserLot(JSON.stringify({ ...JSON_OK, activite: "hospitalite", multi_site: "oui" }));
    expect(r!.donnees!.montant_ht).toBe(1200.5);
    expect(r!.donnees!.periodicite).toBe("mensuel");
    expect(r!.donnees!.activite).toBe("Hospitalité");
    expect(r!.donnees!.multi_site).toBe(true);
  });
  test("erreurs lisibles en français", () => {
    expect(analyserLot("rien")[0]!.erreurs[0]).toContain("Aucun bloc JSON");
    expect(analyserLot('{"version_schema": 1, "client": "A", ')[0]!.erreurs[0]).toContain("mal formé");
    expect(analyserLot('{"version_schema": 2, "client": "A"}')[0]!.erreurs[0]).toContain("Version de schéma non reconnue");
    expect(analyserLot('{"client": "A", "montant_ht": 1}')[0]!.erreurs[0]).toContain("version_schema");
    expect(analyserLot(JSON.stringify({ ...JSON_OK, date_echeance: "31/12/2028" }))[0]!.erreurs[0]).toContain("AAAA-MM-JJ");
    expect(analyserLot(JSON.stringify({ ...JSON_OK, date_echeance: "2028-02-30" }))[0]!.erreurs[0]).toContain("qui existe dans le calendrier");
    expect(analyserLot(JSON.stringify({ ...JSON_OK, activite: "Jardinage" }))[0]!.erreurs[0]).toContain("Accueil, Conciergerie, Hospitalité");
  });
});

describe("alertes", () => {
  test("6 alertes pour un contrat complet, titres « Contrat – Thème (délai) »", () => {
    const a = calculerAlertes(sit());
    expect(a.map((x) => x.type).sort()).toEqual(["denonciation_1m", "denonciation_jour", "fin_3m", "fin_6m", "revision_1m", "revision_3m"]);
    const par = Object.fromEntries(a.map((x) => [x.type, x]));
    expect(par["fin_6m"]!.date).toBe("2026-09-30");
    expect(par["fin_3m"]!.date).toBe("2026-12-31");
    expect(par["revision_1m"]!.date).toBe("2027-02-28");
    expect(par["denonciation_jour"]!.date).toBe("2026-12-31"); // 31/03/2027 − 90 jours
    expect(par["fin_6m"]!.titre).toBe("Acme – Paris – Accueil – Fin de contrat (dans 6 mois)");
    expect(par["revision_3m"]!.titre).toContain("Revalorisation (dans 3 mois)");
  });
  test("UID stable : indépendant de la date", () => {
    const a = calculerAlertes(sit()); const b = calculerAlertes(sit({ date_echeance: "2028-03-31" }));
    expect(a.find((x) => x.type === "fin_6m")!.uid).toBe(b.find((x) => x.type === "fin_6m")!.uid);
    expect(uidAlerte("a|b|c", "fin_6m")).not.toBe(uidAlerte("a|b|d", "fin_6m"));
  });
  test("sans dates, pas d'alerte ; la date limite déclarée prime sur la calculée", () => {
    expect(calculerAlertes(sit({ date_echeance: null, date_revision: null }))).toHaveLength(0);
    const a = calculerAlertes(sit({ date_limite_denonciation: "2027-01-15" }));
    expect(a.find((x) => x.type === "denonciation_jour")!.date).toBe("2027-01-15");
  });
  test("multi-site : un seul événement par date, avec la liste des sites", () => {
    const origine = "abcdef123456";
    const a = ["Paris", "Lyon", "Nice"].flatMap((s) => calculerAlertes(sit({ site: s, cle: cleContrat("Acme", s, "Accueil"), groupe_origine: origine })));
    const f = fusionnerAlertes(a);
    expect(a).toHaveLength(18); expect(f).toHaveLength(6);
    expect(f[0]!.titre).toContain("Acme (3 sites)");
    expect(f[0]!.description).toContain("Paris – Accueil");
    expect(f[0]!.description).toContain("Nice – Accueil");
  });
});

describe("export .ics", () => {
  test("VEVENT par UID, VALARM, CRLF et jour entier", () => {
    const a = calculerAlertes(sit());
    const ics = genererIcs([...a, ...a], new Date("2026-10-08T10:00:00Z"));
    const uids = [...ics.matchAll(/^UID:(.+)\r$/gm)].map((m) => m[1]);
    expect(uids).toHaveLength(6); expect(new Set(uids).size).toBe(6);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260930");
    expect(ics).toContain("DTEND;VALUE=DATE:20261001");
    expect(ics).toContain("TRIGGER:-PT15H");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  test("lignes pliées à 75 octets sans couper un caractère", () => {
    const l = plier(`SUMMARY:${"é".repeat(120)}`);
    for (const part of l.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(l.replace(/\r\n /g, "")).toBe(`SUMMARY:${"é".repeat(120)}`);
  });
});

describe("suivi et chiffre d'affaires", () => {
  test("mensuel × 12 × années", () => {
    const s = sit({ montant_ht: 1000, periodicite: "mensuel", date_effet: "2026-01-01", date_echeance: "2028-12-31" });
    expect(caAnnuel(s)).toBe(12000);
    expect(valeurSurDuree(s)).toBe(36000);
    expect(valeurSurDuree(sit({ duree_mois: 24 }))).toBe(24000);
    expect(valeurSurDuree(sit({ periodicite: "ponctuel", montant_ht: 500 }))).toBe(500);
    expect(valeurSurDuree(sit({ montant_ht: null }))).toBeNull();
  });
  test("CA total : actifs seulement, ponctuel exclu, reconduction tacite conservée", () => {
    const sits = [sit(), sit({ client: "Beta", site: "Nice", montant_ht: 3000, periodicite: "trimestriel", date_echeance: "2025-12-31" }),
      sit({ client: "Gamma", montant_ht: 500, periodicite: "ponctuel" }), sit({ client: "Delta", montant_ht: 100, date_echeance: "2025-01-01", reconduction_tacite: true })];
    expect(caTotal(sits, "2026-10-08")).toBe(12000 + 1200);
    expect(caParClient(sits, "2026-10-08")).toEqual([["Acme", 12000], ["Delta", 1200]]);
    expect(caMensuel(sits, "2026-10-08", 3).map(([, v]) => v)).toEqual([1000 + 100, 1100, 1100]);
  });
  test("un avenant remplace les champs renseignés, pas la date d'effet", () => {
    const base = sit({ date_limite_denonciation: "2027-01-01" });
    const av = sit({ type_document: "avenant", numero_avenant: 1, montant_ht: 1100, date_echeance: "2028-03-31", date_effet: "2027-01-01", date_revision: null, preavis_denonciation_jours: null, periodicite: null });
    const s = fusionner([av, base]);
    expect(s.montant_ht).toBe(1100); expect(s.periodicite).toBe("mensuel"); expect(s.date_effet).toBe("2026-01-01");
    expect(s.date_echeance).toBe("2028-03-31"); expect(s.date_limite_denonciation).toBeNull(); expect(s.nb_avenants).toBe(1);
  });
  test("à traiter : dépassés ou sous 30 jours, sauf marqués traités ; timeline", () => {
    const s = sit({ date_echeance: "2026-10-20", date_revision: "2026-09-01", preavis_denonciation_jours: null });
    const liste = aTraiter([s], new Set(), "2026-10-08");
    expect(liste.map((j) => j.type)).toEqual(["revision", "echeance"]);
    expect(aTraiter([s], new Set([liste[0]!.identifiant]), "2026-10-08").map((j) => j.type)).toEqual(["echeance"]);
    expect(timeline([s], "2026-10-08", 3).map((j) => j.type)).toEqual(["echeance"]);
  });
});

describe("multi-site", () => {
  const commun = analyserLot(JSON.stringify({ ...JSON_OK, site: null, activite: null, multi_site: true, montant_ht: 5000,
    sites_detectes: [{ site: "Paris", activite: "Accueil" }, { site: "Lyon", activite: "Conciergerie", montant_ht: 800, date_echeance: "2027-06-30" }] }))[0]!.donnees!;
  test("lignes initiales : pas de montant global réparti", () => {
    const l = lignesInitiales(commun);
    expect(l.map((x) => x.site)).toEqual(["Paris", "Lyon"]);
    expect(l[0]!.montant_ht).toBeNull(); expect(l[1]!.montant_ht).toBe(800);
  });
  test("scission : un contrat par ligne, limite non héritée si l'échéance diffère", () => {
    const { contrats, erreurs } = scinder({ ...commun, date_limite_denonciation: "2028-10-01" }, lignesInitiales(commun));
    expect(erreurs).toEqual([]);
    expect(contrats).toHaveLength(2);
    expect(contrats[0]!.montant_ht).toBeNull(); expect(contrats[0]!.date_limite_denonciation).toBe("2028-10-01");
    expect(contrats[1]!.date_echeance).toBe("2027-06-30"); expect(contrats[1]!.date_limite_denonciation).toBeNull();
  });
  test("refus : une seule ligne, doublon site+activité, ligne incomplète", () => {
    const l = lignesInitiales(commun);
    expect(scinder(commun, [l[0]!]).erreurs[0]).toContain("au moins 2 lignes");
    expect(scinder(commun, [l[0]!, { ...l[0]! }]).erreurs.join(" ")).toContain("déjà dans la ligne 1");
    expect(scinder(commun, [l[0]!, { ...l[1]!, activite: null, site: "Nice" }]).erreurs.join(" ")).toContain("activité");
  });
});

describe("révision de prix", () => {
  test("P0 × I / I0, avec part fixe, et refus des indices invalides", () => {
    expect(montantRevise(1000, 100, 103)).toBe(1030);
    expect(montantRevise(1000, 100, 110, 20)).toBe(1080);
    expect(() => montantRevise(1000, 0, 100)).toThrow();
    expect(() => montantRevise(1000, 100, 100, 120)).toThrow();
  });
  test("le courrier reprend les valeurs saisies", () => {
    const c = modeleCourrier({ client: "Acme", site: "Paris", activite: "Accueil", dateRevision: "2027-01-01", indice: "Syntec", indiceReference: 100, indiceNouveau: 103,
      ancienMontant: 1000, nouveauMontant: 1030, periodicite: "mensuel", devise: "EUR", formule: null });
    expect(c).toContain("01/01/2027"); expect(c).toContain("+3,00 %"); expect(c).toContain("Syntec de référence : 100,00");
  });
});
