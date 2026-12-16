import { describe, expect, test } from "bun:test";
import { contractMatchesTab, expiresWithin60, renewalTaskDate } from "../lib/contracts";

describe("contrats", () => {
  test("l’échéance à surveiller inclut aujourd’hui et 60 jours, mais pas 61", () => {
    expect(expiresWithin60("2026-12-16", "2026-12-16")).toBe(true);
    expect(expiresWithin60("2027-02-14", "2026-12-16")).toBe(true);
    expect(expiresWithin60("2027-02-15", "2026-12-16")).toBe(false);
    expect(expiresWithin60(null, "2026-12-16")).toBe(false);
  });
  test("l’onglet En attente ne retient que les signatures en attente", () => {
    expect(contractMatchesTab({ status: "en_attente_signature", end_date: null }, "en_attente", "2026-12-16")).toBe(true);
    expect(contractMatchesTab({ status: "signe", end_date: null }, "en_attente", "2026-12-16")).toBe(false);
  });
  test("le renouvellement est préparé 30 jours avant le préavis (fin − préavis − 30 j, comme le déclencheur SQL)", () => {
    expect(renewalTaskDate("2027-06-30", 60)).toBe("2027-04-01");
  });
});
