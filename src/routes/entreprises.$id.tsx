import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { labelFor } from "@/lib/labels";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { CONTACT_STATUSES, STAGES, fetchCompanies, fetchContacts, fetchDeals, fetchNews } from "@/lib/crm";
import { runCompanyWatch } from "@/lib/watch.functions";

export const Route = createFileRoute("/entreprises/$id")({
  head: () => ({
    meta: [
      { title: "Fiche client & veille automatique — Nova Signal CRM" },
      {
        name: "description",
        content:
          "Fiche client complète : veille internet et LinkedIn actualisée à chaque visite, contacts, opportunités et signaux.",
      },
      { property: "og:title", content: "Fiche client & veille automatique — Nova Signal CRM" },
      {
        property: "og:description",
        content: "Veille automatique, contacts, opportunités et signaux d'un compte cible.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CompanyDetail,
});

const selectCls =
  "rounded-lg border border-input bg-secondary px-2 py-1 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

function CompanyDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();

  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });
  const deals = useQuery({ queryKey: ["deals"], queryFn: fetchDeals });
  const news = useQuery({ queryKey: ["news"], queryFn: fetchNews });

  const company = (companies.data ?? []).find((c) => c.id === id) ?? null;
  const companyContacts = (contacts.data ?? []).filter((c) => c.company_id === id);
  const companyDeals = (deals.data ?? []).filter((d) => d.company_id === id);
  const companyNews = (news.data ?? []).filter((n) => n.company_id === id);

  const watchFn = useServerFn(runCompanyWatch);

  // Veille automatique déclenchée à chaque ouverture de la fiche client.
  const watch = useQuery({
    queryKey: ["watch", id, company?.name ?? ""],
    enabled: Boolean(company?.name),
    staleTime: 5 * 60 * 1000,
    queryFn: () => watchFn({ data: { companyName: company!.name, domain: company?.domain ?? "" } }),
  });

  const importedFor = useRef<string | null>(null);

  const importItems = useMutation({
    mutationFn: async (items: Array<{ source: string; author: string; content: string; url: string; published_at: string }>) => {
      const known = new Set(
        companyNews.map((n) => (n.url ?? n.content).toLowerCase()),
      );
      const fresh = items.filter((i) => !known.has((i.url || i.content).toLowerCase()));
      if (fresh.length === 0) return 0;
      const { error } = await supabase.from("news_items").insert(
        fresh.map((i) => ({
          company_id: id,
          source: i.source,
          author: i.author,
          content: i.content,
          url: i.url || null,
          published_at: i.published_at,
        })),
      );
      if (error) throw new Error(error.message);
      return fresh.length;
    },
    onSuccess: (count) => {
      if (count > 0) {
        toast.success(`Veille : ${count} nouveau(x) signal(aux)`);
        void qc.invalidateQueries({ queryKey: ["news"] });
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    if (!watch.data || news.isLoading) return;
    const key = `${id}:${watch.dataUpdatedAt}`;
    if (importedFor.current === key) return;
    importedFor.current = key;
    importItems.mutate(watch.data.items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch.data, watch.dataUpdatedAt, news.isLoading, id]);

  const updateContact = useMutation({
    mutationFn: async ({ contactId, status }: { contactId: string; status: string }) => {
      const { error } = await supabase.from("contacts").update({ status }).eq("id", contactId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Statut mis à jour");
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateDeal = useMutation({
    mutationFn: async ({ dealId, stage }: { dealId: string; stage: string }) => {
      const { error } = await supabase.from("deals").update({ stage }).eq("id", dealId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["deals"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (companies.isLoading) {
    return (
      <AppShell title="Fiche client">
        <p className="text-sm text-muted-foreground">Chargement…</p>
      </AppShell>
    );
  }

  if (!company) {
    return (
      <AppShell title="Fiche client">
        <p className="text-sm text-muted-foreground">Entreprise introuvable.</p>
        <Link to="/entreprises" className="mt-3 inline-block text-sm text-primary hover:underline">
          ← Retour aux entreprises
        </Link>
      </AppShell>
    );
  }

  const pipelineValue = companyDeals
    .filter((d) => d.stage !== "perdu")
    .reduce((sum, d) => sum + Number(d.amount ?? 0), 0);

  return (
    <AppShell title={company.name} subtitle={company.industry ?? "Compte cible"}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/entreprises" className="text-xs text-muted-foreground hover:text-primary">
          ← Toutes les entreprises
        </Link>
        <button
          type="button"
          onClick={() => {
            importedFor.current = null;
            void watch.refetch();
          }}
          disabled={watch.isFetching}
          className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground hover:bg-secondary disabled:opacity-50"
        >
          {watch.isFetching ? "Veille en cours…" : "Relancer la veille"}
        </button>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="panel space-y-2 p-5">
          <h2 className="font-display text-xl">Informations</h2>
          <p className="text-sm text-muted-foreground">{company.domain ?? "Domaine non renseigné"}</p>
          {company.linkedin_url ? (
            <a
              href={company.linkedin_url}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs text-primary hover:underline"
            >
              Page LinkedIn →
            </a>
          ) : null}
          <div className="gold-rule my-3" />
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Pipeline ouvert</p>
          <p className="font-display text-3xl text-primary">
            {pipelineValue.toLocaleString("fr-FR")} €
          </p>
          <p className="text-xs text-muted-foreground">
            {companyDeals.length} opportunité(s) · {companyContacts.length} contact(s) · {companyNews.length} signal(aux)
          </p>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-xl">Contacts</h2>
          <ul className="mt-3 space-y-3">
            {companyContacts.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-foreground">{c.full_name}</p>
                  <p className="text-xs text-muted-foreground">{c.title ?? c.email ?? "—"}</p>
                </div>
                <select
                  className={selectCls}
                  value={c.status}
                  onChange={(e) => updateContact.mutate({ contactId: c.id, status: e.target.value })}
                >
                  {CONTACT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {labelFor(s)}
                    </option>
                  ))}
                </select>
              </li>
            ))}
            {companyContacts.length === 0 ? (
              <li className="text-sm text-muted-foreground">Aucun contact rattaché.</li>
            ) : null}
          </ul>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-xl">Opportunités</h2>
          <ul className="mt-3 space-y-3">
            {companyDeals.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-foreground">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {Number(d.amount).toLocaleString("fr-FR")} {d.currency}
                  </p>
                </div>
                <select
                  className={selectCls}
                  value={d.stage}
                  onChange={(e) => updateDeal.mutate({ dealId: d.id, stage: e.target.value })}
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {labelFor(s)}
                    </option>
                  ))}
                </select>
              </li>
            ))}
            {companyDeals.length === 0 ? (
              <li className="text-sm text-muted-foreground">Aucune opportunité.</li>
            ) : null}
          </ul>
        </section>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl">Veille automatique</h2>
          <span className="text-xs text-muted-foreground">
            {watch.isFetching ? "Actualisation…" : "Mise à jour à chaque ouverture de la fiche"}
          </span>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {companyNews.map((n) => (
            <article key={n.id} className="panel p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs uppercase tracking-wide text-primary">{n.source}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(n.published_at).toLocaleDateString("fr-FR")}
                </span>
              </div>
              <p className="mt-2 text-sm text-foreground">{n.content}</p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                <Link to="/emails" search={{ news: n.id }} className="text-primary hover:underline">
                  Rédiger un email IA →
                </Link>
                {n.url ? (
                  <a href={n.url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:underline">
                    Source
                  </a>
                ) : null}
              </div>
            </article>
          ))}
          {companyNews.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {watch.isFetching ? "Recherche des signaux en cours…" : "Aucun signal détecté pour ce compte."}
            </p>
          ) : null}
        </div>
      </section>
    </AppShell>
  );
}
