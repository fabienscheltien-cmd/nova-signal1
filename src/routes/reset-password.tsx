import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isRecoveryLink, passwordError } from "@/lib/password-recovery";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Réinitialiser le mot de passe — Nova Signal" },
    { name: "description", content: "Choisissez un nouveau mot de passe pour votre compte Nova Signal." },
    { property: "og:title", content: "Réinitialiser le mot de passe — Nova Signal" },
    { property: "og:description", content: "Récupérez l’accès à votre CRM Nova Signal." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [state, setState] = useState<"checking" | "ready" | "invalid" | "done">("checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const recovery = isRecoveryLink(window.location.hash);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) setState("ready");
    });
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      setState((previous) => previous === "ready" ? previous : recovery && data.session && !sessionError ? "ready" : "invalid");
    });
    return () => subscription.unsubscribe();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const validation = passwordError(password, confirmation);
    if (validation) { setError(validation); return; }
    setBusy(true); setError("");
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await supabase.auth.signOut();
      setState("done");
    } catch { setError("Le mot de passe n’a pas pu être modifié. Demandez un nouveau lien si celui-ci a expiré."); }
    finally { setBusy(false); }
  }

  return <main className="flex min-h-screen items-center justify-center bg-navy px-4">
    <section className="panel w-full max-w-md space-y-5 p-6">
      <h1 className="font-display text-2xl">Nouveau mot de passe</h1>
      {state === "checking" ? <p role="status">Vérification du lien…</p> : null}
      {state === "invalid" ? <p>Ce lien est absent, invalide ou expiré. Demandez un nouveau lien depuis « Mot de passe oublié ? ».</p> : null}
      {state === "done" ? <p role="status">Votre mot de passe a été modifié. Connectez-vous avec votre nouveau mot de passe.</p> : null}
      {state === "ready" ? <form onSubmit={submit} className="space-y-4">
        <label className="block">Nouveau mot de passe<input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-md border bg-secondary p-3" /></label>
        <label className="block">Confirmer le mot de passe<input type="password" autoComplete="new-password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="mt-2 w-full rounded-md border bg-secondary p-3" /></label>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <button disabled={busy} className="w-full rounded-md bg-primary p-3 text-primary-foreground disabled:opacity-50">{busy ? "Enregistrement…" : "Enregistrer mon mot de passe"}</button>
      </form> : null}
      <Link to="/auth" className="inline-flex items-center text-sm text-primary">Retour à la connexion</Link>
    </section>
  </main>;
}