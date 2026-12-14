import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { supabase } from "@/integrations/supabase/client";
import { fetchContacts } from "@/lib/crm";

export const Route = createFileRoute("/contacts_/$id")({
  head: () => ({ meta: [{ title: "Fiche contact — Nova Signal CRM" }, { name: "robots", content: "noindex" }] }),
  component: ContactDetail,
});

function ContactDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });
  const contact = (contacts.data ?? []).find((c) => c.id === id) ?? null;
  const interactions = useQuery({
    queryKey: ["interactions", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contact_interactions")
        .select("id, kind, occurred_at, summary")
        .eq("contact_id", id)
        .order("occurred_at", { ascending: false });
      if (error) throw error;
      return data;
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
    },
    onError: () => toast.error("Impossible d'enregistrer l'échange"),
  });
  const last = interactions.data?.[0];

  return (
    <AppShell title={contact?.full_name ?? "Fiche contact"} subtitle={contact?.title ?? contact?.email ?? ""}>
      <Link to="/contacts" className="text-sm text-primary hover:underline">← Retour aux contacts</Link>
      <div className="mt-4 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section className="panel p-5">
          <h2 className="font-display text-lg text-foreground">Échanges</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Dernier échange : {last ? new Date(last.occurred_at).toLocaleString("fr-FR") : "aucun pour l'instant"}
          </p>
          <form className="mt-4 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) add.mutate(); }}>
            <label htmlFor="note" className="text-sm font-medium text-foreground">Compte rendu de l'échange</label>
            <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={3}
              className="rounded-lg border border-input bg-background p-3 text-base text-foreground" />
            <button type="submit" disabled={add.isPending} className="min-h-11 self-start rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
              Enregistrer l'échange
            </button>
          </form>
          <ul className="mt-5 space-y-3">
            {(interactions.data ?? []).map((i) => (
              <li key={i.id} className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">{new Date(i.occurred_at).toLocaleString("fr-FR")}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{i.summary}</p>
              </li>
            ))}
          </ul>
        </section>
        <aside className="panel p-5">
          <h2 className="font-display text-lg text-foreground">Statut</h2>
          <div className="mt-2">{contact ? <StatusBadge value={contact.status} /> : null}</div>
          <p className="mt-4 text-sm text-muted-foreground">Notes vocales et mémoire relationnelle IA : à venir.</p>
        </aside>
      </div>
    </AppShell>
  );
}
