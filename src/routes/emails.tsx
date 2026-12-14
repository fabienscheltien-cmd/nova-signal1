import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { labelFor } from "@/lib/labels";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanies, fetchContacts, fetchDrafts, fetchNews, TONES } from "@/lib/crm";
import { composeEmail } from "@/lib/ai.functions";
import { connectorStatus, sendOutlookMail } from "@/lib/connectors.functions";

type EmailSearch = { news?: string | undefined; contact?: string | undefined };

export const Route = createFileRoute("/emails")({
  validateSearch: (search: Record<string, unknown>): EmailSearch => {
    const out: EmailSearch = {};
    if (typeof search["news"] === "string") out.news = search["news"];
    if (typeof search["contact"] === "string") out.contact = search["contact"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "Emails IA & envoi Outlook — Nova Signal CRM" },
      {
        name: "description",
        content:
          "Générez des emails de prospection personnalisés par IA, ajustez le ton commercial et envoyez-les via Outlook.",
      },
      { property: "og:title", content: "Emails IA & envoi Outlook — Nova Signal CRM" },
      {
        property: "og:description",
        content: "Rédaction IA, ajustement du ton commercial et envoi direct depuis Outlook.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EmailsPage,
});

const inputCls =
  "w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

function EmailsPage() {
  const search = Route.useSearch();
  const qc = useQueryClient();

  const contacts = useQuery({ queryKey: ["contacts"], queryFn: fetchContacts });
  const companies = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const news = useQuery({ queryKey: ["news"], queryFn: fetchNews });
  const drafts = useQuery({ queryKey: ["drafts"], queryFn: fetchDrafts });

  const statusFn = useServerFn(connectorStatus);
  const status = useQuery({ queryKey: ["connector-status"], queryFn: () => statusFn({}) });
  const composeFn = useServerFn(composeEmail);
  const sendFn = useServerFn(sendOutlookMail);

  const [contactId, setContactId] = useState(search.contact ?? "");
  const [newsId, setNewsId] = useState(search.news ?? "");
  const [tone, setTone] = useState<string>("commercial");
  const [goal, setGoal] = useState("obtenir un premier rendez-vous de 20 minutes");
  const [offer, setOffer] = useState("");
  const [keyPoints, setKeyPoints] = useState("");
  const [availability, setAvailability] = useState("");
  const [reference, setReference] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [to, setTo] = useState("");
  const [draftId, setDraftId] = useState<string | null>(null);

  const contact = (contacts.data ?? []).find((c) => c.id === contactId) ?? null;
  const company = (companies.data ?? []).find((c) => c.id === contact?.company_id) ?? null;
  const newsItem = (news.data ?? []).find((n) => n.id === newsId) ?? null;

  useEffect(() => {
    if (contact?.email) setTo(contact.email);
  }, [contact?.email]);

  const generate = useMutation({
    mutationFn: async (mode: "generate" | "adjust") => {
      const result = await composeFn({
        data: {
          contactName: contact?.full_name ?? "",
          contactTitle: contact?.title ?? "",
          companyName: company?.name ?? "",
          news: newsItem?.content ?? "",
          goal,
          tone,
          senderName: "",
          offer,
          keyPoints,
          availability,
          reference,
          existingBody: mode === "adjust" ? body : "",
          mode,
        },
      });
      return result;
    },
    onSuccess: (result) => {
      setSubject(result.subject);
      setBody(result.body);
      toast.success("Email prêt");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveDraft = useMutation({
    mutationFn: async () => {
      const payload = {
        contact_id: contactId || null,
        news_item_id: newsId || null,
        to_email: to || null,
        subject,
        body,
        tone,
        status: "brouillon",
      };
      if (draftId) {
        const { error } = await supabase.from("email_drafts").update(payload).eq("id", draftId);
        if (error) throw new Error(error.message);
        return draftId;
      }
      const { data, error } = await supabase.from("email_drafts").insert(payload).select("id").single();
      if (error) throw new Error(error.message);
      return (data as { id: string }).id;
    },
    onSuccess: (id) => {
      setDraftId(id);
      toast.success("Brouillon enregistré");
      void qc.invalidateQueries({ queryKey: ["drafts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const send = useMutation({
    mutationFn: async () => {
      if (!to) throw new Error("Renseignez un destinataire.");
      if (!subject || !body) throw new Error("L'objet et le corps sont requis.");
      const result = await sendFn({ data: { to, subject, body } });
      if (!result.sent) throw new Error("Connecteur Outlook non relié : impossible d'envoyer.");
      const id = await saveDraft.mutateAsync();
      const { error } = await supabase
        .from("email_drafts")
        .update({ status: "envoyé", sent_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Email envoyé via Outlook");
      void qc.invalidateQueries({ queryKey: ["drafts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const outlookOn = status.data?.outlook ?? false;

  return (
    <AppShell title="Emails IA" subtitle="Génération, ajustement du ton et envoi Outlook">
      <div className="grid gap-4 xl:grid-cols-3">
        <section className="panel space-y-3 p-5">
          <h2 className="font-display text-xl">Contexte</h2>
          <select className={inputCls} value={contactId} onChange={(e) => setContactId(e.target.value)}>
            <option value="">Contact…</option>
            {(contacts.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
          <select className={inputCls} value={newsId} onChange={(e) => setNewsId(e.target.value)}>
            <option value="">Actualité déclencheuse…</option>
            {(news.data ?? []).map((n) => (
              <option key={n.id} value={n.id}>
                {n.content.slice(0, 60)}
              </option>
            ))}
          </select>
          <select className={inputCls} value={tone} onChange={(e) => setTone(e.target.value)}>
            {TONES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <input
            className={inputCls}
            placeholder="Objectif du mail"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
          <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Éléments de contexte à compléter
            </p>
            <input
              className={inputCls}
              placeholder="Offre / solution proposée (ex. audit data, logiciel SaaS…)"
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
            />
            <textarea
              className={`${inputCls} min-h-16`}
              placeholder="Points clés à intégrer (chiffres, bénéfices, cas client…)"
              value={keyPoints}
              onChange={(e) => setKeyPoints(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Disponibilités proposées (ex. mardi 10h ou jeudi 14h)"
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Lien personnel / relationnel (ex. rencontré au salon VivaTech)"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={generate.isPending}
              onClick={() => generate.mutate("generate")}
              className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
            >
              {generate.isPending ? "Rédaction…" : "Générer"}
            </button>
            <button
              type="button"
              disabled={generate.isPending || !body}
              onClick={() => generate.mutate("adjust")}
              className="flex-1 rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Ajuster le ton
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Outlook : {outlookOn ? "connecté" : "non connecté"}
          </p>
        </section>

        <section className="panel space-y-3 p-5 xl:col-span-2">
          <h2 className="font-display text-xl">Email</h2>
          <input
            className={inputCls}
            placeholder="Destinataire"
            type="email"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="Objet"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <textarea
            className={`${inputCls} min-h-72`}
            placeholder="Le corps du mail apparaîtra ici…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saveDraft.isPending || !subject}
              onClick={() => saveDraft.mutate()}
              className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Enregistrer le brouillon
            </button>
            <button
              type="button"
              disabled={send.isPending || !outlookOn}
              onClick={() => send.mutate()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {send.isPending ? "Envoi…" : "Envoyer via Outlook"}
            </button>
          </div>
        </section>
      </div>

      <section className="mt-6">
        <h2 className="gold-rule font-display text-xl text-foreground">Historique</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(drafts.data ?? []).map((d) => (
            <article key={d.id} className="panel p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wide text-primary">{labelFor(d.status)}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(d.created_at).toLocaleDateString("fr-FR")}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-medium text-foreground">{d.subject}</h3>
              <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{d.body}</p>
              <button
                type="button"
                onClick={() => {
                  setDraftId(d.id);
                  setSubject(d.subject);
                  setBody(d.body);
                  setTone(d.tone);
                  setTo(d.to_email ?? "");
                  setContactId(d.contact_id ?? "");
                  setNewsId(d.news_item_id ?? "");
                }}
                className="mt-3 text-xs text-primary hover:underline"
              >
                Reprendre
              </button>
            </article>
          ))}
          {(drafts.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun email généré pour l'instant.</p>
          ) : null}
        </div>
      </section>
    </AppShell>
  );
}
