import { describe, test, expect } from "bun:test";
import { parseContactCsv, prepareCsvContacts, suggestCsvMapping } from "../lib/contact-csv";
describe("import CSV", () => {
  test("garde les virgules, guillemets et sauts de ligne d’une cellule", () => {
    const table = parseContactCsv('Nom,Email,Poste\r\n"Marie, Dupont",marie@example.com,"Directrice ""France""\nEurope"');
    expect(table.rows[0]).toEqual(["Marie, Dupont", "marie@example.com", 'Directrice "France"\nEurope']);
  });
  test("déduplique les emails sans tenir compte de la casse et ignore les lignes invalides", () => {
    const table = parseContactCsv('\uFEFFNom;Email\nMarie; Marie@example.com\nMarie bis;MARIE@example.com\nPaul;invalide\nSans email;');
    const result = prepareCsvContacts(table, suggestCsvMapping(table.headers));
    expect(result.valid.length).toBe(2);
    expect(result.duplicates).toBe(1);
    expect(result.issues.length).toBe(1);
    expect(result.valid[0]?.email).toBe("marie@example.com");
  });
});