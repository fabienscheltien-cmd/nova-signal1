import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { taskOverview } from "@/lib/tasks.functions";
import { localDate } from "@/lib/tasks";
import { useAuth } from "@/lib/useAuth";

export function TaskOverview({ contactId }: { contactId?: string }) {
  const { session } = useAuth();
  const get = useServerFn(taskOverview);
  const today = localDate();
  const overview = useQuery({ queryKey: ["tasks", "overview", contactId ?? "all", today], enabled: Boolean(session), queryFn: () => get({ data: { today, ...(contactId ? { contact: contactId } : {}) } }) });
  return <section className="panel p-5">
    <h2 className="font-display text-lg">{contactId ? "Prochaine relance" : "Relances du jour"}</h2>
    {overview.isError ? <p role="alert" className="mt-2 text-sm text-destructive">Impossible de charger les relances.</p> : overview.isPending ? <p className="mt-2 text-sm text-muted-foreground">Chargement…</p> : contactId ? <p className="mt-2 text-sm">{overview.data.next ? `${overview.data.next.title} · ${new Date(`${overview.data.next.due_date}T12:00:00`).toLocaleDateString("fr-FR")}` : "Aucune relance planifiée."}</p> : <>
      <Link to="/relances" search={{ onglet: "retard" }} className="mt-2 inline-block text-sm text-destructive">{overview.data.overdue} relance(s) en retard</Link>
      <ul className="mt-3 space-y-2">{overview.data.due.map((task) => <li key={task.id} className="text-sm"><Link to="/relances" search={{ onglet: "aujourdhui" }} className="text-primary hover:underline">{task.title}</Link></li>)}</ul>
      {!overview.data.due.length ? <p className="mt-2 text-sm text-muted-foreground">Aucune relance prévue aujourd’hui.</p> : null}
    </>}
    <Link to="/relances" search={contactId ? { contact: contactId, onglet: "semaine" } : { onglet: "aujourdhui" }} className="mt-3 inline-flex min-h-11 items-center text-sm text-primary hover:underline">Voir les relances →</Link>
  </section>;
}