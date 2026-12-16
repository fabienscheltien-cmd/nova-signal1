import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type DragEvent } from "react";
import { toast } from "sonner";

import { labelFor } from "@/lib/labels";
import { AppShell } from "@/components/AppShell";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanies, fetchContacts, fetchDeals, STAGES, type Deal } from "@/lib/crm";
import { dealLossError, weightedAmount } from "@/lib/pipeline";

export const Route = createFileRoute("/pipeline")({
  head: () => ({
    meta: [
      { title: "Pipeline commercial — Nova Signal CRM" },
      { name: "description", content: "Visualisez vos opportunités par étape, montants et dates de clôture dans un pipeline clair." },
      { property: "og:title", content: "Pipeline commercial — Nova Signal CRM" },
      { property: "og:description", content: "Opportunités par étape, montants et prévisions de clôture." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PipelinePage,
});

const inputCls = "min-h-11 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-base text-foreground outline-none focus:ring-2 focus:ring-ring sm:text-sm";
const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

function PipelinePage() {
  const qc = useQueryClient();
  const deals = useQuery({ queryKey: ["deals"], queryFn: fetchDeals });
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });
  const [lossCandidate, setLossCandidate] = useState<Deal | null>(null);
  const [lossReason, setLossReason] = useState("");
  const [form, setForm] = useState({ title: "", amount: "", stage: "nouveau", company_id: "", contact_id: "", close_date: "", loss_reason: "" });

  const create = useMutation({
    mutationFn: async () => {
      const lossError = dealLossError(form.stage, form.loss_reason);
      if (lossError) throw new Error(lossError);
      const { error } = await supabase.from("deals").insert({
        title: form.title,
        amount: Number(form.amount || 0),
        stage: form.stage,
        company_id: form.company_id || null,
        contact_id: form.contact_id || null,
        close_date: form.close_date || null,
        loss_reason: form.stage === "perdu" ? form.loss_reason.trim() : null,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Opportunité créée");
      setForm({ title: "", amount: "", stage: "nouveau", company_id: "", contact_id: "", close_date: "", loss_reason: "" });
      void qc.invalidateQueries({ queryKey: ["deals"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const move = useMutation({
    mutationFn: async ({ id, stage, loss_reason }: { id: string; stage: string; loss_reason: string | null }) => {
      const lossError = dealLossError(stage, loss_reason);
      if (lossError) throw new Error(lossError);
      const { error } = await supabase.from("deals").update({ stage, loss_reason: stage === "perdu" ? (loss_reason ?? "").trim() : null }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: (_result, variables) => {
      void qc.invalidateQueries({ queryKey: ["deals"] });
      setLossCandidate(null);
      setLossReason("");
      if (variables.stage === "gagné") toast.success("Opportunité gagnée : vous pouvez maintenant préparer son contrat.");
      else toast.success("Étape mise à jour");
    },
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
  const companyName = (id: string | null) => companies.data?.find((c) => c.id === id)?.name ?? null;
  const visible = all.filter((deal) => deal.stage !== "perdu");
  const total = visible.reduce((sum, deal) => sum + Number(deal.amount ?? 0), 0);
  const weighted = visible.reduce((sum, deal) => sum + weightedAmount(Number(deal.amount ?? 0), deal.stage), 0);

  const requestMove = (deal: Deal, stage: string) => {
    if (deal.stage === stage) return;
    if (stage === "perdu") {
      setLossCandidate(deal);
      setLossReason(deal.loss_reason ?? "");
      return;
    }
    move.mutate({ id: deal.id, stage, loss_reason: null });
  };

  const drop = (event: DragEvent<HTMLElement>, stage: string) => {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    const deal = all.find((item) => item.id === id);
    if (deal) requestMove(deal, stage);
  };

  return (
    <AppShell title="Pipeline" subtitle={`Valeur : ${fmt(total)} · Montant pondéré : ${fmt(weighted)}`}>
      <form className="panel mb-6 grid gap-3 p-5 md:grid-cols-3 lg:grid-cols-6" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <input aria-label="Intitulé de l’opportunité" className={inputCls} placeholder="Intitulé" required maxLength={500} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <input aria-label="Montant en euros" className={inputCls} type="number" min="0" step="0.01" placeholder="Montant (€)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <select aria-label="Étape" className={inputCls} value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
          {STAGES.map((stage) => <option key={stage} value={stage}>{labelFor(stage)}</option>)}
        </select>
        <select aria-label="Entreprise" className={inputCls} value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })}>
          <option value="">Entreprise…</option>
          {(companies.data ?? []).map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select>
        <select aria-label="Contact" className={inputCls} value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })}>
          <option value="">Contact…</option>
          {(contacts.data ?? []).map((contact) => <option key={contact.id} value={contact.id}>{contact.full_name}</option>)}
        </select>
        <div className="flex gap-2">
          <input aria-label="Date de clôture" className={inputCls} type="date" value={form.close_date} onChange={(e) => setForm({ ...form, close_date: e.target.value })} />
          <button type="submit" aria-label="Créer l’opportunité" disabled={create.isPending} className="min-h-11 min-w-11 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">+</button>
        </div>
        {form.stage === "perdu" ? <input aria-label="Motif de perte" className={`${inputCls} md:col-span-3 lg:col-span-6`} placeholder="Motif de perte (obligatoire)" required maxLength={1000} value={form.loss_reason} onChange={(e) => setForm({ ...form, loss_reason: e.target.value })} /> : null}
      </form>

      <p className="mb-4 text-sm text-muted-foreground">Glissez les cartes entre les étapes sur ordinateur, ou utilisez le menu d’étape sur chaque carte.</p>
      {deals.isError ? <p role="alert" className="mb-4 text-sm text-destructive">Impossible de charger les opportunités.</p> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {STAGES.map((stage) => {
          const items: Deal[] = all.filter((deal) => deal.stage === stage);
          const sum = items.reduce((totalAmount, deal) => totalAmount + Number(deal.amount ?? 0), 0);
          const stageWeighted = items.reduce((totalAmount, deal) => totalAmount + weightedAmount(Number(deal.amount ?? 0), deal.stage), 0);
          return (
            <section key={stage} className="panel p-4" onDragOver={(event) => event.preventDefault()} onDrop={(event) => drop(event, stage)} aria-label={`Étape ${labelFor(stage)}`}>
              <header className="gold-rule flex items-baseline justify-between gap-2 pb-2">
                <h2 className="font-display text-lg text-foreground">{labelFor(stage)}</h2>
                <span className="text-right text-xs text-muted-foreground">{items.length} · {fmt(sum)}<br />Pondéré : {fmt(stageWeighted)}</span>
              </header>
              <div className="mt-3 space-y-3">
                {items.map((deal) => (
                  <article key={deal.id} draggable onDragStart={(event) => { event.dataTransfer.setData("text/plain", deal.id); event.dataTransfer.effectAllowed = "move"; }} className="rounded-lg border border-border bg-secondary/40 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="break-words text-sm font-medium text-foreground">{deal.title}</h3>
                      <span className="shrink-0 text-xs text-primary">{fmt(Number(deal.amount ?? 0))}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {companyName(deal.company_id) ?? "Sans entreprise"}
                      {deal.close_date ? ` · ${new Date(`${deal.close_date}T12:00:00`).toLocaleDateString("fr-FR")}` : ""}
                    </p>
                    {deal.stage === "perdu" && deal.loss_reason ? <p className="mt-2 break-words text-xs text-destructive">Motif : {deal.loss_reason}</p> : null}
                    <div className="mt-3 flex items-center gap-2">
                      <select aria-label={`Étape de ${deal.title}`} className="min-h-11 flex-1 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground" value={deal.stage} disabled={move.isPending} onChange={(e) => requestMove(deal, e.target.value)}>
                        {STAGES.map((itemStage) => <option key={itemStage} value={itemStage}>{labelFor(itemStage)}</option>)}
                      </select>
                      <button type="button" onClick={() => remove.mutate(deal.id)} className="min-h-11 text-xs text-muted-foreground hover:text-destructive">Supprimer</button>
                    </div>
                  </article>
                ))}
                {items.length === 0 ? <p className="text-xs text-muted-foreground">Aucune opportunité. Déposez une carte ici.</p> : null}
              </div>
            </section>
          );
        })}
      </div>

      <Dialog open={Boolean(lossCandidate)} onOpenChange={(open) => { if (!open && !move.isPending) { setLossCandidate(null); setLossReason(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Indiquer le motif de perte</DialogTitle><DialogDescription>{lossCandidate?.title} sera déplacée vers « Perdu ». Ce motif restera visible sur la carte.</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (lossCandidate && lossReason.trim()) move.mutate({ id: lossCandidate.id, stage: "perdu", loss_reason: lossReason }); }}>
            <label className="block text-sm font-medium" htmlFor="loss-reason">Motif de perte</label>
            <textarea id="loss-reason" required autoFocus maxLength={1000} rows={3} className="w-full rounded-lg border border-input bg-background p-3 text-base" value={lossReason} onChange={(event) => setLossReason(event.target.value)} placeholder="Ex. budget reporté, concurrent choisi…" />
            <button type="submit" disabled={!lossReason.trim() || move.isPending} className="min-h-11 w-full rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50">{move.isPending ? "Enregistrement…" : "Confirmer la perte"}</button>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
