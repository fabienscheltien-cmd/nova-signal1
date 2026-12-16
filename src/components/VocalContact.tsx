import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { TAILLE_MAX_AUDIO, traiterAudio } from "@/lib/audio.functions";

/** Enregistre (micro du navigateur) ou reçoit un fichier audio ; la date de l'échange = début d'enregistrement ou moment du dépôt. */
export function VocalContact({ contactId }: { contactId: string }) {
  const qc = useQueryClient();
  const envoyer = useServerFn(traiterAudio);
  const [etat, setEtat] = useState<"repos" | "enregistrement" | "traitement">("repos");
  const [secondes, setSecondes] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const morceaux = useRef<Blob[]>([]);
  const debut = useRef<Date>(new Date());
  const minuteur = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (minuteur.current) clearInterval(minuteur.current); recorder.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const traiter = async (audio: File, quand: Date) => {
    if (audio.size > TAILLE_MAX_AUDIO) { toast.error("Fichier trop volumineux (25 Mo maximum)."); setEtat("repos"); return; }
    setEtat("traitement");
    try {
      const f = new FormData();
      f.append("audio", audio); f.append("contactId", contactId); f.append("occurredAt", quand.toISOString());
      const r = await envoyer({ data: f });
      toast.success(r.resumeDisponible ? "Échange transcrit et fiche mise à jour" : "Échange transcrit (résumé indisponible)");
      void qc.invalidateQueries({ queryKey: ["interactions", contactId] });
      void qc.invalidateQueries({ queryKey: ["memoire", contactId] });
      void qc.invalidateQueries({ queryKey: ["contacts"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Traitement impossible."); } finally { setEtat("repos"); }
  };

  const demarrer = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { toast.error("L'enregistrement n'est pas disponible sur ce navigateur : déposez un fichier audio."); return; }
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(flux);
      morceaux.current = []; debut.current = new Date();
      rec.ondataavailable = (e) => { if (e.data.size) morceaux.current.push(e.data); };
      rec.onstop = () => {
        flux.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        void traiter(new File(morceaux.current, `echange.${ext}`, { type }), debut.current);
      };
      rec.start(); recorder.current = rec; setSecondes(0); setEtat("enregistrement");
      minuteur.current = setInterval(() => setSecondes((s) => s + 1), 1000);
    } catch { toast.error("Micro inaccessible : autorisez-le dans le navigateur."); }
  };
  const arreter = () => { if (minuteur.current) clearInterval(minuteur.current); recorder.current?.stop(); };
  const mmss = `${String(Math.floor(secondes / 60)).padStart(2, "0")}:${String(secondes % 60).padStart(2, "0")}`;

  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-sm font-medium">Échange vocal</p>
      <p className="mt-1 text-xs text-muted-foreground">Enregistrez ou déposez un audio : il est transcrit, résumé, et la fiche du contact est complétée. L'audio n'est pas conservé.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {etat === "enregistrement" ? <button className="min-h-11 rounded-lg bg-destructive px-4 text-sm font-medium text-white" onClick={arreter}>Arrêter ({mmss})</button>
          : <button disabled={etat === "traitement"} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50" onClick={() => void demarrer()}>● Enregistrer</button>}
        <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border px-4 text-sm ${etat !== "repos" ? "pointer-events-none opacity-50" : ""}`}>
          Déposer un audio
          <input type="file" accept="audio/*" className="sr-only" disabled={etat !== "repos"} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void traiter(f, new Date()); }} />
        </label>
        {etat === "traitement" ? <span role="status" className="text-sm text-muted-foreground">Transcription en cours…</span> : null}
      </div>
    </div>
  );
}
