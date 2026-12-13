import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import logoAsset from "@/assets/nova-serenity-logo.png.asset.json";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/lib/useAuth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Connexion — Nova Signal CRM" },
      {
        name: "description",
        content:
          "Connectez-vous à Nova Signal, le CRM alimenté par les actualités LinkedIn et les emails commerciaux générés par IA.",
      },
      { property: "og:title", content: "Connexion — Nova Signal CRM" },
      {
        property: "og:description",
        content: "Accédez à votre CRM augmenté : contacts, pipeline, veille LinkedIn et emails IA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [resetSent, setResetSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && session) void navigate({ to: "/" });
  }, [loading, session, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setResetSent(true);
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Consultez votre boîte email pour confirmer votre inscription avant de vous connecter.");
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        void navigate({ to: "/" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'authentification");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error("Connexion Google indisponible.");
      return;
    }
    if (result.redirected) return;
    void navigate({ to: "/" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy px-4">
      <div className="panel gold-glow w-full max-w-md p-8">
        <div className="flex items-center gap-4">
          <img src={logoAsset.url} alt="Nova" className="h-14 w-24 object-contain object-left" />
          <div className="border-l border-border pl-4">
            <p className="font-display text-2xl font-semibold text-foreground">Signal</p>
            <p className="mt-1 text-xs uppercase tracking-[0.16em] text-muted-foreground">CRM augmenté</p>
          </div>
        </div>

        {mode === "forgot" ? <h1 className="mt-6 font-display text-xl">Mot de passe oublié</h1> : null}
        {resetSent ? <p role="status" className="mt-4 text-sm text-muted-foreground">Si un compte correspond à cette adresse, vous recevrez un lien pour réinitialiser votre mot de passe.</p> : null}
        <form onSubmit={submit} className="mt-8 space-y-4">
          <div>
            <label className="text-xs uppercase tracking-wide text-muted-foreground" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          {mode !== "forgot" ? <div>
            <label className="text-xs uppercase tracking-wide text-muted-foreground" htmlFor="password">
              Mot de passe
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div> : null}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "Veuillez patienter…" : mode === "forgot" ? "Envoyer le lien" : mode === "signin" ? "Se connecter" : "Créer mon compte"}
          </button>
        </form>

        {mode === "signin" ? <button type="button" onClick={() => { setMode("forgot"); setResetSent(false); }} className="mt-2 w-full text-sm text-primary">Mot de passe oublié ?</button> : null}
        {mode !== "forgot" ? <button
          onClick={google}
          className="mt-3 w-full rounded-lg border border-border bg-secondary px-4 py-2 text-sm text-foreground transition-colors hover:bg-accent"
        >
          Continuer avec Google
        </button> : null}

        <button
          onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setResetSent(false); }}
          className="mt-6 w-full text-center text-xs text-muted-foreground hover:text-foreground"
        >
          {mode === "forgot" ? "Retour à la connexion" : mode === "signin" ? "Pas encore de compte ? S'inscrire" : "Déjà inscrit ? Se connecter"}
        </button>
      </div>
    </div>
  );
}
