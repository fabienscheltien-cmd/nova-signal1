import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanies } from "@/lib/crm";

export const Route = createFileRoute("/entreprises")({
  head: () => ({
    meta: [
      { title: "Entreprises — Nova Signal CRM" },
      {
        name: "description",
        content: "Suivez les comptes cibles : secteur, site web et page LinkedIn surveillée par la veille.",
      },
      { property: "og:title", content: "Entreprises — Nova Signal CRM" },
      { property: "og:description", content: "Comptes cibles et pages LinkedIn suivies par votre CRM." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CompaniesPage,
});

function CompaniesPage() {
  const qc = useQueryClient();
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const [form, setForm] = useState({ name: "", domain: "", industry: "", linkedin_url: "" });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("companies").insert({
        name: form.name,
        domain: form.domain || null,
        industry: form.industry || null,
        linkedin_url: form.linkedin_url || null,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Entreprise ajoutée");
      setForm({ name: "", domain: "", industry: "", linkedin_url: "" });
      void qc.invalidateQueries({ queryKey: ["companies"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const input =
    "w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

  return (
    <AppShell title="Entreprises" subtitle="Vos comptes cibles">
      <div className="grid gap-4 lg:grid-cols-3">
        <form
          className="panel space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <h2 className="font-display text-xl">Nouvelle entreprise</h2>
          <input
            className={input}
            placeholder="Nom"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className={input}
            placeholder="Domaine (exemple.com)"
            value={form.domain}
            onChange={(e) => setForm({ ...form, domain: e.target.value })}
          />
          <input
            className={input}
            placeholder="Secteur"
            value={form.industry}
            onChange={(e) => setForm({ ...form, industry: e.target.value })}
          />
          <input
            className={input}
            placeholder="Page LinkedIn"
            value={form.linkedin_url}
            onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
          />
          <button
            type="submit"
            disabled={create.isPending}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            Ajouter
          </button>
        </form>

        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-2">
          {(companies.data ?? []).map((c) => (
            <article key={c.id} className="panel p-5">
              <Link
                to="/entreprises/$id"
                params={{ id: c.id }}
                className="font-display text-xl text-foreground hover:text-primary"
              >
                {c.name}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">{c.industry ?? "Secteur non renseigné"}</p>
              <p className="mt-2 text-xs text-muted-foreground">{c.domain ?? "—"}</p>
              <p className="mt-3">
                <Link
                  to="/entreprises/$id"
                  params={{ id: c.id }}
                  className="text-xs text-primary hover:underline"
                >
                  Ouvrir la fiche client & veille →
                </Link>
              </p>
              {c.linkedin_url ? (
                <a
                  href={c.linkedin_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-xs text-primary hover:underline"
                >
                  Page LinkedIn →
                </a>
              ) : null}
            </article>
          ))}
          {(companies.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune entreprise enregistrée.</p>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
