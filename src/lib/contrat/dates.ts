// Dates de contrat : chaînes « AAAA-MM-JJ », calculées en UTC pour éviter tout décalage de fuseau.
export type IsoDate = string;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function sansAccents(texte: string) {
  return texte.normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

export function lireDate(valeur: unknown): IsoDate | null {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  const s = String(valeur).trim().slice(0, 10);
  if (!ISO.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

export function versDate(iso: IsoDate) {
  return new Date(`${iso}T00:00:00Z`);
}

export function enIso(d: Date): IsoDate {
  return d.toISOString().slice(0, 10);
}

/** Ajoute n mois (n peut être négatif) ; le jour est ramené à la fin du mois si besoin (31 mars − 1 mois = 28/29 février). */
export function ajouterMois(iso: IsoDate, n: number): IsoDate {
  const d = versDate(iso);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + n;
  const annee = Math.floor(total / 12);
  const mois = total - annee * 12;
  const dernier = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  return enIso(new Date(Date.UTC(annee, mois, Math.min(d.getUTCDate(), dernier))));
}

export function ajouterJours(iso: IsoDate, n: number): IsoDate {
  const d = versDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return enIso(d);
}

export function ecartJours(a: IsoDate, b: IsoDate) {
  return Math.round((versDate(b).getTime() - versDate(a).getTime()) / 86_400_000);
}

export function formaterDate(iso: IsoDate | null | undefined) {
  const d = lireDate(iso);
  return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—";
}

export function formaterMontant(valeur: number | null | undefined, devise: string | null | undefined = "EUR") {
  if (valeur === null || valeur === undefined) return "—";
  const [entier, dec] = Math.abs(valeur).toFixed(2).split(".");
  const groupes = entier!.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${valeur < 0 ? "-" : ""}${groupes},${dec} ${!devise || devise === "EUR" ? "€" : devise}`;
}

/** Identifiant logique d'un contrat : client + site + activité (insensible aux accents et à la casse). */
export function cleContrat(client: string | null, site: string | null, activite: string | null) {
  return [client, site, activite].map((p) => sansAccents(p ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()).join("|");
}

const RESERVES = new Set(["CON", "PRN", "AUX", "NUL", ...Array.from({ length: 9 }, (_, i) => `COM${i + 1}`), ...Array.from({ length: 9 }, (_, i) => `LPT${i + 1}`)]);
/** « Société Générale » → « Societe-Generale » (noms de dossiers et de fichiers). */
export function normaliser(texte: string | null | undefined, max = 40) {
  let s = sansAccents(texte ?? "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/g, "");
  if (!s) return "Inconnu";
  if (RESERVES.has(s.toUpperCase())) s += "-";
  return s;
}
export function nomBase(client: string, site: string, activite: string) {
  return [client, site, activite].map((x) => normaliser(x)).join("_");
}
export function nomFichier(client: string, site: string, activite: string, type: "contrat" | "avenant", numeroAvenant: number | null, extension: string) {
  const suffixe = type === "avenant" ? `Avenant${numeroAvenant || 1}` : "Contrat";
  const ext = extension ? (extension.startsWith(".") ? extension.toLowerCase() : `.${extension.toLowerCase()}`) : "";
  return `${nomBase(client, site, activite)}_${suffixe}${ext}`;
}
