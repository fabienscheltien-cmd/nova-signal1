export function isRecoveryLink(hash: string) {
  return new URLSearchParams(hash.replace(/^#/, "")).get("type") === "recovery";
}

export function passwordError(password: string, confirmation: string) {
  if (password.length < 8) return "Utilisez au moins 8 caractères.";
  if (password !== confirmation) return "Les deux mots de passe doivent être identiques.";
  return null;
}