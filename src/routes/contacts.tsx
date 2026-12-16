import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { labelFor } from "@/lib/labels";
import { AppShell } from "@/components/AppShell";
import { ContactCsvImport } from "@/components/ContactCsvImport";
import { supabase } from "@/integrations/supabase/client";
import { CONTACT_STATUSES, fetchCompanies, fetchContacts } from "@/lib/crm";

export const Route = createFileRoute("/contacts")({
  head: () => ({
    meta: [
      { title: "Contacts — Nova Signal CRM" },
      {
        name: "description",
        content: "Gérez vos contacts commerciaux, leur poste, leur entreprise et leur profil LinkedIn.",
      },
      { property: "og:title", content: "Contacts — Nova Signal CRM" },
      { property: "og:description", content: "Base de contacts commerciaux enrichie par les signaux LinkedIn." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ContactsPage,
});

function ContactsPage() {
  const qc = useQueryClient();
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const [form, setForm] = useState({
    full_name: "",
    title: "",
    email: "",
    linkedin_url: "",
    company_id: "",
    status: "lead",
  });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("contacts").insert({
        full_name: form.full_name,
        title: form.title || null,
        email: form.email || null,
        linkedin_url: form.linkedin_url || null,
        company_id: form.company_id || null,
        status: form.status,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Contact ajouté");
      setForm({ full_name: "", title: "", email: "", linkedin_url: "", company_id: "", status: "lead" });
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("contacts").update({ status }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Statut mis à jour");
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contacts").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["contacts"] }),
  });

  const input =
    "w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

  return (
    <AppShell title="Contacts" subtitle="Votre carnet commercial" actions={<ContactCsvImport />}>
      <div className="grid gap-4 lg:grid-cols-3">
        <form
          className="panel space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <h2 className="font-display text-xl">Nouveau contact</h2>
          <input
            className={input}
            placeholder="Nom complet"
            required
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <input
            className={input}
            placeholder="Poste"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <input
            className={input}
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <input
            className={input}
            placeholder="URL LinkedIn"
            value={form.linkedin_url}
            onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
          />
          <select
            className={input}
            value={form.company_id}
            onChange={(e) => setForm({ ...form, company_id: e.target.value })}
          >
            <option value="">Sans entreprise</option>
            {(companies.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className={input}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            {CONTACT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {labelFor(s)}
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

        <div className="panel overflow-hidden lg:col-span-2">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Nom</th>
                <th className="px-4 py-3">Entreprise</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {(contacts.data ?? []).map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <Link to="/contacts/$id" params={{ id: c.id }} className="text-foreground hover:text-primary hover:underline">{c.full_name}</Link>
                    <p className="text-xs text-muted-foreground">{c.title ?? c.email ?? "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {(companies.data ?? []).find((co) => co.id === c.company_id)?.name ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className="rounded-lg border border-input bg-secondary px-2 py-1 text-xs text-primary outline-none focus:ring-2 focus:ring-ring"
                      value={c.status}
                      onChange={(e) => updateStatus.mutate({ id: c.id, status: e.target.value })}
                    >
                      {CONTACT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {labelFor(s)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => remove.mutate(c.id)}
                      className="text-xs text-muted-foreground hover:text-destructive"
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
              {(contacts.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    Aucun contact pour l'instant.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
