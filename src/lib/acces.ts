// Périmètres d'accès : « crm » seul, ou « crm_contrats ». Les super administrateurs ont tout.
import { supabase } from "@/integrations/supabase/client";
import { withMigrationSchema } from "@/lib/migration-schema";

export const ACCES = ["crm", "crm_contrats"] as const;
export type Acces = (typeof ACCES)[number];
export const LIBELLES_ACCES: Record<Acces, string> = { crm: "CRM uniquement", crm_contrats: "CRM et contrats" };
export type MonAcces = { role: "super_admin" | "user"; acces: Acces; actif: boolean; email: string };

export const MOT_DE_PASSE_MIN = 12;

/** Règle appliquée côté serveur ET proposée côté formulaire : 12 caractères minimum, une lettre et un chiffre. */
export function motDePasseValide(mdp: string) {
  if (mdp.length < MOT_DE_PASSE_MIN) return `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`;
  if (mdp.length > 72) return "Le mot de passe ne doit pas dépasser 72 caractères.";
  if (!/[A-Za-z]/.test(mdp) || !/\d/.test(mdp)) return "Le mot de passe doit contenir au moins une lettre et un chiffre.";
  return null;
}

/** Mot de passe aléatoire de 16 caractères (tirage cryptographique, sans caractères ambigus). */
export function genererMotDePasse(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const octets = new Uint8Array(16);
  crypto.getRandomValues(octets);
  const mdp = Array.from(octets, (o) => alphabet[o % alphabet.length]).join("");
  return /\d/.test(mdp) && /[A-Za-z]/.test(mdp) ? mdp : genererMotDePasse();
}

/** Mon accès. `null` = compte connu de personne (aucun accès). Une erreur de lecture est remontée, pas masquée. */
export async function chargerMonAcces(userId: string): Promise<MonAcces | null> {
  const { data, error } = await withMigrationSchema(supabase).from("app_users").select("role,acces,actif,email").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Impossible de vérifier vos droits d'accès.");
  return data ? ({ role: data.role, acces: data.acces, actif: data.actif, email: data.email } as MonAcces) : null;
}
export const peutVoirContrats = (a: MonAcces | null | undefined) => Boolean(a && a.actif && (a.role === "super_admin" || a.acces === "crm_contrats"));
export const estSuperAdmin = (a: MonAcces | null | undefined) => Boolean(a && a.actif && a.role === "super_admin");
