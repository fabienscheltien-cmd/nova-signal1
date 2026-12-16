import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { GardeContrats } from "@/components/GardeContrats";
import { calculerAlertes, fusionnerAlertes } from "@/lib/contrat/alertes";
import { formaterDate, formaterMontant } from "@/lib/contrat/dates";
import { chargerLignes, jalonsTraites, marquerTraite, situationsDepuis } from "@/lib/contrat/donnees";
import { genererIcs, alertesAVenir } from "@/lib/contrat/ics";
import { aTraiter, caMensuel, caParClient, caTotal, estActif, timeline, caAnnuel } from "@/lib/contrat/suivi";
import { telecharger } from "@/lib/contrat/telecharger";
import { localDate } from "@/lib/tasks";
import { useAcces } from "@/lib/useAcces";

export const Route = createFileRoute("/contrats")({
  head: () => ({ meta: [{ title: "Contrats — Nova Signal CRM" }, { name: "robots", content: "noindex" }] }),
  component: ContratsPage,
});

function ContratsPage() {
  return (
    <AppShell title="Contrats" subtitle="Suivi, échéances et alertes" actions={<Link to="/contrats/nouveau" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">+ Nouveau contrat</Link>}>
      <GardeContrats><Suivi /></GardeContrats>
    </AppShell>
  );
}

function Suivi() {
  const qc = useQueryClient();
  const { contrats } = useAcces();
  const aujourdhui = localDate();
  const lignes = useQuery({ queryKey: ["contrats", "lignes"], queryFn: chargerLignes, enabled: contrats });
  const traites = useQuery({ queryKey: ["contrats", "traites"], queryFn: jalonsTraites, enabled: contrats });
  const traiter = useMutation({ mutationFn: marquerTraite, onSuccess: () => void qc.invalidateQueries({ queryKey: ["contrats", "traites"] }), onError: (e: Error) => toast.error(e.message) });

  if (lignes.isPending || traites.isPending) return <p className="text-sm text-muted-foreground">Chargement des contrats…</p>;
  if (lignes.isError || traites.isError) return <p role="alert" className="text-sm text-destructive">Impossible de charger les contrats. <button className="text-primary" onClick={() => { void lignes.refetch(); void traites.refetch(); }}>Réessayer</button></p>;

  const sits = situationsDepuis(lignes.data);
  const actifs = sits.filter((s) => estActif(s, aujourdhui));
  const urgent = aTraiter(sits, traites.data, aujourdhui);
  const parClient = caParClient(sits, aujourdhui);
  const mensuel = caMensuel(sits, aujourdhui);
  const max = Math.max(1, ...mensuel.map(([, v]) => v));
  const prochains = timeline(sits, aujourdhui, 12);
  const exporter = () => {
    const alertes = alertesAVenir(fusionnerAlertes(sits.flatMap(calculerAlertes)), aujourdhui);
    if (!alertes.length) { toast.info("Aucune alerte à venir à exporter."); return; }
    telecharger("nova-signal-contrats.ics", genererIcs(alertes), "text/calendar;charset=utf-8");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="panel p-4"><p className="text-xs text-muted-foreground">Contrats actifs</p><p className="mt-1 text-2xl font-semibold">{actifs.length}</p></div>
        <div className="panel p-4"><p className="text-xs text-muted-foreground">CA annuel HT (actifs)</p><p className="mt-1 text-2xl font-semibold">{formaterMontant(caTotal(sits, aujourdhui), "EUR")}</p></div>
        <div className="panel p-4"><p className="text-xs text-muted-foreground">Jalons à traiter (≤ 30 j)</p><p className="mt-1 text-2xl font-semibold">{urgent.length}</p></div>
      </div>

      {urgent.length ? (
        <section className="panel border-destructive/50 p-4" aria-label="À traiter">
          <h2 className="font-display text-lg font-semibold">À traiter</h2>
          <ul className="mt-3 space-y-2">
            {urgent.map((j) => (
              <li key={j.identifiant} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span><strong className={j.date < aujourdhui ? "text-destructive" : ""}>{formaterDate(j.date)}</strong> — {j.contrat} — {j.libelle}{j.calculee ? " (calculée)" : ""}</span>
                <button className="min-h-11 rounded-lg border border-border px-3" disabled={traiter.isPending} onClick={() => traiter.mutate(j.identifiant)}>Traité</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">Contrats</h2>
          <button className="min-h-11 rounded-lg border border-border px-3 text-sm" onClick={exporter}>Exporter les alertes vers l'agenda (.ics)</button>
        </div>
        {!sits.length ? <p className="mt-3 text-sm text-muted-foreground">Aucun contrat. <Link to="/contrats/nouveau" className="text-primary">Ajouter le premier contrat</Link></p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground"><tr><th className="py-2 pr-3">Contrat</th><th className="pr-3">Montant HT</th><th className="pr-3">CA annuel</th><th className="pr-3">Échéance</th><th>Statut</th></tr></thead>
              <tbody>
                {sits.map((s) => {
                  const ligne = lignes.data.find((l) => l.courant && l.cle === s.cle && l.type_document === "contrat") ?? lignes.data.find((l) => l.courant && l.cle === s.cle);
                  return (
                    <tr key={s.cle} className="border-t border-border">
                      <td className="py-2 pr-3">{ligne ? <Link to="/contrats/$id" params={{ id: ligne.id }} className="text-primary">{s.client} – {s.site} – {s.activite}</Link> : `${s.client} – ${s.site} – ${s.activite}`}</td>
                      <td className="pr-3">{s.montant_ht === null ? "—" : `${formaterMontant(s.montant_ht, s.devise)} ${s.periodicite ?? ""}`}</td>
                      <td className="pr-3">{formaterMontant(caAnnuel(s), s.devise)}</td>
                      <td className="pr-3">{formaterDate(s.date_echeance)}</td>
                      <td>{estActif(s, aujourdhui) ? "Actif" : "Échu"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel p-4">
        <h2 className="font-display text-lg font-semibold">Prochains jalons (12 mois)</h2>
        {!prochains.length ? <p className="mt-3 text-sm text-muted-foreground">Aucun jalon à venir.</p> : (
          <ul className="mt-3 space-y-1 text-sm">{prochains.map((j) => <li key={j.identifiant}><strong>{formaterDate(j.date)}</strong> — {j.contrat} — {j.libelle}{j.calculee ? " (calculée)" : ""}</li>)}</ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-4">
          <h2 className="font-display text-lg font-semibold">CA annuel par client</h2>
          {!parClient.length ? <p className="mt-3 text-sm text-muted-foreground">Aucune donnée.</p> : <ul className="mt-3 space-y-1 text-sm">{parClient.map(([c, v]) => <li key={c} className="flex justify-between gap-3"><span>{c}</span><span>{formaterMontant(v, "EUR")}</span></li>)}</ul>}
        </section>
        <section className="panel p-4">
          <h2 className="font-display text-lg font-semibold">CA mensuel (12 mois)</h2>
          <ul className="mt-3 space-y-1 text-xs">{mensuel.map(([m, v]) => <li key={m} className="flex items-center gap-2"><span className="w-16 shrink-0">{m.slice(0, 7)}</span><span className="h-3 rounded bg-primary" style={{ width: `${(v / max) * 100}%`, minWidth: v ? 2 : 0 }} /><span>{formaterMontant(v, "EUR")}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
