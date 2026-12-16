import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TaskDialog, type TaskDraft } from "@/components/TaskDialog";
import { TaskOverview } from "@/components/TaskOverview";
import { VocalContact } from "@/components/VocalContact";
import { LIBELLES_RUBRIQUES, RUBRIQUES } from "@/lib/audio.functions";
import { supabase } from "@/integrations/supabase/client";
import { CONTACT_STATUSES, fetchContacts } from "@/lib/crm";
import { labelFor } from "@/lib/labels";
import { localDate } from "@/lib/tasks";

export const Route = createFileRoute("/contacts_/$id")({
  head: () => ({
    meta: [
      { title: "Fiche contact — Nova Signal CRM" },
      { name: "description", content: "Retrouvez les échanges, le statut et les prochaines relances de votre contact." },
      { property: "og:title", content: "Fiche contact — Nova Signal CRM" },
      { property: "og:description", content: "Historique des échanges et suivi commercial du contact." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ContactDetail,
});

function ContactDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });
  const contact = (contacts.data ?? []).find((c) => c.id === id) ?? null;
  const interactions = useQuery({
    queryKey: ["interactions", id],
    enabled: Boolean(contact),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contact_interactions")
        .select("id, kind, occurred_at, summary, raw_transcript")
        .eq("contact_id", id)
        .order("occurred_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const memoire = useQuery({
    queryKey: ["memoire", id],
    enabled: Boolean(contact),
    queryFn: async () => {
      const { data, error } = await supabase.from("contacts").select("memory").eq("id", id).maybeSingle();
      if (error) throw error;
      return (data?.memory ?? {}) as Record<string, unknown>;
    },
  });
  const add = useMutation({
    mutationFn: async () => {
      const now = new Date().toISOString();
      const { error } = await supabase.from("contact_interactions").insert({ contact_id: id, summary: note.trim(), occurred_at: now });
      if (error) throw error;
      await supabase.from("contacts").update({ last_contacted_at: now }).eq("id", id);
    },
    onSuccess: () => {
      setNote("");
      toast.success("Échange enregistré");
      void qc.invalidateQueries({ queryKey: ["interactions", id] });
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: () => toast.error("Impossible d'enregistrer l'échange"),
  });
  const updateStatus = useMutation({
    mutationFn: async (status: string) => {
      const { error } = await supabase.from("contacts").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Statut mis à jour");
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: () => toast.error("Impossible de modifier le statut"),
  });
  const last = interactions.data?.[0];

  return (
    <AppShell
      title={contact?.full_name ?? "Fiche contact"}
      subtitle={contact?.title ?? contact?.email ?? ""}
      actions={contact ? <button className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" onClick={() => setDraft({ title: `Relancer ${contact.full_name}`, due_date: localDate(), contact_id: contact.id, opportunity_id: null })}>+ Nouvelle relance</button> : null}
    >
      <Link to="/contacts" className="inline-flex min-h-11 items-center text-sm text-primary hover:underline">← Retour aux contacts</Link>
      {contacts.isPending ? <p className="mt-4 text-sm text-muted-foreground">Chargement du contact…</p> : null}
      {contacts.isError ? <p role="alert" className="mt-4 text-sm text-destructive">Impossible de charger ce contact.</p> : null}
      {!contacts.isPending && !contacts.isError && !contact ? <p role="alert" className="mt-4 text-sm text-destructive">Ce contact est introuvable ou ne vous est pas accessible.</p> : null}
      {contact ? <>
        <div className="mt-4 grid gap-6 lg:grid-cols-[2fr_1fr]">
          <section className="panel p-5">
            <h2 className="font-display text-lg text-foreground">Échanges</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Dernier échange : {last ? new Date(last.occurred_at).toLocaleDateString("fr-FR") : "aucun pour l'instant"}
            </p>
            {(interactions.data ?? []).length ? (
              <div className="mt-4 rounded-lg bg-muted p-3 text-sm">
                <p className="font-medium">Derniers échanges</p>
                <ul className="mt-1 space-y-1">{(interactions.data ?? []).slice(0, 3).map((i) => <li key={i.id}><span className="text-xs text-muted-foreground">{new Date(i.occurred_at).toLocaleDateString("fr-FR")}</span> — <span className="whitespace-pre-wrap break-words">{i.summary.length > 220 ? `${i.summary.slice(0, 220)}…` : i.summary}</span></li>)}</ul>
              </div>
            ) : null}
            <div className="mt-4"><VocalContact contactId={id} /></div>
            <form className="mt-4 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) add.mutate(); }}>
              <label htmlFor="note" className="text-sm font-medium text-foreground">Compte rendu de l'échange</label>
              <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={10000}
                className="rounded-lg border border-input bg-background p-3 text-base text-foreground" />
              <button type="submit" disabled={add.isPending || !note.trim()} className="min-h-11 self-start rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">
                {add.isPending ? "Enregistrement…" : "Enregistrer l'échange"}
              </button>
            </form>
            {interactions.isError ? <p role="alert" className="mt-5 text-sm text-destructive">Impossible de charger les échanges.</p> : null}
            <ul className="mt-5 space-y-3">
              {(interactions.data ?? []).map((interaction) => (
                <li key={interaction.id} className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">{new Date(interaction.occurred_at).toLocaleDateString("fr-FR")}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{interaction.kind === "audio" ? "🎙 " : ""}{interaction.summary}</p>
                  {interaction.raw_transcript ? <details className="mt-2 text-sm"><summary className="cursor-pointer text-primary">Transcription</summary><p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{interaction.raw_transcript}</p></details> : null}
                </li>
              ))}
            </ul>
          </section>
          <div className="space-y-6">
            <aside className="panel p-5">
              <h2 className="font-display text-lg text-foreground">Statut</h2>
              <div className="mt-2"><StatusBadge value={contact.status} /></div>
              <label className="mt-4 block text-sm font-medium" htmlFor="contact-status">Modifier le statut</label>
              <select id="contact-status" className="mt-1 min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base" value={contact.status} disabled={updateStatus.isPending} onChange={(e) => updateStatus.mutate(e.target.value)}>
                {CONTACT_STATUSES.map((status) => <option key={status} value={status}>{labelFor(status)}</option>)}
              </select>
              <div className="mt-4 space-y-1 break-words text-sm text-muted-foreground">
                {contact.email ? <p>{contact.email}</p> : null}
                {contact.phone ? <p>{contact.phone}</p> : null}
              </div>
            </aside>
            <TaskOverview contactId={contact.id} />
            <aside className="panel p-5">
              <h2 className="font-display text-lg text-foreground">Mémoire relationnelle</h2>
              {RUBRIQUES.every((r) => !Array.isArray(memoire.data?.[r]) || (memoire.data?.[r] as unknown[]).length === 0)
                ? <p className="mt-2 text-sm text-muted-foreground">Vide pour l'instant : elle se remplit à chaque échange vocal.</p>
                : RUBRIQUES.map((r) => { const l = memoire.data?.[r]; return Array.isArray(l) && l.length ? (
                  <div key={r} className="mt-3"><h3 className="text-sm font-semibold">{LIBELLES_RUBRIQUES[r]}</h3><ul className="mt-1 list-disc pl-5 text-sm">{l.map((x, k) => <li key={k} className="break-words">{String(x)}</li>)}</ul></div>) : null; })}
            </aside>
          </div>
        </div>
        {draft ? <TaskDialog open onOpenChange={(open) => { if (!open) setDraft(null); }} initial={draft} /> : null}
      </> : null}
    </AppShell>
  );
}
