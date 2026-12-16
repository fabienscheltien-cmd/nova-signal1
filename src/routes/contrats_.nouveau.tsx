import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { GardeContrats } from "@/components/GardeContrats";
import { calculerAlertes, fusionnerAlertes, type Situation } from "@/lib/contrat/alertes";
import { analyserConformite, NIVEAUX, rapportMarkdown, type Constat } from "@/lib/contrat/conformite";
import { formaterDate } from "@/lib/contrat/dates";
import { enregistrerContrats, EXTENSIONS_ACCEPTEES, type Fichier } from "@/lib/contrat/donnees";
import { alertesAVenir, genererIcs } from "@/lib/contrat/ics";
import { lireTexte, LectureErreur, MESSAGE_PDF } from "@/lib/contrat/lecture";
import { lignesInitiales, scinder, type LigneScission } from "@/lib/contrat/multisite";
import { analyserTexte } from "@/lib/contrat/prefill";
import { ACTIVITES, analyserLot, PERIODICITES, valider, type ContratJSON, type ResultatAnalyse } from "@/lib/contrat/schema";
import { telecharger } from "@/lib/contrat/telecharger";
import { localDate } from "@/lib/tasks";
import { analyserContratIA, lirePdf, type ResultatIA } from "@/lib/analyse-contrat.functions";
import { useAuth } from "@/lib/useAuth";

export const Route = createFileRoute("/contrats_/nouveau")({
  head: () => ({ meta: [{ title: "Nouveau contrat — Nova Signal CRM" }, { name: "robots", content: "noindex" }] }),
  component: NouveauPage,
});

function NouveauPage() {
  return <AppShell title="Nouveau contrat" subtitle="Déposez le contrat (PDF, Word ou texte) ou collez le JSON d'analyse, vérifiez, puis validez"><GardeContrats><Assistant /></GardeContrats></AppShell>;
}

const champ = "min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm";
const nul = (v: string) => (v.trim() === "" ? null : v);

function Assistant() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [json, setJson] = useState("");
  const [fichier, setFichier] = useState<Fichier | null>(null);
  const [texte, setTexte] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [lot, setLot] = useState<ResultatAnalyse[]>([]);
  const [i, setI] = useState(0);
  const [edit, setEdit] = useState<ContratJSON | null>(null);
  const [lignes, setLignes] = useState<LigneScission[]>([]);
  const [conformite, setConformite] = useState<Constat[] | null>(null);
  const [enCours, setEnCours] = useState(false);
  const lancerIA = useServerFn(analyserContratIA);
  const lecturePdf = useServerFn(lirePdf);
  const [ia, setIa] = useState<(ResultatIA & { tronque: boolean }) | null>(null);
  const [iaEnCours, setIaEnCours] = useState(false);
  const [fait, setFait] = useState<{ contrats: ContratJSON[] } | null>(null);

  const choisir = (r: ResultatAnalyse[], index = 0) => {
    setLot(r); setI(index);
    const d = r[index]?.donnees ?? null;
    setEdit(d ? structuredClone(d) : null);
    setLignes(d && (d.multi_site || d.sites_detectes.length > 1) ? lignesInitiales(d) : []);
  };

  const lireFichier = async (f: File) => {
    setMessage(null); setConformite(null);
    const ext = f.name.includes(".") ? f.name.slice(f.name.lastIndexOf(".")).toLowerCase() : "";
    if (!EXTENSIONS_ACCEPTEES.includes(ext)) { setMessage("Format non accepté : utilisez .pdf, .docx ou .txt."); return; }
    setFichier({ nom: f.name, type: f.type, contenu: f });
    setIa(null);
    try {
      let t: string;
      if (ext === ".pdf") {
        setMessage("Lecture du PDF en cours…");
        const fd = new FormData(); fd.append("pdf", f);
        t = (await lecturePdf({ data: fd })).texte;
      } else {
        t = (await lireTexte(f.name, new Uint8Array(await f.arrayBuffer()))).texte;
      }
      setTexte(t);
      const r = analyserTexte(t, localDate());
      choisir([r]);
      setConformite(analyserConformite(t, r.donnees));
      setMessage("Pré-remplissage automatique : chaque valeur est à vérifier, surtout celles marquées « calculée ». Analyse IA lancée.");
      void analyserIA(t, r.donnees);
    } catch (e) {
      setTexte(null);
      setMessage(e instanceof Error ? e.message : "Lecture impossible. Collez le JSON d'analyse.");
    }
  };
  const analyserIA = async (t: string, d: ContratJSON | null) => {
    setIaEnCours(true);
    try { setIa(await lancerIA({ data: { texte: t, donnees: d ? JSON.stringify({ ...d, preuves: undefined }) : "" } })); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Analyse IA impossible."); } finally { setIaEnCours(false); }
  };
  const analyserColle = () => { setMessage(null); choisir(analyserLot(json)); setFait(null); };

  const maj = <K extends keyof ContratJSON>(k: K, v: ContratJSON[K]) => setEdit((e) => (e ? { ...e, [k]: v } : e));
  const multi = lignes.length > 0;
  const scission = edit && multi ? scinder(edit, lignes) : null;
  const revalide = edit ? valider(edit) : null;
  const erreurs = scission ? scission.erreurs : revalide ? revalide.erreurs : lot[i]?.erreurs ?? [];
  const aEnregistrer: ContratJSON[] = scission ? scission.contrats : revalide?.donnees && revalide.donnees.client && revalide.donnees.site && revalide.donnees.activite ? [revalide.donnees] : [];
  const manque = edit && !multi && (!edit.client || !edit.site || !edit.activite);
  const peut = Boolean(edit) && aEnregistrer.length > 0 && !erreurs.length && !manque && !enCours;

  const alertes = () => {
    const aujourdhui = localDate();
    const sits = aEnregistrer.map((c): Situation => ({ cle: `${c.client}|${c.site}|${c.activite}`.toLowerCase(), client: c.client ?? "", site: c.site ?? "", activite: c.activite ?? "", type_document: c.type_document ?? "contrat",
      numero_avenant: c.numero_avenant, montant_ht: c.montant_ht, periodicite: c.periodicite, devise: c.devise, date_effet: c.date_effet, date_echeance: c.date_echeance, duree_mois: c.duree_mois,
      reconduction_tacite: c.reconduction_tacite, duree_reconduction_mois: c.duree_reconduction_mois, preavis_denonciation_jours: c.preavis_denonciation_jours,
      date_limite_denonciation: c.date_limite_denonciation, indice: c.indexation.indice, formule: c.indexation.formule, date_revision: c.indexation.date_revision,
      indice_reference: c.indexation.indice_reference, groupe_origine: aEnregistrer.length > 1 ? "lot" : null }));
    return alertesAVenir(fusionnerAlertes(sits.flatMap(calculerAlertes)), aujourdhui);
  };
  const exporterIcs = () => { const a = alertes(); if (!a.length) { toast.info("Aucune alerte à venir pour ce contrat."); return; } telecharger("alertes-contrat.ics", genererIcs(a), "text/calendar;charset=utf-8"); };

  const valide = async () => {
    if (!session) return;
    setEnCours(true);
    try {
      const bilan = await enregistrerContrats(aEnregistrer, session.user.id, fichier, ia?.pilotage ?? []);
      toast.success(`${bilan.ids.length} contrat(s) enregistré(s)`);
      setFait({ contrats: aEnregistrer });
      if (bilan.ids.length === 1 && bilan.ids[0]) void navigate({ to: "/contrats/$id", params: { id: bilan.ids[0] } });
      else void navigate({ to: "/contrats" });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Enregistrement impossible."); } finally { setEnCours(false); }
  };

  return (
    <div className="space-y-6">
      <section className="panel p-4">
        <h2 className="font-display text-lg font-semibold">1. Source</h2>
        <label className="mt-3 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border p-4 text-center text-sm"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void lireFichier(f); }}>
          <span>Glissez le contrat ici ou cliquez pour le choisir ({EXTENSIONS_ACCEPTEES.join(", ")})</span>
          {fichier ? <span className="mt-1 text-xs text-muted-foreground">Fichier : {fichier.nom} (sera rangé sans écraser l'existant)</span> : null}
          <input type="file" accept={EXTENSIONS_ACCEPTEES.join(",")} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void lireFichier(f); e.target.value = ""; }} />
        </label>
        <label className="mt-3 grid gap-1 text-sm">Ou collez le JSON de l'analyse (un ou plusieurs blocs)
          <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={6} className="rounded-lg border border-border bg-background p-3 font-mono text-xs" />
        </label>
        <button className="mt-3 min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" onClick={analyserColle}>Analyser le JSON collé</button>
        {message ? <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p> : null}
      </section>

      {lot.length > 1 ? (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Blocs analysés">
          {lot.map((r, k) => <button key={k} role="tab" aria-selected={k === i} className={`min-h-11 rounded-lg border px-3 text-sm ${k === i ? "border-primary bg-primary text-primary-foreground" : "border-border"}`} onClick={() => choisir(lot, k)}>Bloc {k + 1}{r.donnees ? "" : " ⚠"}</button>)}
          <p className="w-full text-xs text-muted-foreground">Chaque bloc s'enregistre séparément : validez-les un par un.</p>
        </div>
      ) : null}

      {lot[i] && !edit ? <section className="panel border-destructive/50 p-4" role="alert"><h2 className="font-display text-lg font-semibold">Analyse impossible</h2><ul className="mt-2 list-disc pl-5 text-sm">{lot[i]!.erreurs.map((e, k) => <li key={k}>{e}</li>)}</ul></section> : null}

      {edit ? (
        <section className="panel p-4">
          <h2 className="font-display text-lg font-semibold">2. Vérification</h2>
          {multi ? <p role="status" className="mt-2 rounded-lg bg-muted p-3 text-sm">Contrat multi-site : « Valider » reste bloqué tant que chaque site + activité n'a pas sa ligne ci-dessous. Les montants ne sont jamais répartis automatiquement.</p> : null}
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <label className="grid gap-1 text-sm">Client<input className={champ} value={edit.client ?? ""} onChange={(e) => maj("client", nul(e.target.value))} /></label>
            {!multi ? <label className="grid gap-1 text-sm">Site<input className={champ} value={edit.site ?? ""} onChange={(e) => maj("site", nul(e.target.value))} /></label> : null}
            {!multi ? <label className="grid gap-1 text-sm">Activité
              <select className={champ} value={edit.activite ?? ""} onChange={(e) => maj("activite", (nul(e.target.value) as ContratJSON["activite"]))}><option value="">—</option>{ACTIVITES.map((a) => <option key={a}>{a}</option>)}</select></label> : null}
            {!multi ? <label className="grid gap-1 text-sm">Montant HT<input className={champ} inputMode="decimal" value={edit.montant_ht ?? ""} onChange={(e) => maj("montant_ht", e.target.value === "" ? null : Number(e.target.value.replace(",", ".")))} /></label> : null}
            {!multi ? <label className="grid gap-1 text-sm">Périodicité
              <select className={champ} value={edit.periodicite ?? ""} onChange={(e) => maj("periodicite", nul(e.target.value) as ContratJSON["periodicite"])}><option value="">—</option>{PERIODICITES.map((p) => <option key={p}>{p}</option>)}</select></label> : null}
            {!multi ? <label className="grid gap-1 text-sm">Date d'effet<input type="date" className={champ} value={edit.date_effet ?? ""} onChange={(e) => maj("date_effet", nul(e.target.value))} /></label> : null}
            {!multi ? <label className="grid gap-1 text-sm">Date d'échéance<input type="date" className={champ} value={edit.date_echeance ?? ""} onChange={(e) => maj("date_echeance", nul(e.target.value))} /></label> : null}
            {!multi ? <label className="grid gap-1 text-sm">Date limite de dénonciation<input type="date" className={champ} value={edit.date_limite_denonciation ?? ""} onChange={(e) => maj("date_limite_denonciation", nul(e.target.value))} /></label> : null}
            <label className="grid gap-1 text-sm">Préavis (jours)<input className={champ} inputMode="numeric" value={edit.preavis_denonciation_jours ?? ""} onChange={(e) => maj("preavis_denonciation_jours", e.target.value === "" ? null : Number(e.target.value))} /></label>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-primary" checked={edit.reconduction_tacite ?? false} onChange={(e) => maj("reconduction_tacite", e.target.checked)} />Reconduction tacite</label>
          </div>

          {multi ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th>Site</th><th>Activité</th><th>Montant HT</th><th>Périodicité</th><th>Effet</th><th>Échéance</th><th></th></tr></thead>
                <tbody>{lignes.map((l, k) => {
                  const set = (patch: Partial<LigneScission>) => setLignes((ls) => ls.map((x, j) => (j === k ? { ...x, ...patch } : x)));
                  return <tr key={k} className="align-top">
                    <td className="pr-1"><input aria-label="Site" className={champ} value={l.site ?? ""} onChange={(e) => set({ site: nul(e.target.value) })} /></td>
                    <td className="pr-1"><select aria-label="Activité" className={champ} value={l.activite ?? ""} onChange={(e) => set({ activite: nul(e.target.value) })}><option value="">—</option>{ACTIVITES.map((a) => <option key={a}>{a}</option>)}</select></td>
                    <td className="pr-1"><input aria-label="Montant HT" className={champ} inputMode="decimal" value={l.montant_ht ?? ""} onChange={(e) => set({ montant_ht: nul(e.target.value) })} /></td>
                    <td className="pr-1"><select aria-label="Périodicité" className={champ} value={l.periodicite ?? ""} onChange={(e) => set({ periodicite: nul(e.target.value) })}><option value="">—</option>{PERIODICITES.map((p) => <option key={p}>{p}</option>)}</select></td>
                    <td className="pr-1"><input aria-label="Date d'effet" type="date" className={champ} value={l.date_effet ?? ""} onChange={(e) => set({ date_effet: nul(e.target.value) })} /></td>
                    <td className="pr-1"><input aria-label="Date d'échéance" type="date" className={champ} value={l.date_echeance ?? ""} onChange={(e) => set({ date_echeance: nul(e.target.value) })} /></td>
                    <td><button className="min-h-11 px-2 text-destructive" aria-label="Retirer la ligne" onClick={() => setLignes((ls) => ls.filter((_, j) => j !== k))}>✕</button></td>
                  </tr>;
                })}</tbody></table>
              <button className="mt-2 min-h-11 text-sm text-primary" onClick={() => setLignes((ls) => [...ls, { site: null, activite: edit.activite, montant_ht: null, periodicite: edit.periodicite, date_effet: edit.date_effet, date_echeance: edit.date_echeance, date_limite_denonciation: null, date_revision: null }])}>+ Ajouter une ligne</button>
            </div>
          ) : null}

          {Object.keys(edit.preuves).length ? <details className="mt-4 text-sm"><summary className="cursor-pointer">Citations du contrat (preuves)</summary><ul className="mt-2 space-y-1">{Object.entries(edit.preuves).map(([k, v]) => <li key={k}><strong>{k}</strong> : « {v} »</li>)}</ul></details> : null}
          {edit.points_a_verifier.length ? <div className="mt-4 rounded-lg border border-border p-3 text-sm"><p className="font-semibold">Points à vérifier</p><ul className="mt-1 list-disc pl-5">{edit.points_a_verifier.map((p, k) => <li key={k}>{p}</li>)}</ul></div> : null}
          {erreurs.length ? <div role="alert" className="mt-4 rounded-lg border border-destructive/50 p-3 text-sm text-destructive"><ul className="list-disc pl-5">{erreurs.map((e, k) => <li key={k}>{e}</li>)}</ul></div> : null}
          {manque ? <p role="alert" className="mt-3 text-sm text-destructive">Client, site et activité sont obligatoires (ils identifient le contrat).</p> : null}

          {aEnregistrer.length ? (
            <div className="mt-4 text-sm"><p className="font-semibold">Alertes qui seront créées ({alertes().length})</p>
              <ul className="mt-1 max-h-48 overflow-y-auto">{alertes().map((a) => <li key={a.uid}>{formaterDate(a.date)} — {a.titre}</li>)}</ul></div>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-2">
            <button disabled={!peut} onClick={() => void valide()} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">{enCours ? "Enregistrement…" : "Valider et enregistrer"}</button>
            <button disabled={!aEnregistrer.length} onClick={exporterIcs} className="min-h-11 rounded-lg border border-border px-4 text-sm disabled:opacity-50">Télécharger les alertes (.ics)</button>
            <Link to="/contrats" className="inline-flex min-h-11 items-center px-4 text-sm text-muted-foreground">Annuler</Link>
          </div>
          {fait ? <p className="mt-2 text-sm text-muted-foreground">Enregistré.</p> : null}
        </section>
      ) : null}

      {texte ? (
        <section className="panel p-4">
          <h2 className="font-display text-lg font-semibold">4. Points critiques et pilotage (IA)</h2>
          <p className="mt-1 text-sm text-muted-foreground">Relecture par IA : incohérences, points déséquilibrés, questions à poser. Le texte du contrat est envoyé au service IA. Chaque point cite un extrait réel du contrat ; ce n'est pas un conseil juridique.</p>
          <button disabled={iaEnCours} className="mt-3 min-h-11 rounded-lg border border-border px-4 text-sm disabled:opacity-50" onClick={() => void analyserIA(texte, edit)}>{iaEnCours ? "Analyse en cours…" : ia ? "Relancer l'analyse" : "Lancer l'analyse approfondie"}</button>
          {ia ? (
            <div className="mt-3 text-sm">
              {!ia.points.length ? <p>Aucun point retenu par l'IA.</p> : <ul className="space-y-3">{ia.points.map((p, k) => <li key={k} className="rounded-lg border border-border p-3">
                <p className="font-semibold">{p.niveau === "risque" ? "🔴" : "🟠"} {p.categorie} – {p.titre}</p>
                <p className="mt-1">{p.probleme}</p>
                <blockquote className="mt-1 border-l-2 border-border pl-2 text-xs">« {p.extrait} »</blockquote>
                {p.question ? <p className="mt-1 text-muted-foreground">À vérifier : {p.question}</p> : null}
                {p.reference ? <a href={p.reference[1]} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-primary">{p.reference[0]}</a> : null}
              </li>)}</ul>}
              {ia.dates ? <div className="mt-4 rounded-lg border border-border p-3"><p className="font-semibold">Dates relevées par l'IA</p>
                <p>Début : {formaterDate(ia.dates.date_effet)} · Fin : {formaterDate(ia.dates.date_echeance)} · Renouvellement : {formaterDate(ia.dates.date_renouvellement)}</p>
                {edit && ((ia.dates.date_effet && edit.date_effet && ia.dates.date_effet !== edit.date_effet) || (ia.dates.date_echeance && edit.date_echeance && ia.dates.date_echeance !== edit.date_echeance))
                  ? <p role="alert" className="mt-1 text-destructive">Différence avec les dates du formulaire ({formaterDate(edit.date_effet)} → {formaterDate(edit.date_echeance)}) : vérifiez dans le contrat avant de valider.</p> : <p className="mt-1 text-muted-foreground">Cohérent avec le formulaire (ou date non relevée). Alertes : 6 et 3 mois avant la fin / le renouvellement.</p>}
                {ia.dates.extrait ? <blockquote className="mt-1 border-l-2 border-border pl-2 text-xs">« {ia.dates.extrait} »</blockquote> : null}</div> : null}
              {ia.pilotage.length ? <div className="mt-4"><p className="font-semibold">Pilotage du contrat ({ia.pilotage.length}) — enregistré avec le contrat</p>
                <ul className="mt-2 space-y-2">{ia.pilotage.map((e, k) => <li key={k} className="rounded-lg border border-border p-2"><p><span className="text-xs text-muted-foreground">{e.rubrique}</span> — <strong>{e.libelle}</strong>{e.detail ? ` : ${e.detail}` : ""}</p><blockquote className="mt-1 border-l-2 border-border pl-2 text-xs">« {e.extrait} »</blockquote></li>)}</ul></div> : null}
              {ia.ecartes ? <p className="mt-2 text-xs text-muted-foreground">{ia.ecartes} point(s) écarté(s) : l'extrait cité n'a pas été retrouvé dans le contrat.</p> : null}
              {ia.tronque ? <p className="mt-1 text-xs text-muted-foreground">Contrat très long : seule la première partie a été analysée.</p> : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {conformite && texte ? (
        <section className="panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-lg font-semibold">3. Conformité (indicatif, droit français)</h2>
            <button className="min-h-11 rounded-lg border border-border px-3 text-sm" onClick={() => telecharger("conformite.md", rapportMarkdown(fichier?.nom ?? "contrat", conformite), "text/markdown;charset=utf-8")}>Télécharger le rapport</button></div>
          <ul className="mt-3 space-y-3 text-sm">{conformite.map((c, k) => <li key={k} className="rounded-lg border border-border p-3"><p className="font-semibold">{NIVEAUX[c.niveau]} – {c.clause}</p><p className="mt-1">{c.probleme}</p><p className="mt-1 text-muted-foreground">{c.recommandation}</p>
            {c.extrait ? <blockquote className="mt-1 border-l-2 border-border pl-2 text-xs">{c.extrait}</blockquote> : null}
            {c.references.map(([lib, url]) => <a key={url} href={url} target="_blank" rel="noreferrer" className="mr-3 text-xs text-primary">{lib}</a>)}</li>)}</ul>
          <p className="mt-3 text-xs text-muted-foreground">Contrôle par règles, sans valeur de conseil juridique.</p>
        </section>
      ) : null}
    </div>
  );
}
