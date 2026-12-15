export type CsvTable = { headers: string[]; rows: string[][] };
export const CSV_FIELDS = ["full_name", "email", "title", "phone", "linkedin_url"] as const;
export type CsvField = typeof CSV_FIELDS[number];
export type CsvContact = Record<CsvField, string>;
export type CsvMapping = Partial<Record<CsvField, number>>;

// Quoted delimiters, escaped quotes and newlines are kept intact.
export function parseContactCsv(text: string): CsvTable {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/)[0] ?? "";
  let quoted = false;
  let commas = 0;
  let semicolons = 0;
  for (const char of firstLine) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === ",") commas++;
    else if (!quoted && char === ";") semicolons++;
  }
  const delimiter = semicolons > commas ? ";" : ",";
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && char === delimiter) { row.push(cell.trim()); cell = ""; }
    else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some(Boolean)) records.push(row);
      row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("Une cellule entre guillemets n’est pas fermée.");
  row.push(cell.trim());
  if (row.some(Boolean)) records.push(row);
  const headers = records.shift() ?? [];
  if (!headers.length || !records.length) throw new Error("Le fichier doit contenir un en-tête et au moins un contact.");
  if (records.length > 500) throw new Error("Importez au maximum 500 contacts à la fois.");
  if (records.some((r) => r.length !== headers.length)) throw new Error("Certaines lignes n’ont pas le même nombre de colonnes que l’en-tête.");
  return { headers, rows: records };
}

export function suggestCsvMapping(headers: string[]): CsvMapping {
  const aliases: Record<CsvField, string[]> = {
    full_name: ["nom", "nom complet", "name", "full_name"],
    email: ["email", "e-mail", "courriel"], title: ["poste", "title", "fonction"],
    phone: ["telephone", "phone", "tel"], linkedin_url: ["linkedin", "linkedin_url", "url linkedin"],
  };
  const mapping: CsvMapping = {};
  for (const field of CSV_FIELDS) {
    const index = headers.findIndex((h) => aliases[field].includes(h.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()));
    if (index >= 0) mapping[field] = index;
  }
  return mapping;
}

export function prepareCsvContacts(table: CsvTable, mapping: CsvMapping) {
  if (mapping.full_name === undefined) throw new Error("Associez la colonne Nom complet.");
  const valid: CsvContact[] = [];
  const issues: string[] = [];
  const emails = new Set<string>();
  let duplicates = 0;
  table.rows.forEach((row, i) => {
    const value = (field: CsvField) => { const index = mapping[field]; return index === undefined ? "" : (row[index] ?? "").trim(); };
    const contact = { full_name: value("full_name"), email: value("email").toLowerCase(), title: value("title"), phone: value("phone"), linkedin_url: value("linkedin_url") };
    if (!contact.full_name || (contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email))) {
      issues.push(`Ligne ${i + 2} : ${!contact.full_name ? "nom manquant" : "email invalide"}.`); return;
    }
    if (contact.email && emails.has(contact.email)) { duplicates++; return; }
    if (contact.email) emails.add(contact.email);
    valid.push(contact);
  });
  return { valid, issues, duplicates };
}