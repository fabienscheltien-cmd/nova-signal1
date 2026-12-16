import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanies, fetchContacts, fetchDeals } from "@/lib/crm";
import { CONTRACT_STATUSES } from "@/lib/contracts";
import { labelFor } from "@/lib/labels";
import { useAuth } from "@/lib/useAuth";
import { PRIVATE_FILE_BUCKET } from "@/lib/private-files";

export type ContractPrefill = { title?: string; company_id?: string; contact_id?: string; opportunity_id?: string; amount?: number };

export function ContractDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (open: boolean) => void; initial?: ContractPrefill }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies, enabled: open });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts, enabled: open });
  const deals = useQuery({ queryKey: ["deals"], queryFn: fetchDeals, enabled: open });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    title: initial?.title ?? "", amount: String(initial?.amount ?? ""), company_id: initial?.company_id ?? "", contact_id: initial?.contact_id ?? "", opportunity_id: initial?.opportunity_id ?? "",
    status: "brouillon", start_date: "", end_date: "", notice_period_days: "30", renewal: "aucun", notes: "",
  });
  const create = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Votre session a expiré. Reconnectez-vous.");
      if (file && file.size > 25_000_000) throw new Error("Le PDF ne doit pas dépasser 25 Mo.");
      if (file && file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("La pièce jointe doit être un PDF.");
      let path: string | null = null;
      if (file) {
        path = `${user.id}/${crypto.randomUUID()}.pdf`;
        const { error: uploadError } = await supabase.storage.from(PRIVATE_FILE_BUCKET).upload(path, file, { contentType: "application/pdf" });
        if (uploadError) throw new Error("Impossible de joindre le PDF. Réessayez.");
      }
      const { data, error: insertError } = await supabase.from("contracts").insert({
        title: form.title.trim(), amount: Number(form.amount || 0), company_id: form.company_id || null, contact_id: form.contact_id || null, opportunity_id: form.opportunity_id || null,
        status: form.status, start_date: form.start_date || null, end_date: form.end_date || null, notice_period_days: Number(form.notice_period_days), renewal: form.renewal,
        signed_at: form.status === "signe" ? new Date().toISOString() : null, file_url: path, notes: form.notes.trim() || null,
      }).select("id").single();
      if (insertError) {
        if (path) await supabase.storage.from(PRIVATE_FILE_BUCKET).remove([path]);
        throw new Error("Impossible de créer le contrat. Vérifiez les informations.");
      }
      return data.id;
    },
    onSuccess: (id) => {
      toast.success("Contrat créé");
      void qc.invalidateQueries({ queryKey: ["contracts"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
      onOpenChange(false);
      void navigate({ to: "/contrats/$id", params: { id } });
    },
    onError: (reason: Error) => { setError(reason.message); toast.error(reason.message); },
  });
  const input = "mt-1 min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base";
  return <Dialog open={open} onOpenChange={(value) => { if (!create.isPending) onOpenChange(value); }}>
    <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-h-[90dvh] sm:max-w-2xl">
      <DialogHeader><DialogTitle>Nouveau contrat</DialogTitle><DialogDescription>La référence est attribuée automatiquement. Le PDF reste privé.</DialogDescription></DialogHeader>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); setError(""); create.mutate(); }}>
        <label className="text-sm font-medium sm:col-span-2">Intitulé<input required maxLength={500} className={input} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
        <label className="text-sm font-medium">Montant (€)<input required min="0" step="0.01" type="number" className={input} value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
        <label className="text-sm font-medium">Statut<select className={input} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{CONTRACT_STATUSES.map((status) => <option key={status} value={status}>{labelFor(status)}</option>)}</select></label>
        <label className="text-sm font-medium">Entreprise<select className={input} value={form.company_id} onChange={(event) => setForm({ ...form, company_id: event.target.value })}><option value="">Sans entreprise</option>{(companies.data ?? []).map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>
        <label className="text-sm font-medium">Contact<select className={input} value={form.contact_id} onChange={(event) => setForm({ ...form, contact_id: event.target.value })}><option value="">Sans contact</option>{(contacts.data ?? []).map((contact) => <option key={contact.id} value={contact.id}>{contact.full_name}</option>)}</select></label>
        <label className="text-sm font-medium sm:col-span-2">Opportunité<select className={input} value={form.opportunity_id} onChange={(event) => setForm({ ...form, opportunity_id: event.target.value })}><option value="">Sans opportunité</option>{(deals.data ?? []).map((deal) => <option key={deal.id} value={deal.id}>{deal.title}</option>)}</select></label>
        <label className="text-sm font-medium">Date de début<input type="date" className={input} value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value })} /></label>
        <label className="text-sm font-medium">Date de fin<input type="date" className={input} value={form.end_date} onChange={(event) => setForm({ ...form, end_date: event.target.value })} /></label>
        <label className="text-sm font-medium">Préavis (jours)<input required min="0" max="3650" type="number" className={input} value={form.notice_period_days} onChange={(event) => setForm({ ...form, notice_period_days: event.target.value })} /></label>
        <label className="text-sm font-medium">Renouvellement<select className={input} value={form.renewal} onChange={(event) => setForm({ ...form, renewal: event.target.value })}><option value="aucun">Aucun</option><option value="tacite">Tacite</option><option value="manuel">Manuel</option></select></label>
        <label className="text-sm font-medium sm:col-span-2">PDF du contrat<input type="file" accept="application/pdf,.pdf" className="mt-1 min-h-11 w-full text-base" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
        <label className="text-sm font-medium sm:col-span-2">Notes<textarea rows={3} maxLength={10000} className="mt-1 w-full rounded-lg border border-input bg-background p-3 text-base" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>
        {error ? <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p> : null}
        <button type="submit" disabled={create.isPending || !form.title.trim()} className="min-h-11 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50 sm:col-span-2">{create.isPending ? "Création…" : "Créer le contrat"}</button>
      </form>
    </DialogContent>
  </Dialog>;
}
