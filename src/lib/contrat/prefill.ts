// Pré-remplissage d'un contrat à partir de son texte, par règles (sans IA, sans réseau).
// Chaque valeur trouvée est accompagnée de la phrase du contrat qui la justifie (« preuves »). Ce qui est incertain
// reste vide ou est signalé dans « points à vérifier » : rien n'est inventé.
import { ajouterJours, ajouterMois, enIso, formaterDate, lireDate, sansAccents, versDate, ecartJours, type IsoDate } from "./dates";
import { valider, VERSION_SCHEMA, type ResultatAnalyse } from "./schema";

const MOIS: Record<string, number> = Object.fromEntries(["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"].map((m, i) => [m, i + 1]));
const NOMBRES: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, "dix-huit": 18, vingt: 20, "vingt-quatre": 24, trente: 30, "trente-six": 36, "quarante-cinq": 45, soixante: 60, "quatre-vingt-dix": 90, "cent vingt": 120 };
const UNITES: Record<string, number> = { jour: 1, jours: 1, semaine: 7, semaines: 7, mois: 30, an: 365, ans: 365, année: 365, années: 365 };
const NOMBRE = String.raw`(?<n>\d+|[a-zéèêûîô\- ]{2,22}?)(?:\s*\(\s*(?<np>\d+)\s*\))?`;
const RE_DATE = /(?<j>\d{1,2})\s*(?:er)?\s+(?<m>janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+(?<a>\d{4})|(?<j2>\d{1,2})[/.\-](?<m2>\d{1,2})[/.\-](?<a2>\d{4})/giu;
const INDICES: [string, RegExp][] = [["Syntec", /syntec/i], ["ICC", /\bICC\b|co[ûu]t de la construction/i], ["ILC", /\bILC\b|loyers commerciaux/i], ["ILAT", /\bILAT\b/i],
  ["IPC", /\bIPC\b|prix à la consommation/i], ["IPAMPA", /IPAMPA/i], ["Indice du coût horaire du travail", /co[ûu]t horaire du travail|\bICHT\b/i]];
export const ACTIVITE_MOTS: Record<string, string[]> = {
  Accueil: ["hôtesse", "hotesse", "accueil", "standard", "visiteurs", "réception", "reception"],
  Conciergerie: ["conciergerie", "concierge", "multiservices", "multi-services", "services aux occupants"],
  Hospitalité: ["hospitalité", "hospitality", "café", "événementiel", "evenementiel", "traiteur", "accueil premium", "restauration"],
};

const rx = (source: string, flags = "iu") => new RegExp(source, flags);
const compte = (texte: string, mot: string) => texte.split(mot).length - 1;

/** Découpe en phrases/lignes (la citation d'une preuve = la phrase entière). */
export function phrases(texte: string): string[] {
  return texte.split(/(?<=[.;!?])\s+(?=[A-ZÀ-Ý\d«"(-])|\n+/).map((m) => (m ?? "").trim()).filter((m) => m.length > 3);
}

export function trouverDates(phrase: string): IsoDate[] {
  const dates: IsoDate[] = [];
  for (const m of phrase.matchAll(RE_DATE)) {
    const g = m.groups!;
    const [a, mo, j] = g["j"] ? [Number(g["a"]), MOIS[sansAccents(g["m"]!).toLowerCase()]!, Number(g["j"])] : [Number(g["a2"]), Number(g["m2"]), Number(g["j2"])];
    const iso = `${String(a).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
    const d = lireDate(iso);
    if (d) dates.push(d);
  }
  return dates;
}

const coupe = (p: string, n = 320) => { const t = p.replace(/\s+/g, " ").trim(); return t.length <= n ? t : `${t.slice(0, n - 1)}…`; };
function premiere(phs: string[], motifs: RegExp[]): [string | null, RegExpMatchArray | null] {
  for (const p of phs) for (const motif of motifs) { const m = p.match(motif); if (m) return [p, m]; }
  return [null, null];
}
function nombre(texte: string | undefined, parentheses?: string): number | null {
  if (parentheses) return Number(parentheses);
  if (!texte) return null;
  const t = texte.trim().toLowerCase();
  return /^\d+$/.test(t) ? Number(t) : NOMBRES[t] ?? null;
}

const NOM = String.raw`([A-ZÀ-Ý][\p{L}\p{N}_&’'.\-]*(?:\s+(?:[A-ZÀ-Ý&][\p{L}\p{N}_&’'.\-]*|de|du|des|d’|d'))*)`;
function client(texte: string): string | null {
  const nomRe = new RegExp(String.raw`(?:\b(?:SAS|SARL|SASU|EURL|SA|SCI|SNC|SELARL)\b|[Ss]oci[ée]t[ée])\s+(?:(?:anonyme|par actions simplifi[ée]e|[àa] responsabilit[ée] limit[ée]e)\s+)?(?:\b(?:SAS|SARL|SASU|EURL|SA|SCI|SNC)\b\s+)?${NOM}`, "gu");
  const repere = /ci[- ]apr[èe]s[^«"“\n]{0,40}[«"“]\s*(?:le |la |l[’'])?\s*(Client|Donneur d.ordre|B[ée]n[ée]ficiaire|Preneur)/giu;
  for (const m of texte.matchAll(repere)) {
    const avant = texte.slice(Math.max(0, m.index! - 320), m.index!);
    const cands = [...avant.matchAll(nomRe)].map((x) => x[1]!);
    if (cands.length) {
      const nom = cands[cands.length - 1]!.split(/,|\bau capital\b|\bdont\b|\bimmatricul|\bsituée?\b/)[0]!.trim().replace(/^[ .-]+|[ .-]+$/g, "");
      if (nom.length >= 2 && nom.length <= 60) return nom;
    }
  }
  return null;
}

function sites(texte: string): [string, string][] {
  const trouves: [string, string][] = [];
  const re = /^\s*(?:[-•*]\s*)?(?:Site|Établissement|Etablissement|Immeuble)\s*(?:n°\s*\d+\s*)?[:–-]\s*([^\n,;(]{3,60})/gimu;
  for (const m of texte.matchAll(re)) {
    const nom = m[1]!.trim().replace(/^[ .]+|[ .]+$/g, "");
    if (nom && !trouves.some(([s]) => s.toLowerCase() === nom.toLowerCase())) trouves.push([nom, m[0].trim()]);
  }
  return trouves;
}

function siteUnique(phs: string[]): [string | null, string | null] {
  const mot = String.raw`[«"“]?([A-ZÀ-Ý][\p{L}\p{N}_’'\-]*(?:\s+[A-ZÀ-Ý][\p{L}\p{N}_’'\-]*){0,3})`;
  const [p, m] = premiere(phs, [new RegExp(String.raw`\b(?:sur le|du|au|le)\s+site\s+(?:de |du |d[’'])?${mot}`, "u"), new RegExp(String.raw`\b(?:locaux|immeuble|tour)\s+(?:de |du |d[’'])?${mot}`, "u")]);
  return m ? [m[1]!.trim(), p] : [null, null];
}

function activite(texte: string): [string | null, Record<string, number>] {
  const bas = texte.toLowerCase();
  const scores = Object.fromEntries(Object.entries(ACTIVITE_MOTS).map(([a, mots]) => [a, mots.reduce((t, mot) => t + compte(bas, mot), 0)]));
  const ordre = Object.entries(scores).sort((x, y) => y[1] - x[1]);
  const [a1, s1] = ordre[0]!; const s2 = ordre[1]![1];
  return s1 >= 2 && s1 >= s2 + 2 ? [a1, scores] : [null, scores];
}

type MontantLu = { valeur: number; ht: boolean; per: string | null; phrase: string };
function montants(phs: string[]): MontantLu[] {
  const res: MontantLu[] = [];
  for (const p of phs) {
    for (const m of p.matchAll(/(\d{1,3}(?:[\s  .]\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(?:€|euros?|EUR)\b(\s*(?:HT|H\.T\.|hors taxes?))?/giu)) {
      const valeur = Number(m[1]!.replace(/[\s  .]/g, "").replace(",", "."));
      const ctx = sansAccents(p.toLowerCase());
      const per = /par mois|mensuel|\/ ?mois|chaque mois/.test(ctx) ? "mensuel" : /par trimestre|trimestriel|\/ ?trimestre/.test(ctx) ? "trimestriel"
        : /par an|annuel|\/ ?an\b|annee/.test(ctx) ? "annuel" : /forfait unique|une seule fois|ponctuel/.test(ctx) ? "ponctuel" : null;
      res.push({ valeur, ht: Boolean(m[2]), per, phrase: p });
    }
  }
  return res;
}

function duree(phs: string[]): [number | null, string | null] {
  const [p, m] = premiere(phs, [rx(String.raw`dur[ée]e\s+(?:initiale\s+)?(?:de|d[’'])\s*${NOMBRE}\s*(?<u>mois|ans?|ann[ée]es?)\b`), rx(String.raw`pour\s+une\s+dur[ée]e\s+(?:de|d[’'])\s*${NOMBRE}\s*(?<u>mois|ans?|ann[ée]es?)\b`)]);
  if (!m) return [null, null];
  const n = nombre(m.groups!["n"], m.groups!["np"]);
  return n === null ? [null, p] : [m.groups!["u"]!.toLowerCase() === "mois" ? n : n * 12, p];
}

export function analyserTexte(texte: string, aujourdhui: IsoDate = new Date().toISOString().slice(0, 10)): ResultatAnalyse {
  const phs = phrases(texte);
  const brut: Record<string, unknown> = { version_schema: VERSION_SCHEMA, devise: "EUR" };
  const preuves: Record<string, string> = {};
  const points: string[] = ["Champs pré-remplis automatiquement par lecture du texte (sans IA) : relisez chacun en vous appuyant sur la citation affichée à côté."];
  const debut = texte.slice(0, 700).toLowerCase();

  if (/\bavenant\b/.test(debut)) {
    brut["type_document"] = "avenant";
    const m = texte.slice(0, 1500).match(/avenant\s*(?:n°|numéro|no|n o)?\s*(\d+)/i);
    brut["numero_avenant"] = m ? Number(m[1]) : null;
    const [, mp] = premiere(phs, [rx(String.raw`contrat\s+(?:cadre\s+)?(?:n°|r[ée]f[ée]rence|r[ée]f\.?)\s*:?\s*([\w\-/]+)`)]);
    brut["contrat_parent"] = mp ? mp[1] : null;
  } else brut["type_document"] = "contrat";

  brut["client"] = client(texte);
  if (!brut["client"]) points.push("Client non identifié dans le texte : à saisir.");

  const lieux = sites(texte);
  const [siteU] = siteUnique(phs);
  if (lieux.length >= 2) {
    brut["multi_site"] = true;
    brut["sites_detectes"] = lieux.map(([s, p]) => ({ site: s, preuve: coupe(p) }));
    points.push(`${lieux.length} sites repérés dans le texte : le contrat doit être scindé ; les montants par site ne sont pas déduits.`);
  } else {
    brut["multi_site"] = false; brut["sites_detectes"] = [];
    brut["site"] = lieux[0]?.[0] ?? siteU;
    if (!brut["site"]) points.push("Site non identifié dans le texte : à saisir.");
  }

  const [act, scores] = activite(texte);
  if (act) {
    brut["activite"] = act;
    const mots = ACTIVITE_MOTS[act]!;
    const note = (ph: string) => mots.reduce((t, mot) => t + compte(ph.toLowerCase(), mot), 0);
    const meilleur = phs.reduce<string | null>((b, ph) => (b === null || note(ph) > note(b) || (note(ph) === note(b) && ph.length < 400 && b.length >= 400) ? ph : b), null);
    if (meilleur) preuves["activite"] = coupe(meilleur);
  } else points.push(`Activité non tranchée (Accueil / Conciergerie / Hospitalité) : à choisir vous-même. Mots repérés : ${Object.entries(scores).map(([a, n]) => `${a} ${n}`).join(", ")}.`);

  const tous = montants(phs);
  const ht = tous.filter((m) => m.ht).length ? tous.filter((m) => m.ht) : tous;
  if (ht.length) {
    const distincts = [...new Set(ht.map((m) => m.valeur))].sort((a, b) => a - b);
    const choisi = ht[0]!;
    if (!brut["multi_site"]) {
      brut["montant_ht"] = choisi.valeur; brut["periodicite"] = choisi.per; preuves["montant_ht"] = coupe(choisi.phrase);
      if (!choisi.ht) points.push("Montant trouvé sans mention « HT » : vérifiez s'il est hors taxes.");
      if (choisi.per === null) points.push("Périodicité du montant non lisible : à préciser (mensuel, trimestriel, annuel).");
    }
    if (distincts.length > 1) points.push(`Plusieurs montants dans le texte (${distincts.slice(0, 6).join(", ")}) : vérifiez lequel est la redevance.`);
    if (brut["multi_site"]) points.push("Contrat multi-site : aucun montant n'est réparti automatiquement, saisissez-les par site.");
  } else points.push("Aucun montant en euros trouvé : à saisir.");

  const [pEff] = premiere(phs, [rx(String.raw`prend effet|prendra effet|entre en vigueur|[àa] compter du|date d[’']effet|d[èe]s le`)]);
  const dEff = pEff ? trouverDates(pEff)[0] ?? null : null;
  const [pEch] = premiere(phs, [rx(String.raw`jusqu[’']au|expire le|prend fin le|arrive[a-z]* [àa] terme|prendra fin le|expirera le|[ée]ch[ée]ance|se terminera le`)]);
  const dEch = pEch && !/pr[ée]avis/i.test(pEch) ? trouverDates(pEch)[0] ?? null : null;
  brut["date_effet"] = dEff; brut["date_echeance"] = dEch;
  if (dEch && pEch) preuves["date_echeance"] = coupe(pEch);
  const [dur, pDuree] = duree(phs);
  brut["duree_mois"] = dur;
  if (dur === null && dEff && dEch) { brut["duree_mois"] = Math.max(1, Math.round((ecartJours(dEff, dEch) + 1) / 30.4375)); points.push("Durée déduite des dates d'effet et d'échéance."); }
  if (dEff && dur && !dEch) {
    const calc = ajouterJours(ajouterMois(dEff, dur), -1);
    brut["date_echeance"] = calc; preuves["date_echeance"] = coupe(pDuree ?? "");
    points.push(`Échéance CALCULÉE (${formaterDate(calc)}) = date d'effet + durée − 1 jour : aucune date de fin n'est écrite, à confirmer.`);
  }
  if (!dEff) points.push("Date d'effet non trouvée : à saisir.");
  if (!brut["date_echeance"]) points.push("Date d'échéance non trouvée (contrat à durée indéterminée ?) : à saisir.");

  const [pRec] = premiere(phs, [rx(String.raw`tacite reconduction|reconduit(?:e|s)? tacitement|reconduction tacite|renouvel[ée]e? tacitement`), rx(String.raw`ne sera pas reconduit|sans reconduction|aucune reconduction|prendra fin de plein droit`)]);
  if (pRec) {
    const negatif = /ne sera pas reconduit|sans (?:tacite )?reconduction|aucune reconduction|de plein droit/i.test(pRec) && !/tacite/i.test(pRec);
    brut["reconduction_tacite"] = !negatif;
    preuves["reconduction_tacite"] ??= coupe(pRec);
    const [, mr] = premiere(phs, [rx(String.raw`p[ée]riodes?\s+(?:successives?\s+)?(?:de|d[’'])\s*${NOMBRE}\s*(?<u>mois|ans?|ann[ée]es?)\b`), rx(String.raw`reconduit\w*\s+(?:pour|par)\s+(?:des\s+)?(?:p[ée]riodes?\s+)?(?:successives?\s+)?(?:de|d[’'])\s*${NOMBRE}\s*(?<u>mois|ans?|ann[ée]es?)\b`)]);
    if (mr) { const n = nombre(mr.groups!["n"], mr.groups!["np"]); if (n) brut["duree_reconduction_mois"] = mr.groups!["u"]!.toLowerCase() === "mois" ? n : n * 12; }
  } else brut["reconduction_tacite"] = null;

  const [pPre, mPre] = premiere(phs, [rx(String.raw`pr[ée]avis\s+(?:minimum\s+|minimal\s+)?(?:de|d[’'])\s*${NOMBRE}\s*(?<u>jours|semaines?|mois)\b`),
    rx(String.raw`${NOMBRE}\s*(?<u>jours|semaines?|mois)\s+(?:au moins\s+)?avant\s+(?:l[’'])?(?:[ée]ch[ée]ance|le terme|la fin)`)]);
  if (mPre) {
    const n = nombre(mPre.groups!["n"], mPre.groups!["np"]);
    const jours = n === null ? null : n * (UNITES[mPre.groups!["u"]!.toLowerCase()] ?? 1);
    if (jours) {
      brut["preavis_denonciation_jours"] = jours; preuves["preavis_denonciation_jours"] = coupe(pPre ?? "");
      if (mPre.groups!["u"]!.toLowerCase().startsWith("mois")) points.push(`Préavis exprimé en mois, converti en ${jours} jours (mois de 30 jours) : vérifiez la date limite exacte.`);
    }
  } else points.push("Préavis de dénonciation non trouvé : à saisir.");

  const [pIdx] = premiere(phs, [rx(String.raw`index(?:ation|[ée]e?s?|er)(?![\p{L}\p{N}_])|revalorisation|clause de r[ée]vision|r[ée]vis[ée]e?s?\s+(?:chaque|annuellement)|\bsyntec\b`)]);
  const idx: Record<string, string | null> = { indice: null, formule: null, date_revision: null, indice_reference: null };
  if (pIdx) {
    preuves["indexation"] = coupe(pIdx);
    const i = phs.indexOf(pIdx);
    const zone = phs.slice(Math.max(0, i - 1), i + 4).join(" ");
    for (const [nom, motif] of INDICES) if (motif.test(zone)) { idx["indice"] = nom; break; }
    const mf = zone.match(/P1\s*=\s*P0[^.\n]{0,120}/); if (mf) idx["formule"] = mf[0].trim().replace(/^[ .]+|[ .]+$/g, "");
    const mref = zone.match(/(?:indice|valeur)\s+(?:de r[ée]f[ée]rence|initial|de base)[^.;\n]{0,120}/i); if (mref) idx["indice_reference"] = mref[0].trim().replace(/^[ .]+|[ .]+$/g, "");
    const dIdx = trouverDates(zone)[0];
    if (dIdx) idx["date_revision"] = dIdx;
    else if (dEff && /date anniversaire|chaque ann[ée]e|annuellement/i.test(zone)) {
      const eff = versDate(dEff);
      let annee = Number(aujourdhui.slice(0, 4));
      const make = (an: number) => enIso(new Date(Date.UTC(an, eff.getUTCMonth(), Math.min(eff.getUTCDate(), 28))));
      let prochaine = make(annee);
      while (prochaine <= aujourdhui) prochaine = make(++annee);
      idx["date_revision"] = prochaine;
      points.push(`Date de révision CALCULÉE (${formaterDate(prochaine)}) : prochaine date anniversaire de la date d'effet. À confirmer.`);
    }
    if (!idx["indice"]) points.push("Clause de révision trouvée mais indice non reconnu : à saisir. Aucune valeur d'indice n'est déduite.");
  }
  brut["indexation"] = idx;
  brut["preuves"] = Object.fromEntries(Object.entries(preuves).filter(([, v]) => v));
  brut["points_a_verifier"] = points;
  const { donnees, erreurs } = valider(brut);
  return { donnees, brut, jsonTexte: JSON.stringify(brut, null, 2), erreurs };
}
