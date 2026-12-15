import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { TaskDialog, type TaskDraft } from "@/components/TaskDialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listTasks, setTaskDone } from "@/lib/tasks.functions";
import { localDate, plusDays, TASK_TABS, type Task, type TaskTab } from "@/lib/tasks";
import { fetchContacts } from "@/lib/crm";
import { useAuth } from "@/lib/useAuth";

export const Route = createFileRoute("/relances")({
  validateSearch: (raw: Record<string, unknown>): { onglet?: string; contact?: string; page?: number } => ({
    ...(typeof raw["onglet"] === "string" ? { onglet: raw["onglet"] } : {}),
    ...(typeof raw["contact"] === "string" && /^[0-9a-f-]{36}$/i.test(raw["contact"]) ? { contact: raw["contact"] } : {}),
    ...(typeof raw["page"] === "number" ? { page: raw["page"] } : {}),
  }),
  head: () => ({ meta: [{ title: "Relances — Nova Signal CRM" }, { name: "description", content: "Planifiez vos relances et suivez les échéances de vos contacts et opportunités." }, { property: "og:title", content: "Relances — Nova Signal CRM" }, { property: "og:description", content: "Votre suivi commercial : échéances, tâches et relances." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: RemindersPage,
});
const labels: Record<TaskTab, string> = { retard: "En retard", aujourdhui: "Aujourd’hui", semaine: "Cette semaine", terminees: "Terminées" };
function RemindersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { session } = useAuth();
  const qc = useQueryClient();
  const tab = TASK_TABS.find((t) => t === search.onglet) ?? "aujourdhui";
  const page = Math.max(0, Math.floor(search.page ?? 0));
  const today = localDate();
  const get = useServerFn(listTasks);
  const update = useServerFn(setTaskDone);
  const tasks = useQuery({ queryKey: ["tasks", "list", tab, today, page, search.contact], enabled: Boolean(session), queryFn: () => get({ data: { tab, today, page, ...(search.contact ? { contact: search.contact } : {}) } }) });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts, enabled: Boolean(session) });
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [completed, setCompleted] = useState<Task | null>(null);
  const change = useMutation({ mutationFn: (task: Task) => update({ data: { id: task.id, done: !task.done } }), onSuccess: (task) => { void qc.invalidateQueries({ queryKey: ["tasks"] }); void qc.invalidateQueries({ queryKey: ["contacts"] }); if (task.done) setCompleted(task); toast.success(task.done ? "Relance terminée" : "Relance réouverte"); }, onError: (e: Error) => toast.error(e.message) });
  const create = () => setDraft({ title: "", due_date: today, contact_id: search.contact ?? null, opportunity_id: null });
  return <AppShell title="Relances" subtitle="Gardez une longueur d’avance sur vos prochains échanges" actions={<button className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" onClick={create}>+ Nouvelle relance</button>}>
    <div role="tablist" aria-label="Échéances" className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">{TASK_TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={`min-h-11 rounded-lg border px-4 text-sm ${tab === t ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`} onClick={() => void navigate({ search: { ...search, onglet: t, page: 0 } })}>{labels[t]}</button>)}</div>
    {search.contact ? <p className="mb-4 text-sm">Contact : {contacts.data?.find((c) => c.id === search.contact)?.full_name ?? "contact sélectionné"} <button className="ml-2 min-h-11 text-primary" onClick={() => void navigate({ search: { onglet: tab } })}>Voir tous les contacts</button></p> : null}
    <div className="panel p-4" role="tabpanel" aria-label={labels[tab]}>
      {tasks.isPending ? <p className="text-sm text-muted-foreground">Chargement des relances…</p> : tasks.isError ? <p role="alert" className="text-sm text-destructive">Impossible de charger les relances. <button onClick={() => void tasks.refetch()}>Réessayer</button></p> : <>
        <p className="mb-3 text-sm text-muted-foreground">{tasks.data.count} relance(s)</p>
        <ul className="space-y-3">{tasks.data.tasks.map((task) => <li key={task.id} className="flex items-start gap-3 rounded-lg border border-border p-3">
          <label className="flex min-h-11 min-w-11 items-center justify-center"><input type="checkbox" checked={task.done} disabled={change.isPending} aria-label={`Terminer ${task.title}`} className="size-5 accent-primary" onChange={() => change.mutate(task)} /></label>
          <div className="min-w-0 flex-1"><h2 className={`break-words text-sm font-semibold ${task.done ? "line-through text-muted-foreground" : "text-foreground"}`}>{task.title}</h2><p className={`mt-1 text-sm ${!task.done && task.due_date < today ? "text-destructive" : "text-muted-foreground"}`}>{new Date(`${task.due_date}T12:00:00`).toLocaleDateString("fr-FR")}</p>{task.contact_id ? <Link className="mt-1 inline-flex min-h-11 items-center text-sm text-primary" to="/contacts/$id" params={{ id: task.contact_id }}>{contacts.data?.find((c) => c.id === task.contact_id)?.full_name ?? "Ouvrir le contact"}</Link> : null}</div>
        </li>)}</ul>
        {!tasks.data.tasks.length ? <div className="py-8 text-center"><p className="text-sm text-muted-foreground">Aucune relance dans cette période.</p><button className="mt-3 min-h-11 text-sm text-primary" onClick={create}>Planifier votre prochaine relance</button></div> : null}
        <div className="mt-4 flex items-center justify-between text-sm"><button className="min-h-11 disabled:opacity-40" disabled={page === 0} onClick={() => void navigate({ search: { ...search, page: page - 1 } })}>Précédent</button><span>Page {page + 1}</span><button className="min-h-11 disabled:opacity-40" disabled={(page + 1) * 25 >= tasks.data.count} onClick={() => void navigate({ search: { ...search, page: page + 1 } })}>Suivant</button></div>
      </>}
    </div>
    {draft ? <TaskDialog open onOpenChange={(open) => { if (!open) setDraft(null); }} initial={draft} /> : null}
    <Dialog open={Boolean(completed)} onOpenChange={(open) => { if (!open) setCompleted(null); }}><DialogContent><DialogHeader><DialogTitle>Prévoir la relance suivante ?</DialogTitle><DialogDescription>La tâche est terminée. Vous pouvez planifier la prochaine étape, ou fermer cette fenêtre.</DialogDescription></DialogHeader><div className="flex flex-wrap gap-2">{[{ label: "J+3", days: 3 }, { label: "J+7", days: 7 }, { label: "Date libre", days: 0 }].map(({ label, days }) => <button key={label} className="min-h-11 rounded-lg border border-border px-4" onClick={() => { if (completed) setDraft({ title: completed.title, due_date: plusDays(today, days), contact_id: completed.contact_id, opportunity_id: completed.opportunity_id }); setCompleted(null); }}>{label}</button>)}</div></DialogContent></Dialog>
  </AppShell>;
}