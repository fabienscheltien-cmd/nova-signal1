// Contrôle de conformité indicatif (droit français), clause par clause, par règles écrites à l'avance : ni réseau ni IA.
// Articles relus sur Légifrance le 2026-10-08. Aucune jurisprudence n'est recherchée ici : pour cela, utilisez la
// demande prête à coller (`demandeClaude`) dans le Projet claude.ai avec le connecteur Légifrance.
import type { ContratJSON } from "./schema";
import { phrases } from "./prefill";

export const DATE_VERIFICATION = "2026-10-08";
const LG = "https://www.legifrance.gouv.fr/codes/article_lc/";
export const ARTICLES: Record<string, [string, string]> = {
  cc1170: ["Code civil, art. 1170", `${LG}LEGIARTI000032041115`], cc1171: ["Code civil, art. 1171", `${LG}LEGIARTI000036829836`],
  cc1195: ["Code civil, art. 1195", `${LG}LEGIARTI000032041302`], "cc1231-5": ["Code civil, art. 1231-5", `${LG}LEGIARTI000032010131`],
  "cmf112-1": ["Code monétaire et financier, art. L112-1", `${LG}LEGIARTI000020096520`], "cmf112-2": ["Code monétaire et financier, art. L112-2", `${LG}LEGIARTI000024039949`],
  "cconso215-1": ["Code de la consommation, art. L215-1", `${LG}LEGIARTI000046194176`],
  "ccom442-1": ["Code de commerce, art. L442-1 (version en vigueur depuis le 20/08/2026)", `${LG}LEGIARTI000054716237`],
  "ccom441-10": ["Code de commerce, art. L441-10 (signalé abrogé à compter du 01/01/2027)", `${LG}LEGIARTI000038414392`],
};
export type Niveau = "risque" | "verifier" | "ok";
export const NIVEAUX: Record<Niveau, string> = { risque: "🔴 Risque", verifier: "🟠 À vérifier", ok: "🟢 Rien à signaler" };
const ORDRE: Record<Niveau, number> = { risque: 0, verifier: 1, ok: 2 };
export type Constat = { clause: string; niveau: Niveau; probleme: string; recommandation: string; extrait: string | null; references: [string, string][] };

const refs = (...c: string[]) => c.map((k) => ARTICLES[k]!);
const coupe = (p: string, n = 300) => { const t = p.replace(/\s+/g, " ").trim(); return t.length <= n ? t : `${t.slice(0, n - 1)}…`; };
function trouver(phs: string[], motif: RegExp): [string | null, RegExpMatchArray | null] {
  for (const p of phs) { const m = p.match(motif); if (m) return [p, m]; }
  return [null, null];
}
const c = (clause: string, niveau: Niveau, probleme: string, recommandation: string, extrait: string | null, references: [string, string][]): Constat => ({ clause, niveau, probleme, recommandation, extrait, references });

export function analyserConformite(texte: string, contrat: ContratJSON | null = null): Constat[] {
  const phs = phrases(texte);
  const out: Constat[] = [];

  const [pTac] = trouver(phs, /tacite|tacitement/i);
  const tacite = contrat && contrat.reconduction_tacite !== null ? contrat.reconduction_tacite : Boolean(pTac);
  const preavis = contrat?.preavis_denonciation_jours ?? null;
  if (tacite) {
    out.push(!preavis
      ? c("Reconduction tacite", "risque", "Reconduction tacite sans délai de préavis de dénonciation identifié : le contrat peut se reconduire sans que la sortie soit clairement encadrée.",
        "Fixez par écrit un préavis et la forme de la dénonciation (lettre recommandée), et programmez un rappel avant la date limite.", pTac ? coupe(pTac) : null, refs("cconso215-1"))
      : c("Reconduction tacite", "verifier", `Reconduction tacite avec préavis de ${preavis} jours : à surveiller pour ne pas laisser passer la date limite. Si le client est un consommateur, le prestataire doit l'informer par écrit entre 3 mois et 1 mois avant le terme de la période autorisant le rejet de la reconduction (sinon il peut y mettre fin gratuitement).`,
        "Gardez le rappel de dénonciation actif ; vérifiez la qualité du client (professionnel ou consommateur).", pTac ? coupe(pTac) : null, refs("cconso215-1")));
  }

  const candidates = phs.filter((ph) => /p[ée]nalit[ée]s?(?![\p{L}\p{N}_])|clause p[ée]nale|indemnit[ée] forfaitaire/iu.test(ph) && !/p[ée]nalit[ée]s? de retard/i.test(ph));
  const pPen = candidates.find((ph) => /€|euros?|%/.test(ph)) ?? candidates[0] ?? null;
  if (pPen) {
    const montants = [...pPen.matchAll(/(\d{1,3}(?:[\s  .]\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(?:€|euros?)/gi)].map((x) => Number(x[1]!.replace(/[\s  .]/g, "").replace(",", ".")));
    const fois = ({ mensuel: 12, trimestriel: 4, annuel: 1 } as Record<string, number>)[contrat?.periodicite ?? ""] ?? 0;
    const annuel = contrat?.montant_ht ? contrat.montant_ht * fois : null;
    const gros = Boolean(montants.length && annuel && Math.max(...montants) >= 0.25 * annuel);
    out.push(c("Clause pénale", gros ? "risque" : "verifier", `Une pénalité forfaitaire est prévue. Le juge peut la modérer ou l'augmenter si elle est manifestement excessive ou dérisoire.${gros ? " Son montant atteint au moins 25 % du montant annuel (seuil purement indicatif de l'application)." : ""}`,
      "Vérifiez que la pénalité est proportionnée au préjudice prévisible et réciproque entre les parties.", coupe(pPen), refs("cc1231-5")));
  }

  const [pLim] = trouver(phs, /limit\w+ (?:de )?(?:sa |leur )?responsabilit|exclu\w+ (?:toute )?responsabilit|responsabilit\w*[^.]{0,80}\b(?:limit[ée]e?s?|exclue?s?|plafonn[ée]e?s?)\b|n[’']engage pas sa responsabilit|ne pourra [êe]tre tenu/i);
  if (pLim) out.push(c("Limitation de responsabilité", "verifier", "Une limitation ou exclusion de responsabilité est prévue. Une clause qui prive de sa substance l'obligation essentielle du débiteur est réputée non écrite.",
    "Vérifiez que la limitation n'enlève pas son sens à la prestation principale (ex. : exclusion de toute responsabilité en cas de défaut d'exécution du service).", coupe(pLim), refs("cc1170")));

  const [pUni] = trouver(phs, /r[ée]sili\w+[^.]{0,60}(?:[àa] tout moment|unilat[ée]ralement|sans motif|sans pr[ée]avis|[àa] sa seule discr[ée]tion)|[àa] sa seule discr[ée]tion/i);
  if (pUni) out.push(c("Résiliation / droits unilatéraux", "verifier", "Un droit de résiliation ou de décision unilatéral apparaît. S'il n'est pas réciproque, il peut être invoqué comme créant un déséquilibre significatif entre professionnels, ou, dans un contrat d'adhésion, comme clause non négociable réputée non écrite.",
    "Comparez les droits des deux parties (préavis, motifs, indemnités) et rendez-les réciproques si possible.", coupe(pUni), refs("ccom442-1", "cc1171")));

  let [pPay, mPay] = trouver(phs, /(?:paiement|payable|r[èe]glement|r[èe]gl[ée]e?s?|factures?)[^.]{0,80}?(\d{1,3})\s*jours/i);
  if (!mPay) [pPay, mPay] = trouver(phs, /(\d{1,3})\s*jours[^.]{0,40}(?:date de facture|r[ée]ception de la facture|fin de mois)/i);
  const periodique = contrat?.periodicite === "mensuel" || contrat?.periodicite === "trimestriel";
  if (mPay && pPay) {
    const jours = Number(mPay[1]); const finMois = /fin de mois/i.test(pPay); const plafond = periodique && !finMois ? 45 : 60;
    let niv: Niveau; let txt: string;
    if (finMois && jours > 45) { niv = "risque"; txt = `${jours} jours fin de mois dépasse le plafond de 45 jours fin de mois.`; }
    else if (jours > plafond) { niv = "risque"; txt = `Délai de paiement de ${jours} jours : au-delà du plafond de ${plafond} jours après l'émission de la facture${plafond === 45 ? " (facturation périodique : 45 jours)." : "."}`; }
    else { niv = "ok"; txt = `Délai de ${jours} jours, dans les limites habituelles.`; }
    out.push(c("Délai de paiement", niv, `${txt} L'article L441-10 est signalé comme abrogé à compter du 01/01/2027 sur Légifrance : vérifiez le texte qui le remplace.`,
      niv !== "ok" ? "Alignez le délai sur le plafond légal en vigueur à la date de signature." : "Vérifiez à nouveau après le 01/01/2027.", coupe(pPay), refs("ccom441-10")));
  } else out.push(c("Délai de paiement", "verifier", "Aucun délai de paiement repéré dans le texte.", "Précisez le délai de règlement (plafonds légaux entre professionnels).", null, refs("ccom441-10")));
  if (!/p[ée]nalit[ée]s? de retard|taux d[’']int[ée]r[êe]t/i.test(texte))
    out.push(c("Pénalités de retard", "verifier", "Pas de pénalités de retard ni de taux repérés. Les conditions de règlement doivent préciser le taux des pénalités de retard (jamais inférieur à trois fois le taux d'intérêt légal) et l'indemnité forfaitaire pour frais de recouvrement.",
      "Ajoutez ces mentions (dans le contrat ou les conditions de règlement).", null, refs("ccom441-10")));

  const [pIdx] = trouver(phs, /indexation|r[ée]vision|revalorisation|syntec|\bICC\b|\bILC\b|\bILAT\b|\bIPC\b/i);
  if (pIdx) {
    const general = /\bIPC\b|prix [àa] la consommation|niveau g[ée]n[ée]ral des prix|\bSMIC\b|salaire minimum/i.test(pIdx);
    out.push(general
      ? c("Indexation", "risque", "L'indice semble être un indice général des prix ou le SMIC : la loi interdit les clauses d'indexation fondées sur le SMIC, le niveau général des prix ou des salaires, ou sur des prix sans relation directe avec l'objet de la convention ou l'activité d'une des parties.",
        "Remplacez-le par un indice en relation directe avec la prestation (par exemple un indice de services).", coupe(pIdx), refs("cmf112-2", "cmf112-1"))
      : c("Indexation", "verifier", "Une clause de révision de prix existe. L'indexation automatique des prix de services est interdite sauf exceptions : l'indice doit avoir une relation directe avec l'objet du contrat ou l'activité d'une partie, et la période de variation de l'indice ne doit pas dépasser la durée entre deux révisions (sinon la clause est réputée non écrite).",
        "Vérifiez l'indice choisi, sa périodicité, et que la période de comparaison de l'indice correspond à l'intervalle entre deux révisions.", coupe(pIdx), refs("cmf112-1", "cmf112-2")));
  } else if ((contrat?.duree_mois ?? 0) > 12) out.push(c("Indexation", "verifier", "Contrat de plus d'un an sans clause de révision de prix repérée.", "Prévoyez une clause de révision (ou acceptez de supporter l'inflation sur toute la durée).", null, refs("cmf112-1")));

  const [pImp] = trouver(phs, /impr[ée]vision|1195|changement de circonstances|renonce\w* [àa] se pr[ée]valoir/i);
  if (pImp) out.push(c("Imprévision", "verifier", "Le contrat traite des changements de circonstances. Le Code civil permet de demander une renégociation si un changement imprévisible rend l'exécution excessivement onéreuse pour une partie qui n'en avait pas accepté le risque.", "Vérifiez si le contrat écarte cette faculté et si c'est voulu.", coupe(pImp), refs("cc1195")));

  if (preavis !== null && preavis < 60) out.push(c("Préavis de rupture", "verifier", `Préavis de ${preavis} jours. Entre professionnels, rompre brutalement une relation commerciale établie sans préavis écrit suffisant engage la responsabilité de son auteur ; un préavis de dix-huit mois met à l'abri d'un grief sur la durée.`,
    "Pour une relation ancienne, appréciez si le préavis contractuel est suffisant.", null, refs("ccom442-1")));

  if (!/droit fran[çc]ais|loi fran[çc]aise|tribunal de commerce|tribunaux? (?:comp[ée]tents?|de )|juridiction/i.test(texte))
    out.push(c("Droit applicable et juridiction", "verifier", "Aucune clause de droit applicable ni de juridiction compétente repérée.", "Ajoutez une clause attributive de compétence et de droit applicable.", null, []));

  out.sort((a, b) => ORDRE[a.niveau] - ORDRE[b.niveau]);
  if (!out.some((x) => x.niveau !== "ok")) out.push(c("Synthèse", "ok", "Aucun point sensible repéré par les règles de l'application.", "Cela ne vaut pas validation juridique.", null, []));
  return out;
}

/** Texte à coller dans le Projet claude.ai (connecteur Légifrance activé) avec le contrat en pièce jointe. */
export const demandeClaude = (nomContrat: string) =>
  `Contrôle de conformité du contrat « ${nomContrat} » (document joint), droit français.\n1) Parcours le contrat clause par clause.\n2) Pour chaque clause à risque (clauses abusives ou déséquilibrées, reconduction tacite, préavis, pénalités, limitation de responsabilité, délais de paiement, indexation, rupture), cherche dans Légifrance les textes applicables ET la jurisprudence pertinente (Cour de cassation, cours d'appel), et cite pour chacune sa référence exacte et son lien Légifrance.\n3) Ne cite aucun texte ni aucune décision que tu n'as pas retrouvé et lu ; si tu n'en trouves pas, dis-le.\n4) Rends un tableau : clause | extrait exact | risque (faible/moyen/élevé) | texte ou décision applicable | recommandation de rédaction.\n5) Termine par les 3 points à négocier en priorité.`;

export function rapportMarkdown(nomContrat: string, constats: Constat[]) {
  const l = [`# Contrôle de conformité – ${nomContrat}`, "", `_Contrôle indicatif par règles (droit français), articles relus sur Légifrance le ${DATE_VERIFICATION}. Aucune jurisprudence recherchée. Ne remplace pas un avis juridique._`, ""];
  for (const x of constats) {
    l.push(`## ${NIVEAUX[x.niveau]} – ${x.clause}`, x.probleme, `**Recommandation** : ${x.recommandation}`);
    if (x.extrait) l.push(`> ${x.extrait}`);
    for (const [lib, url] of x.references) l.push(`- [${lib}](${url})`);
    l.push("");
  }
  return l.join("\n");
}
