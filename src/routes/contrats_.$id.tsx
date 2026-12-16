import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { GardeContrats } from "@/components/GardeContrats";
import { calculerAlertes } from "@/lib/contrat/alertes";
import { formaterDate, formaterMontant } from "@/lib/contrat/dates";
import { chargerLignes, situationsDepuis } from "@/lib/contrat/donnees";
import { alertesAVenir, genererIcs } from "@/lib/contrat/ics";
import { extraireNombre, modeleCourrier, montantRevise, variationPct } from "@/lib/contrat/revision";
import { caAnnuel, valeurSurDuree } from "@/lib/contrat/suivi";
import { telecharger } from "@/lib/contrat/telecharger";
import { supabase } from "@/integrations/supabase/client";
import { PRIVATE_FILE_BUCKET } from "@/lib/private-files";
import { localDate } from "@/lib/tasks";
import { useAcces } from "@/lib/useAcces";

export const Route = createFileRoute("/contrats_/$id")({
  head: () => ({ meta: [{ title: "Contrat — Nova Signal CRM" }, { name: "robots", content: "noindex" }] }),
  component: DetailPage,
});

function DetailPage() {
  return <AppShell title="Contrat" actions={<Link to="/contrats" className="inline-flex min-h-11 items-center text-sm text-primary">← Tous les contrats</Link>}><GardeContrats><Detail /></GardeContrats></AppShell>;
}

function Detail() {
  const { id } = Route.useParams();
  const { contrats } = useAcces();
  const lignes = useQuery({ queryKey: ["contrats", "lignes"], queryFn: chargerLignes, enabled: contrats });
  const [indiceNouveau, setIndiceNouveau] = useState("");
  const [partFixe, setPartFixe] = useState("");
  const [courrier, setCourrier] = useState<string | null>(null);

  if (lignes.isPending) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (lignes.isError) return <p role="alert" className="text-sm text-destructive">Impossible de charger le contrat.</p>;
  const ligne = lignes.data.find((l) => l.id === id);
  if (!ligne) return <p className="text-sm text-muted-foreground">Contrat introuvable.</p>;

  const historique = lignes.data.filter((l) => l.cle === ligne.cle);
  const sit = situationsDepuis(lignes.data).find((s) => s.cle === ligne.cle);
  const alertes = sit ? calculerAlertes(sit) : [];
  const aujourdhui = localDate();
  const ouvrirFichier = async (chemin: string) => {
    const { data, error } = await supabase.storage.from(PRIVATE_FILE_BUCKET).createSignedUrl(chemin, 60);
    if (error || !data) { toast.error("Impossible d'ouvrir le fichier."); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  };

  const ref = extraireNombre(sit?.indice_reference);
  const nouveau = extraireNombre(indiceNouveau);
  const pf = partFixe === "" ? 0 : Number(partFixe.replace(",", "."));
  const peutReviser = Boolean(sit && sit.montant_ht !== null && ref && nouveau && Number.isFinite(pf));
  const nouveauMontant = peutReviser && sit && ref && nouveau ? montantRevise(sit.montant_ht as number, ref, nouveau, pf) : null;

  return (
    <div className="space-y-6">
      <section className="panel p-4">
        <h2 className="font-display text-xl font-semibold">{ligne.client} – {ligne.site} – {ligne.activite}</h2>
        {sit ? (
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Montant HT</dt><dd>{sit.montant_ht === null ? "—" : `${formaterMontant(sit.montant_ht, sit.devise)} (${sit.periodicite ?? "périodicité ?"})`}</dd></div>
            <div><dt className="text-muted-foreground">CA annuel</dt><dd>{formaterMontant(caAnnuel(sit), sit.devise)}</dd></div>
            <div><dt className="text-muted-foreground">Valeur sur la durée</dt><dd>{valeurSurDuree(sit) === null ? "—" : formaterMontant(valeurSurDuree(sit) as number, sit.devise)}</dd></div>
            <div><dt className="text-muted-foreground">Effet → échéance</dt><dd>{formaterDate(sit.date_effet)} → {formaterDate(sit.date_echeance)}</dd></div>
            <div><dt className="text-muted-foreground">Reconduction tacite</dt><dd>{sit.reconduction_tacite === null ? "—" : sit.reconduction_tacite ? "Oui" : "Non"}</dd></div>
            <div><dt className="text-muted-foreground">Date limite de dénonciation</dt><dd>{formaterDate(sit.date_limite_denonciation)}{sit.preavis_denonciation_jours !== null ? ` (préavis ${sit.preavis_denonciation_jours} j)` : ""}</dd></div>
            <div><dt className="text-muted-foreground">Indexation</dt><dd>{sit.indice ?? "—"}{sit.date_revision ? ` — révision ${formaterDate(sit.date_revision)}` : ""}</dd></div>
            <div><dt className="text-muted-foreground">Formule</dt><dd>{sit.formule ?? "—"}</dd></div>
          </dl>
        ) : <p className="mt-2 text-sm text-muted-foreground">Cette version n'est plus la version courante.</p>}
        {ligne.file_url ? <button className="mt-3 min-h-11 rounded-lg border border-border px-3 text-sm" onClick={() => void ouvrirFichier(ligne.file_url as string)}>Ouvrir le fichier du contrat</button> : null}
        {ligne.points_a_verifier.length ? <div className="mt-3 rounded-lg border border-border p-3 text-sm"><p className="font-semibold">Points à vérifier</p><ul className="list-disc pl-5">{ligne.points_a_verifier.map((p, k) => <li key={k}>{p}</li>)}</ul></div> : null}
      </section>

      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-lg font-semibold">Alertes</h2>
          <button className="min-h-11 rounded-lg border border-border px-3 text-sm" onClick={() => { const a = alertesAVenir(alertes, aujourdhui); if (!a.length) { toast.info("Aucune alerte à venir."); return; } telecharger("alertes-contrat.ics", genererIcs(a), "text/calendar;charset=utf-8"); }}>Ajouter à l'agenda (.ics)</button></div>
        {!alertes.length ? <p className="mt-2 text-sm text-muted-foreground">Aucune date exploitable : renseignez une échéance, une révision ou une date limite.</p> :
          <ul className="mt-2 space-y-1 text-sm">{alertes.sort((a, b) => (a.date < b.date ? -1 : 1)).map((a) => <li key={a.uid} className={a.date < aujourdhui ? "text-muted-foreground line-through" : ""}>{formaterDate(a.date)} — {a.titre}</li>)}</ul>}
      </section>

      {sit && sit.indice_reference ? (
        <section className="panel p-4">
          <h2 className="font-display text-lg font-semibold">Révision de prix</h2>
          <p className="mt-1 text-sm text-muted-foreground">Indice de référence : {sit.indice_reference}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">Nouvel indice<input className="min-h-11 rounded-lg border border-border bg-background px-3" inputMode="decimal" value={indiceNouveau} onChange={(e) => setIndiceNouveau(e.target.value)} /></label>
            <label className="grid gap-1 text-sm">Part fixe (%)<input className="min-h-11 rounded-lg border border-border bg-background px-3" inputMode="decimal" value={partFixe} onChange={(e) => setPartFixe(e.target.value)} /></label>
          </div>
          {nouveauMontant !== null && sit.montant_ht !== null ? (
            <div className="mt-3 text-sm"><p>Nouveau montant HT : <strong>{formaterMontant(nouveauMontant, sit.devise)}</strong> ({variationPct(sit.montant_ht, nouveauMontant) >= 0 ? "+" : ""}{variationPct(sit.montant_ht, nouveauMontant).toFixed(2).replace(".", ",")} %)</p>
              <button className="mt-2 min-h-11 rounded-lg border border-border px-3" onClick={() => ref && nouveau && setCourrier(modeleCourrier({ client: sit.client, site: sit.site, activite: sit.activite, dateRevision: sit.date_revision, indice: sit.indice, indiceReference: ref, indiceNouveau: nouveau, ancienMontant: sit.montant_ht as number, nouveauMontant, periodicite: sit.periodicite, devise: sit.devise, formule: sit.formule, partFixePct: pf }))}>Générer le courrier</button></div>
          ) : <p className="mt-3 text-sm text-muted-foreground">Saisissez le nouvel indice (l'indice de référence doit être un nombre).</p>}
          {courrier ? <div className="mt-3"><textarea readOnly rows={14} value={courrier} className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs" /><button className="mt-2 min-h-11 rounded-lg border border-border px-3 text-sm" onClick={() => telecharger("courrier-revision.txt", courrier)}>Télécharger</button></div> : null}
        </section>
      ) : null}

      {Array.isArray(ligne.pilotage) && ligne.pilotage.length ? (
        <section className="panel p-4">
          <h2 className="font-display text-lg font-semibold">Pilotage du contrat</h2>
          <p className="mt-1 text-xs text-muted-foreground">Relevé par IA avec citation du contrat : à contrôler.</p>
          <ul className="mt-2 space-y-2 text-sm">{(ligne.pilotage as { rubrique: string; libelle: string; detail: string; extrait: string }[]).map((e, k) => <li key={k} className="rounded-lg border border-border p-2"><p><span className="text-xs text-muted-foreground">{e.rubrique}</span> — <strong>{e.libelle}</strong>{e.detail ? ` : ${e.detail}` : ""}</p><blockquote className="mt-1 border-l-2 border-border pl-2 text-xs">« {e.extrait} »</blockquote></li>)}</ul>
        </section>
      ) : null}

      <section className="panel p-4">
        <h2 className="font-display text-lg font-semibold">Historique des versions</h2>
        <ul className="mt-2 space-y-1 text-sm">{historique.map((h) => <li key={h.id}><Link to="/contrats/$id" params={{ id: h.id }} className="text-primary">{new Date(h.created_at).toLocaleDateString("fr-FR")}</Link> — {h.type_document === "avenant" ? `Avenant ${h.numero_avenant ?? ""}` : "Contrat"}{h.courant ? " (courant)" : ""}{h.fichier_origine ? ` — ${h.fichier_origine}` : ""}</li>)}</ul>
      </section>
    </div>
  );
}
