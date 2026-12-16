// Lecture locale du texte d'un contrat déposé (.txt, .docx). Rien ne quitte le navigateur.
// Le PDF est rangé tel quel mais son texte n'est pas extrait ici : voir MESSAGE_PDF.
export class LectureErreur extends Error {}
export const MESSAGE_PDF = "Le texte d'un PDF n'est pas lu automatiquement ici : le fichier sera rangé avec le contrat. Collez le JSON de l'analyse (Projet claude.ai), ou déposez une version .docx ou .txt pour le pré-remplissage.";
const SEUIL_TEXTE = 80;

const entites: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const decoderXml = (s: string) => s.replace(/&(?:amp|lt|gt|quot|apos);|&#(\d+);|&#x([0-9a-f]+);/gi, (m, d, h) => (d ? String.fromCodePoint(Number(d)) : h ? String.fromCodePoint(parseInt(h, 16)) : entites[m.toLowerCase()] ?? m));

/** Texte brut du `document.xml` d'un .docx : un paragraphe par ligne. */
export function texteDepuisXmlDocx(xml: string): string {
  return xml.split(/<\/w:p>/).map((p) => decoderXml(p.replace(/<w:tab\/>/g, "\t").replace(/<w:br\/>/g, "\n").replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<[^>]+>/g, (_m, t) => t ?? ""))).filter((l) => l.trim()).join("\n");
}

async function inflerBrut(donnees: Uint8Array): Promise<Uint8Array> {
  const flux = new Blob([donnees as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

/** Extrait un fichier d'une archive zip (le .docx en est une) sans dépendance externe. */
export async function lireEntreeZip(octets: Uint8Array, nom: string): Promise<Uint8Array | null> {
  const v = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  let eocd = -1;
  for (let i = octets.length - 22; i >= Math.max(0, octets.length - 65_557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd === -1) throw new LectureErreur("Ce fichier n'est pas un document Word (.docx) valide.");
  let pos = v.getUint32(eocd + 16, true);
  const total = v.getUint16(eocd + 10, true);
  for (let n = 0; n < total && pos + 46 <= octets.length && v.getUint32(pos, true) === 0x02014b50; n++) {
    const methode = v.getUint16(pos + 10, true); const taille = v.getUint32(pos + 20, true);
    const lgNom = v.getUint16(pos + 28, true); const lgExtra = v.getUint16(pos + 30, true); const lgCom = v.getUint16(pos + 32, true);
    const local = v.getUint32(pos + 42, true);
    if (new TextDecoder().decode(octets.subarray(pos + 46, pos + 46 + lgNom)) === nom) {
      const debut = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const brut = octets.subarray(debut, debut + taille);
      if (methode === 0) return brut;
      if (methode === 8) return inflerBrut(brut);
      throw new LectureErreur("Ce document Word utilise une compression non prise en charge.");
    }
    pos += 46 + lgNom + lgExtra + lgCom;
  }
  return null;
}

export type FormatLu = { texte: string; format: "txt" | "docx" };

export async function lireTexte(nom: string, contenu: Uint8Array): Promise<FormatLu> {
  const ext = nom.includes(".") ? nom.slice(nom.lastIndexOf(".")).toLowerCase() : "";
  let texte: string; let format: FormatLu["format"];
  if (ext === ".txt") {
    format = "txt";
    const sansBom = contenu[0] === 0xef && contenu[1] === 0xbb && contenu[2] === 0xbf ? contenu.subarray(3) : contenu;
    try { texte = new TextDecoder("utf-8", { fatal: true }).decode(sansBom); } catch { texte = new TextDecoder("windows-1252").decode(sansBom); }
  } else if (ext === ".docx") {
    format = "docx";
    const xml = await lireEntreeZip(contenu, "word/document.xml");
    if (!xml) throw new LectureErreur("Ce fichier .docx ne contient pas de texte lisible.");
    texte = texteDepuisXmlDocx(new TextDecoder().decode(xml));
  } else if (ext === ".pdf") throw new LectureErreur(MESSAGE_PDF);
  else if (ext === ".doc") throw new LectureErreur("Le format Word ancien (.doc) n'est pas lu : enregistrez le document en .docx.");
  else throw new LectureErreur(`Format « ${ext || "inconnu"} » non pris en charge : utilisez .pdf, .docx ou .txt.`);
  if (texte.replace(/\s/g, "").length < SEUIL_TEXTE) throw new LectureErreur("Le document contient trop peu de texte exploitable.");
  return { texte, format };
}
