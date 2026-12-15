import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createTask } from "@/lib/tasks.functions";
import { localDate } from "@/lib/tasks";
import { fetchContacts, fetchDeals } from "@/lib/crm";

export type TaskDraft = { title: string; due_date: string; contact_id: string | null; opportunity_id: string | null };
export function TaskDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (open: boolean) => void; initial?: TaskDraft }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<TaskDraft>(initial ?? { title: "", due_date: localDate(), contact_id: null, opportunity_id: null });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts, enabled: open });
  const deals = useQuery({ queryKey: ["deals"], queryFn: fetchDeals, enabled: open });
  const save = useServerFn(createTask);
  const mutation = useMutation({ mutationFn: () => save({ data: form }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["tasks"] }); void qc.invalidateQueries({ queryKey: ["contacts"] }); toast.success("Relance planifiée"); onOpenChange(false); },
    onError: (e: Error) => toast.error(e.message),
  });
  const input = "mt-1 min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base";
  return <Dialog open={open} onOpenChange={(value) => { if (!mutation.isPending) onOpenChange(value); }}>
    <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-h-[90dvh]">
      <DialogHeader><DialogTitle>Planifier une relance</DialogTitle><DialogDescription>Choisissez l’échéance et, si nécessaire, le contact ou l’opportunité.</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
        <label className="block text-sm">Intitulé de la relance<input className={input} required maxLength={500} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label className="block text-sm">Date de relance<input className={input} type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></label>
        <label className="block text-sm">Contact<select className={input} value={form.contact_id ?? ""} onChange={(e) => setForm({ ...form, contact_id: e.target.value || null })}><option value="">Sans contact</option>{(contacts.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></label>
        <label className="block text-sm">Opportunité<select className={input} value={form.opportunity_id ?? ""} onChange={(e) => setForm({ ...form, opportunity_id: e.target.value || null })}><option value="">Sans opportunité</option>{(deals.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
        <button type="submit" disabled={mutation.isPending || !form.title.trim()} className="min-h-11 w-full rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50">{mutation.isPending ? "Enregistrement…" : "Enregistrer la relance"}</button>
      </form>
    </DialogContent>
  </Dialog>;
}