import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { labelFor } from "@/lib/labels";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanies, fetchContacts, fetchDeals, STAGES, type Deal } from "@/lib/crm";

export const Route = createFileRoute("/pipeline")({
  head: () => ({
    meta: [
      { title: "Pipeline commercial — Nova Signal CRM" },
      {
        name: "description",
        content: "Visualisez vos opportunités par étape, montants et dates de clôture dans un pipeline clair.",
      },
      { property: "og:title", content: "Pipeline commercial — Nova Signal CRM" },
      { property: "og:description", content: "Opportunités par étape, montants et prévisions de clôture." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PipelinePage,
});

const inputCls =
  "w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

function PipelinePage() {
  const qc = useQueryClient();
  const deals = useQuery({ queryKey: ["deals"], queryFn: fetchDeals });
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });

  const [form, setForm] = useState({
    title: "",
    amount: "",
    stage: "nouveau",
    company_id: "",
    contact_id: "",
    close_date: "",
  });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("deals").insert({
        title: form.title,
        amount: Number(form.amount || 0),
        stage: form.stage,
        company_id: form.company_id || null,
        contact_id: form.contact_id || null,
        close_date: form.close_date || null,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Opportunité créée");
      setForm({ title: "", amount: "", stage: "nouveau", company_id: "", contact_id: "", close_date: "" });
      void qc.invalidateQueries({ queryKey: ["deals"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const move = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: string }) => {
      const { error } = await supabase.from("deals").update({ stage }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["deals"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("deals").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["deals"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const all = deals.data ?? [];
  const companyName = (id: string | null) =>
    companies.data?.find((c) => c.id === id)?.name ?? null;

  const total = all
    .filter((d) => d.stage !== "perdu")
    .reduce((sum, d) => sum + Number(d.amount ?? 0), 0);

  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

  return (
    <AppShell title="Pipeline" subtitle={`Valeur en cours : ${fmt(total)}`}>
      <form
        className="panel mb-6 grid gap-3 p-5 md:grid-cols-3 lg:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <input
          className={inputCls}
          placeholder="Intitulé"
          required
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
        <input
          className={inputCls}
          type="number"
          min="0"
          placeholder="Montant (€)"
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: e.target.value })}
        />
        <select
          className={inputCls}
          value={form.stage}
          onChange={(e) => setForm({ ...form, stage: e.target.value })}
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {labelFor(s)}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={form.company_id}
          onChange={(e) => setForm({ ...form, company_id: e.target.value })}
        >
          <option value="">Entreprise…</option>
          {(companies.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={form.contact_id}
          onChange={(e) => setForm({ ...form, contact_id: e.target.value })}
        >
          <option value="">Contact…</option>
          {(contacts.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            className={inputCls}
            type="date"
            value={form.close_date}
            onChange={(e) => setForm({ ...form, close_date: e.target.value })}
          />
          <button
            type="submit"
            disabled={create.isPending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            +
          </button>
        </div>
      </form>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {STAGES.map((stage) => {
          const items: Deal[] = all.filter((d) => d.stage === stage);
          const sum = items.reduce((s, d) => s + Number(d.amount ?? 0), 0);
          return (
            <section key={stage} className="panel p-4">
              <header className="gold-rule flex items-baseline justify-between pb-2">
                <h2 className="font-display text-lg text-foreground">{labelFor(stage)}</h2>
                <span className="text-xs text-muted-foreground">
                  {items.length} · {fmt(sum)}
                </span>
              </header>
              <div className="mt-3 space-y-3">
                {items.map((d) => (
                  <article key={d.id} className="rounded-lg border border-border bg-secondary/40 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-medium text-foreground">{d.title}</h3>
                      <span className="text-xs text-primary">{fmt(Number(d.amount ?? 0))}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {companyName(d.company_id) ?? "Sans entreprise"}
                      {d.close_date ? ` · ${new Date(d.close_date).toLocaleDateString("fr-FR")}` : ""}
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <select
                        className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground"
                        value={d.stage}
                        onChange={(e) => move.mutate({ id: d.id, stage: e.target.value })}
                      >
                        {STAGES.map((s) => (
                          <option key={s} value={s}>
                            {labelFor(s)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => remove.mutate(d.id)}
                        className="text-xs text-muted-foreground hover:text-destructive"
                      >
                        Supprimer
                      </button>
                    </div>
                  </article>
                ))}
                {items.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune opportunité.</p>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
