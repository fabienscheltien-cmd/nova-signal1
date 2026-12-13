import { describe, expect, test } from "bun:test";
import { isRecoveryLink, passwordError } from "../lib/password-recovery";

describe("Réinitialisation du mot de passe", () => {
  test("seul un lien de récupération permet le formulaire", () => {
    expect(isRecoveryLink("#access_token=test&type=recovery")).toBe(true);
    expect(isRecoveryLink("#type=signup")).toBe(false);
    expect(isRecoveryLink("")).toBe(false);
  });
  test("un mot de passe trop court est refusé", () => {
    expect(passwordError("abc", "abc")).not.toBeNull();
  });
  test("les deux mots de passe doivent correspondre", () => {
    expect(passwordError("long-enough", "different")).not.toBeNull();
    expect(passwordError("long-enough", "long-enough")).toBeNull();
  });
});