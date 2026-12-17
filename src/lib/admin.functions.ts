// Administration des utilisateurs : réservée aux super administrateurs (vérifié côté serveur, jamais côté client).
// Les mots de passe sont transmis une seule fois à l'API d'administration Supabase : ils ne sont ni stockés ni journalisés.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ACCES, motDePasseValide } from "@/lib/acces";
import { withMigrationSchema } from "@/lib/migration-schema";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Contexte = { supabase: SupabaseClient<Database>; userId: string };
async function exigerSuperAdmin(context: Contexte) {
  const { data, error } = await withMigrationSchema(context.supabase).rpc("is_super_admin");
  if (error || data !== true) throw new Error("Action réservée aux super administrateurs.");
}
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return withMigrationSchema(supabaseAdmin);
}
const id = z.string().uuid();
const motDePasse = z.string().superRefine((v, ctx) => { const e = motDePasseValide(v); if (e) ctx.addIssue({ code: "custom", message: e }); });
const BAN_LONG = "876000h"; // ~100 ans : compte désactivé sans suppression

export type UtilisateurAdmin = { id: string; email: string; role: "super_admin" | "user" | null; acces: "crm" | "crm_contrats" | null; actif: boolean; derniereConnexion: string | null; creeLe: string };

export const listerUtilisateurs = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await exigerSuperAdmin(context);
  const sb = await admin();
  const [{ data: comptes, error: e1 }, { data: droits, error: e2 }] = await Promise.all([sb.auth.admin.listUsers({ page: 1, perPage: 500 }), sb.from("app_users").select("user_id,role,acces,actif")]);
  if (e1 || e2) throw new Error("Impossible de charger les utilisateurs.");
  const parId = new Map((droits ?? []).map((d) => [d.user_id, d]));
  return comptes.users.map((u): UtilisateurAdmin => {
    const d = parId.get(u.id);
    return { id: u.id, email: u.email ?? "(sans e-mail)", role: (d?.role as UtilisateurAdmin["role"]) ?? null, acces: (d?.acces as UtilisateurAdmin["acces"]) ?? null,
      actif: d ? d.actif : false, derniereConnexion: u.last_sign_in_at ?? null, creeLe: u.created_at };
  }).sort((a, b) => a.email.localeCompare(b.email));
});

export const creerUtilisateur = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ email: z.string().trim().toLowerCase().email().max(254), password: motDePasse, acces: z.enum(ACCES) }))
  .handler(async ({ data, context }) => {
    await exigerSuperAdmin(context);
    const sb = await admin();
    const { data: cree, error } = await sb.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true });
    if (error || !cree.user) throw new Error(/already|exists|registered/i.test(error?.message ?? "") ? "Cette adresse e-mail a déjà un compte : utilisez « Donner l'accès »." : "Impossible de créer le compte.");
    const { error: e2 } = await sb.from("app_users").upsert({ user_id: cree.user.id, email: data.email, role: "user", acces: data.acces, actif: true, created_by: context.userId });
    if (e2) { await sb.auth.admin.deleteUser(cree.user.id); throw new Error("Compte non créé : les droits n'ont pas pu être enregistrés."); }
    return { id: cree.user.id };
  });

/** Cible modifiable : un utilisateur « simple » (jamais un super administrateur, jamais soi-même). */
async function cibleSimple(sb: Awaited<ReturnType<typeof admin>>, cible: string, moi: string) {
  if (cible === moi) throw new Error("Vous ne pouvez pas modifier votre propre compte ici.");
  const { data } = await sb.from("app_users").select("role").eq("user_id", cible).maybeSingle();
  if (data?.role === "super_admin") throw new Error("Un super administrateur ne se modifie pas depuis cet écran.");
}

export const definirAcces = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: id, acces: z.enum(ACCES) }))
  .handler(async ({ data, context }) => {
    await exigerSuperAdmin(context);
    const sb = await admin();
    await cibleSimple(sb, data.userId, context.userId);
    const { data: compte } = await sb.auth.admin.getUserById(data.userId);
    if (!compte.user?.email) throw new Error("Compte introuvable.");
    const { error } = await sb.from("app_users").upsert({ user_id: data.userId, email: compte.user.email, role: "user", acces: data.acces, actif: true, created_by: context.userId });
    if (error) throw new Error("Impossible de modifier l'accès.");
    await sb.auth.admin.updateUserById(data.userId, { ban_duration: "none" });
    return { saved: true };
  });

export const definirActif = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: id, actif: z.boolean() }))
  .handler(async ({ data, context }) => {
    await exigerSuperAdmin(context);
    const sb = await admin();
    await cibleSimple(sb, data.userId, context.userId);
    const { error } = await sb.from("app_users").update({ actif: data.actif }).eq("user_id", data.userId);
    if (error) throw new Error("Impossible de modifier le compte.");
    const { error: e2 } = await sb.auth.admin.updateUserById(data.userId, { ban_duration: data.actif ? "none" : BAN_LONG });
    if (e2) throw new Error("Droits modifiés, mais la connexion n'a pas pu être bloquée : réessayez.");
    return { saved: true };
  });

export const reinitialiserMotDePasse = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: id, password: motDePasse }))
  .handler(async ({ data, context }) => {
    await exigerSuperAdmin(context);
    const sb = await admin();
    await cibleSimple(sb, data.userId, context.userId);
    const { error } = await sb.auth.admin.updateUserById(data.userId, { password: data.password });
    if (error) throw new Error("Impossible de changer le mot de passe.");
    return { saved: true };
  });

export const supprimerUtilisateur = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: id }))
  .handler(async ({ data, context }) => {
    await exigerSuperAdmin(context);
    const sb = await admin();
    await cibleSimple(sb, data.userId, context.userId);
    const { error } = await sb.auth.admin.deleteUser(data.userId);
    if (error) throw new Error("Impossible de supprimer le compte.");
    return { saved: true };
  });
