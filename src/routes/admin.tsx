import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { ACCES, LIBELLES_ACCES, genererMotDePasse, motDePasseValide, type Acces } from "@/lib/acces";
import { creerUtilisateur, definirAcces, definirActif, listerUtilisateurs, reinitialiserMotDePasse, supprimerUtilisateur, type UtilisateurAdmin } from "@/lib/admin.functions";
import { useAcces } from "@/lib/useAcces";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administration — Nova Signal CRM" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

function AdminPage() {
  const droits = useAcces();
  return (
    <AppShell title="Administration" subtitle="Utilisateurs, accès (CRM seul ou CRM + contrats) et mots de passe">
      {droits.superAdmin ? <Utilisateurs /> : <p className="text-sm text-muted-foreground">Cette page est réservée aux super administrateurs. <Link to="/" className="text-primary">Retour</Link></p>}
    </AppShell>
  );
}

function Utilisateurs() {
  const qc = useQueryClient();
  const lister = useServerFn(listerUtilisateurs);
  const creer = useServerFn(creerUtilisateur);
  const fAcces = useServerFn(definirAcces);
  const fActif = useServerFn(definirActif);
  const fMdp = useServerFn(reinitialiserMotDePasse);
  const fSuppr = useServerFn(supprimerUtilisateur);
  const liste = useQuery({ queryKey: ["admin-utilisateurs"], queryFn: () => lister() });
  const rafraichir = () => void qc.invalidateQueries({ queryKey: ["admin-utilisateurs"] });
  const onError = (e: Error) => toast.error(e.message);

  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [acces, setAcces] = useState<Acces>("crm");
  const [affiche, setAffiche] = useState<{ email: string; mdp: string } | null>(null);
  const [mdpUtilisateur, setMdpUtilisateur] = useState<Record<string, string>>({});

  const ajout = useMutation({
    mutationFn: () => creer({ data: { email, password: mdp, acces } }),
    onSuccess: () => { setAffiche({ email, mdp }); setEmail(""); setMdp(""); rafraichir(); toast.success("Compte créé"); },
    onError,
  });
  const changeAcces = useMutation({ mutationFn: (v: { userId: string; acces: Acces }) => fAcces({ data: v }), onSuccess: () => { rafraichir(); toast.success("Accès modifié"); }, onError });
  const changeActif = useMutation({ mutationFn: (v: { userId: string; actif: boolean }) => fActif({ data: v }), onSuccess: () => { rafraichir(); toast.success("Compte mis à jour"); }, onError });
  const changeMdp = useMutation({
    mutationFn: (v: { userId: string; email: string; password: string }) => fMdp({ data: { userId: v.userId, password: v.password } }),
    onSuccess: (_r, v) => { setAffiche({ email: v.email, mdp: v.password }); setMdpUtilisateur((m) => ({ ...m, [v.userId]: "" })); toast.success("Mot de passe modifié"); },
    onError,
  });
  const supprime = useMutation({ mutationFn: (userId: string) => fSuppr({ data: { userId } }), onSuccess: () => { rafraichir(); toast.success("Compte supprimé"); }, onError });

  const erreurMdp = mdp ? motDePasseValide(mdp) : null;
  const champ = "min-h-11 rounded-lg border border-border bg-background px-3 text-sm";

  return (
    <div className="space-y-6">
      {affiche ? (
        <div role="status" className="panel border-primary p-4 text-sm">
          <p className="font-semibold">Mot de passe de {affiche.email} — à transmettre maintenant</p>
          <p className="mt-2 select-all rounded bg-muted px-3 py-2 font-mono">{affiche.mdp}</p>
          <p className="mt-2 text-muted-foreground">Il ne sera plus affiché ni enregistré. Transmettez-le par un canal sûr.</p>
          <button className="mt-2 min-h-11 text-primary" onClick={() => setAffiche(null)}>Masquer</button>
        </div>
      ) : null}

      <section className="panel p-4">
        <h2 className="font-display text-lg font-semibold">Créer un utilisateur</h2>
        <form className="mt-3 grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (!erreurMdp) ajout.mutate(); }}>
          <label className="grid gap-1 text-sm">E-mail
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={champ} autoComplete="off" />
          </label>
          <label className="grid gap-1 text-sm">Accès
            <select value={acces} onChange={(e) => setAcces(e.target.value as Acces)} className={champ}>
              {ACCES.map((a) => <option key={a} value={a}>{LIBELLES_ACCES[a]}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm md:col-span-2">Mot de passe (12 caractères minimum, une lettre et un chiffre)
            <div className="flex gap-2">
              <input type="text" required value={mdp} onChange={(e) => setMdp(e.target.value)} className={`${champ} flex-1 font-mono`} autoComplete="off" />
              <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-sm" onClick={() => setMdp(genererMotDePasse())}>Générer</button>
            </div>
            {erreurMdp ? <span className="text-xs text-destructive">{erreurMdp}</span> : null}
          </label>
          <div className="md:col-span-2">
            <button type="submit" disabled={ajout.isPending || Boolean(erreurMdp) || !mdp} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {ajout.isPending ? "Création…" : "Créer le compte"}
            </button>
          </div>
        </form>
      </section>

      <section className="panel p-4">
        <h2 className="font-display text-lg font-semibold">Utilisateurs</h2>
        {liste.isPending ? <p className="mt-3 text-sm text-muted-foreground">Chargement…</p> : liste.isError ? (
          <p role="alert" className="mt-3 text-sm text-destructive">Impossible de charger les utilisateurs. <button className="text-primary" onClick={() => void liste.refetch()}>Réessayer</button></p>
        ) : (
          <ul className="mt-3 space-y-3">
            {liste.data.map((u) => <Ligne key={u.id} u={u} nouveauMdp={mdpUtilisateur[u.id] ?? ""} setNouveauMdp={(v) => setMdpUtilisateur((m) => ({ ...m, [u.id]: v }))}
              onAcces={(a) => changeAcces.mutate({ userId: u.id, acces: a })} onActif={(actif) => changeActif.mutate({ userId: u.id, actif })}
              onMdp={(password) => changeMdp.mutate({ userId: u.id, email: u.email, password })}
              onSuppr={() => { if (window.confirm(`Supprimer définitivement le compte ${u.email} ?`)) supprime.mutate(u.id); }} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function Ligne({ u, nouveauMdp, setNouveauMdp, onAcces, onActif, onMdp, onSuppr }: {
  u: UtilisateurAdmin; nouveauMdp: string; setNouveauMdp: (v: string) => void;
  onAcces: (a: Acces) => void; onActif: (actif: boolean) => void; onMdp: (mdp: string) => void; onSuppr: () => void;
}) {
  const superAdmin = u.role === "super_admin";
  const erreur = nouveauMdp ? motDePasseValide(nouveauMdp) : null;
  return (
    <li className="rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="break-all font-semibold">{u.email}</p>
          <p className="text-xs text-muted-foreground">
            {superAdmin ? "Super administrateur" : u.role === null ? "Aucun droit attribué" : u.actif ? "Actif" : "Désactivé"}
            {u.derniereConnexion ? ` · dernière connexion ${new Date(u.derniereConnexion).toLocaleDateString("fr-FR")}` : " · jamais connecté"}
          </p>
        </div>
        {superAdmin ? <span className="text-xs text-muted-foreground">Accès complet (non modifiable ici)</span> : (
          <select aria-label={`Accès de ${u.email}`} value={u.acces ?? ""} onChange={(e) => onAcces(e.target.value as Acces)} className="min-h-11 rounded-lg border border-border bg-background px-3">
            {u.acces === null ? <option value="" disabled>Choisir un accès…</option> : null}
            {ACCES.map((a) => <option key={a} value={a}>{LIBELLES_ACCES[a]}</option>)}
          </select>
        )}
      </div>
      {!superAdmin ? (
        <div className="mt-3 flex flex-wrap items-start gap-2">
          {u.role !== null ? <button className="min-h-11 rounded-lg border border-border px-3" onClick={() => onActif(!u.actif)}>{u.actif ? "Désactiver" : "Réactiver"}</button> : null}
          <div className="flex flex-1 flex-wrap gap-2">
            <input aria-label={`Nouveau mot de passe de ${u.email}`} value={nouveauMdp} onChange={(e) => setNouveauMdp(e.target.value)} placeholder="Nouveau mot de passe" className="min-h-11 min-w-48 flex-1 rounded-lg border border-border bg-background px-3 font-mono" autoComplete="off" />
            <button className="min-h-11 rounded-lg border border-border px-3" onClick={() => setNouveauMdp(genererMotDePasse())}>Générer</button>
            <button className="min-h-11 rounded-lg border border-border px-3 disabled:opacity-50" disabled={!nouveauMdp || Boolean(erreur)} onClick={() => onMdp(nouveauMdp)}>Changer le mot de passe</button>
          </div>
          <button className="min-h-11 rounded-lg border border-destructive px-3 text-destructive" onClick={onSuppr}>Supprimer</button>
          {erreur ? <p className="w-full text-xs text-destructive">{erreur}</p> : null}
        </div>
      ) : null}
    </li>
  );
}
