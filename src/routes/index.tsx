import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, Mail, Newspaper, Users } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { TaskOverview } from "@/components/TaskOverview";
import { fetchCompanies, fetchContacts, fetchDeals, fetchDrafts, fetchNews } from "@/lib/crm";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nova Signal — CRM piloté par les signaux LinkedIn" },
      {
        name: "description",
        content:
          "Pilotez vos contacts, votre pipeline et vos relances : les actualités LinkedIn alimentent des emails commerciaux générés par IA et envoyés via Outlook.",
      },
      { property: "og:title", content: "Nova Signal — CRM piloté par les signaux LinkedIn" },
      {
        property: "og:description",
        content: "CRM augmenté : veille LinkedIn, rédaction IA des emails commerciaux, envoi Outlook.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Stat({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Users }) {
  return (
    <div className="panel p-5 transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
        <Icon className="size-4 text-primary" />
      </div>
      <p className="mt-3 font-display text-4xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

function Dashboard() {
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const deals = useQuery({ queryKey: ["deals"], queryFn: fetchDeals });
  const news = useQuery({ queryKey: ["news"], queryFn: fetchNews });
  const drafts = useQuery({ queryKey: ["drafts"], queryFn: fetchDrafts });

  const pipelineValue = (deals.data ?? [])
    .filter((d) => d.stage !== "perdu")
    .reduce((sum, d) => sum + Number(d.amount ?? 0), 0);

  return (
    <AppShell
      title="Tableau de bord"
      subtitle="Vos signaux commerciaux du moment"
      actions={
        <Link
          to="/emails"
          className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90"
        >
          Rédiger un email IA
        </Link>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Contacts" value={String(contacts.data?.length ?? 0)} icon={Users} />
        <Stat label="Entreprises" value={String(companies.data?.length ?? 0)} icon={Building2} />
        <Stat label="Actualités" value={String(news.data?.length ?? 0)} icon={Newspaper} />
        <Stat label="Emails IA" value={String(drafts.data?.length ?? 0)} icon={Mail} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="panel p-6 lg:col-span-1">
          <h2 className="gold-rule font-display text-xl font-semibold">Pipeline</h2>
          <p className="mt-6 font-display text-4xl font-semibold text-primary">
            {pipelineValue.toLocaleString("fr-FR")} €
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {(deals.data ?? []).length} opportunité(s) en cours
          </p>
          <Link to="/pipeline" className="mt-4 inline-block text-sm text-primary hover:underline">
            Voir le pipeline →
          </Link>
        </div>

        <div className="panel p-6 lg:col-span-2">
          <h2 className="gold-rule font-display text-xl font-semibold">Derniers signaux</h2>
          <ul className="mt-6 space-y-3">
            {(news.data ?? []).slice(0, 5).map((item) => (
              <li key={item.id} className="rounded-lg border border-border bg-secondary/50 p-3">
                <p className="text-xs uppercase tracking-wide text-primary">
                  {item.source} · {item.author ?? "—"}
                </p>
                <p className="mt-1 line-clamp-2 text-sm text-foreground">{item.content}</p>
              </li>
            ))}
            {(news.data ?? []).length === 0 ? (
              <li className="text-sm text-muted-foreground">
                Aucune actualité pour l'instant.{" "}
                <Link to="/actualites" className="text-primary hover:underline">
                  Alimenter la veille
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      </div>

      <div className="mt-6">
        <TaskOverview />
      </div>
    </AppShell>
  );
}
