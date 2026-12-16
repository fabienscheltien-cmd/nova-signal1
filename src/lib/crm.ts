import { supabase } from "@/integrations/supabase/client";

export type Company = {
  id: string;
  name: string;
  domain: string | null;
  industry: string | null;
  linkedin_url: string | null;
  notes: string | null;
};

export type Contact = {
  id: string;
  full_name: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  linkedin_url: string | null;
  status: string;
  company_id: string | null;
};

export type Deal = {
  id: string;
  title: string;
  amount: number;
  currency: string;
  stage: string;
  loss_reason: string | null;
  close_date: string | null;
  company_id: string | null;
  contact_id: string | null;
};

export type NewsItem = {
  id: string;
  source: string;
  author: string | null;
  content: string;
  url: string | null;
  published_at: string;
  company_id: string | null;
  contact_id: string | null;
};

export type EmailDraft = {
  id: string;
  contact_id: string | null;
  news_item_id: string | null;
  to_email: string | null;
  subject: string;
  body: string;
  tone: string;
  status: string;
  sent_at: string | null;
  created_at: string;
};

export const STAGES = ["nouveau", "qualifié", "proposition", "négociation", "gagné", "perdu"] as const;

export const CONTACT_STATUSES: string[] = ["lead", "contacté", "en discussion", "client", "perdu"];


export const TONES = [
  { value: "commercial", label: "Commercial direct" },
  { value: "formel", label: "Formel" },
  { value: "chaleureux", label: "Chaleureux" },
  { value: "relance", label: "Relance courte" },
  { value: "expert", label: "Expert / valeur" },
] as const;

async function unwrap<T>(promise: PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  const { data, error } = await promise;
  if (error) throw new Error(error.message);
  return (data ?? []) as T;
}

export const fetchCompanies = () =>
  unwrap<Company[]>(supabase.from("companies").select("*").order("created_at", { ascending: false }));

export const fetchContacts = () =>
  unwrap<Contact[]>(supabase.from("contacts").select("*").order("created_at", { ascending: false }));

export const fetchDeals = () =>
  unwrap<Deal[]>(supabase.from("deals").select("*").order("created_at", { ascending: false }));

export const fetchNews = () =>
  unwrap<NewsItem[]>(supabase.from("news_items").select("*").order("published_at", { ascending: false }));

export const fetchDrafts = () =>
  unwrap<EmailDraft[]>(supabase.from("email_drafts").select("*").order("created_at", { ascending: false }));
