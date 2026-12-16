import { describe, expect, test } from "bun:test";
import { dealLossError, weightedAmount } from "../lib/pipeline";

describe("pipeline pondéré", () => {
  test("une proposition de 10 000 € compte pour 5 000 €", () => {
    expect(weightedAmount(10000, "proposition")).toBe(5000);
  });
  test("une opportunité gagnée compte pour 100 % et une perdue pour 0 %", () => {
    expect(weightedAmount(10000, "gagné")).toBe(10000);
    expect(weightedAmount(10000, "perdu")).toBe(0);
  });
  test("le motif de perte est obligatoire uniquement à l’étape perdu", () => {
    expect(dealLossError("perdu", "  ")).toBe("Indiquez le motif de perte.");
    expect(dealLossError("perdu", "Budget reporté")).toBeNull();
    expect(dealLossError("proposition", null)).toBeNull();
  });
});
