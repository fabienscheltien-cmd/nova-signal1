export const STAGE_PROBABILITIES: Record<string, number> = {
  nouveau: 0.1,
  qualifié: 0.25,
  proposition: 0.5,
  négociation: 0.75,
  gagné: 1,
  perdu: 0,
};

export function weightedAmount(amount: number, stage: string) {
  return amount * (STAGE_PROBABILITIES[stage] ?? 0);
}

export function dealLossError(stage: string, lossReason: string | null | undefined) {
  return stage === "perdu" && !lossReason?.trim() ? "Indiquez le motif de perte." : null;
}
