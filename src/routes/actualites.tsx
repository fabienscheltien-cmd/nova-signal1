import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanies, fetchNews } from "@/lib/crm";
import { connectorStatus, fetchLinkedInFeed } from "@/lib/connectors.functions";

export const Route = createFileRoute("/actualites")({
  head: () => ({
    meta: [
      { title: "Fil d'actualités LinkedIn — Nova Signal CRM" },
      {
        name: "description",
        content:
          "Centralisez les signaux LinkedIn de vos comptes cibles et transformez chaque actualité en email commercial.",
      },
      { property: "og:title", content: "Fil d'actualités LinkedIn — Nova Signal CRM" },
      { property: "og:description", content: "Signaux LinkedIn de vos comptes cibles, prêts à être exploités." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewsPage,
});

const inputCls =
  "w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

function NewsPage() {
  const qc = useQueryClient();
  const news = useQuery({ queryKey: ["news"], queryFn: fetchNews });
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });

  const statusFn = useServerFn(connectorStatus);
  const status = useQuery({ queryKey: ["connector-status"], queryFn: () => statusFn({}) });

  const linkedinFn = useServerFn(fetchLinkedInFeed);
  const [form, setForm] = useState({ author: "", content: "", url: "", company_id: "" });

  const sync = useMutation({
    mutationFn: async () => {
      const result = await linkedinFn({});
      if (!result.connected) throw new Error("Connecteur LinkedIn non relié.");
      if (result.items.length === 0) return 0;
      const { error } = await supabase.from("news_items").insert(
        result.items.map((item) => ({
          source: "linkedin",
          author: item.author,
          content: item.content,
          url: item.url || null,
          published_at: item.published_at ?? new Date().toISOString(),
        })),
      );
      if (error) throw new Error(error.message);
      return result.items.length;
    },
    onSuccess: (count) => {
      toast.success(count ? `${count} actualité(s) importée(s)` : "Aucune nouvelle publication trouvée");
      void qc.invalidateQueries({ queryKey: ["news"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("news_items").insert({
        source: "manuel",
        author: form.author || null,
        content: form.content,
        url: form.url || null,
        company_id: form.company_id || null,
        published_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Signal ajouté");
      setForm({ author: "", content: "", url: "", company_id: "" });
      void qc.invalidateQueries({ queryKey: ["news"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("news_items").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["news"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const linkedinOn = status.data?.linkedin ?? false;

  return (
    <AppShell title="Actualités" subtitle="Les signaux qui déclenchent vos emails">
      <div className="panel mb-6 flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-sm text-foreground">
            Connecteur LinkedIn :{" "}
            <span className={linkedinOn ? "text-primary" : "text-muted-foreground"}>
              {linkedinOn ? "connecté" : "non connecté"}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {linkedinOn
              ? "Synchronisez pour importer les dernières publications du compte relié."
              : "Reliez le connecteur LinkedIn pour importer automatiquement les publications."}
          </p>
        </div>
        <button
          type="button"
          disabled={!linkedinOn || sync.isPending}
          onClick={() => sync.mutate()}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {sync.isPending ? "Synchronisation…" : "Synchroniser LinkedIn"}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <form
          className="panel space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <h2 className="font-display text-xl">Ajouter un signal</h2>
          <input
            className={inputCls}
            placeholder="Auteur / source"
            value={form.author}
            onChange={(e) => setForm({ ...form, author: e.target.value })}
          />
          <textarea
            className={`${inputCls} min-h-28`}
            placeholder="Contenu de l'actualité"
            required
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="Lien"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
          />
          <select
            className={inputCls}
            value={form.company_id}
            onChange={(e) => setForm({ ...form, company_id: e.target.value })}
          >
            <option value="">Entreprise liée…</option>
            {(companies.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={create.isPending}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            Ajouter
          </button>
        </form>

        <div className="space-y-3 lg:col-span-2">
          {(news.data ?? []).map((n) => (
            <article key={n.id} className="panel p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs uppercase tracking-wide text-primary">{n.source}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(n.published_at).toLocaleDateString("fr-FR")}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-medium text-foreground">{n.author ?? "Auteur inconnu"}</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{n.content}</p>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
                <Link to="/emails" search={{ news: n.id }} className="text-primary hover:underline">
                  Rédiger un email IA →
                </Link>
                {n.url ? (
                  <a href={n.url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:underline">
                    Voir la source
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => remove.mutate(n.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  Supprimer
                </button>
              </div>
            </article>
          ))}
          {(news.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun signal pour l'instant.</p>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
