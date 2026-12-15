import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CSV_FIELDS, parseContactCsv, prepareCsvContacts, suggestCsvMapping, type CsvTable, type CsvMapping } from "@/lib/contact-csv";
import { importCsvContacts } from "@/lib/contacts.functions";

const FIELD_LABELS = { full_name: "Nom complet", email: "Email", title: "Poste", phone: "Téléphone", linkedin_url: "URL LinkedIn" };
export function ContactCsvImport() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [table, setTable] = useState<CsvTable | null>(null);
  const [mapping, setMapping] = useState<CsvMapping>({});
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ added: number; skipped: number } | null>(null);
  const runImport = useServerFn(importCsvContacts);
  const prepared = table && mapping.full_name !== undefined ? prepareCsvContacts(table, mapping) : null;
  const mutation = useMutation({
    mutationFn: () => runImport({ data: prepared?.valid ?? [] }),
    onSuccess: (data) => { setResult(data); void qc.invalidateQueries({ queryKey: ["contacts"] }); toast.success(`${data.added} contact(s) importé(s)`); },
    onError: (e: Error) => setError(e.message),
  });
  return <>
    <button className="min-h-11 rounded-lg border border-border bg-card px-4 text-sm font-medium" onClick={() => { setOpen(true); setTable(null); setMapping({}); setResult(null); setError(""); }}>Importer CSV</button>
    <Dialog open={open} onOpenChange={(value) => { if (!mutation.isPending) setOpen(value); }}>
      <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-h-[90dvh] sm:max-w-2xl">
        <DialogHeader><DialogTitle>Importer des contacts</DialogTitle><DialogDescription>Fichier CSV UTF-8, virgule ou point-virgule, 500 lignes maximum. Les emails déjà présents sont ignorés, jamais remplacés.</DialogDescription></DialogHeader>
        <label className="text-sm font-medium" htmlFor="csv-file">Fichier CSV</label>
        <input id="csv-file" type="file" accept=".csv,text/csv" disabled={mutation.isPending} className="w-full min-w-0 text-base" onChange={async (e) => {
          const file = e.target.files?.[0]; if (!file) return;
          setError(""); setResult(null); setTable(null);
          if (file.size > 2_000_000) { setError("Le fichier dépasse 2 Mo."); return; }
          try { const parsed = parseContactCsv(await file.text()); setTable(parsed); setMapping(suggestCsvMapping(parsed.headers)); }
          catch (err) { setError(err instanceof Error ? err.message : "Impossible de lire le CSV."); }
        }} />
        {table && !result ? <>
          <div className="grid gap-3 sm:grid-cols-2">{CSV_FIELDS.map((field) => <label key={field} className="text-sm">{FIELD_LABELS[field]}{field === "full_name" ? " *" : ""}
            <select className="mt-1 min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base" value={mapping[field] ?? ""} disabled={mutation.isPending} onChange={(e) => { const next = { ...mapping }; if (e.target.value === "") delete next[field]; else next[field] = Number(e.target.value); setMapping(next); }}>
              <option value="">Non importé</option>{table.headers.map((h, index) => <option key={index} value={index}>{h || `Colonne ${index + 1}`}</option>)}
            </select></label>)}</div>
          {prepared ? <>
            <p className="text-sm" role="status">{prepared.valid.length} contact(s) prêt(s) · {prepared.duplicates} doublon(s) dans le fichier · {prepared.issues.length} ligne(s) ignorée(s).</p>
            <ul className="max-h-32 overflow-y-auto space-y-1 text-sm text-destructive">{prepared.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
            <div className="rounded-lg border border-border p-3 text-sm"><p className="font-medium">Aperçu des 5 premiers contacts</p>{prepared.valid.slice(0, 5).map((contact, i) => <p key={i} className="mt-1 break-words">{contact.full_name} — {contact.email || "Sans email"}</p>)}</div>
          </> : <p className="text-sm text-muted-foreground">Associez la colonne Nom complet pour afficher l’aperçu.</p>}
          <button className="min-h-11 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50" disabled={!prepared?.valid.length || mutation.isPending} onClick={() => { setError(""); mutation.mutate(); }}>{mutation.isPending ? "Import en cours…" : "Confirmer l’import"}</button>
        </> : null}
        {result ? <p role="status" className="rounded-lg bg-secondary p-4 text-sm">Import terminé : {result.added} contact(s) ajouté(s), {result.skipped} email(s) déjà présent(s) ignoré(s).</p> : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </DialogContent>
    </Dialog>
  </>;
}