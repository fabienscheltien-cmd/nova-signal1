import { supabase } from "@/integrations/supabase/client";

export const CONTRACT_STATUSES = ["brouillon", "envoye", "en_attente_signature", "signe", "expire", "resilie"] as const;
export const CONTRACT_TABS = ["tous", "signe", "en_attente", "brouillon", "expire_bientot"] as const;
export type ContractTab = typeof CONTRACT_TABS[number];

export type Contract = {
  id: string;
  reference: string;
  title: string;
  company_id: string | null;
  contact_id: string | null;
  opportunity_id: string | null;
  amount: number;
  currency: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  notice_period_days: number;
  renewal: string;
  signed_at: string | null;
  file_url: string | null;
  notes: string | null;
  created_at: string;
};

export async function fetchContracts() {
  const { data, error } = await supabase.from("contracts").select("id,reference,title,company_id,contact_id,opportunity_id,amount,currency,status,start_date,end_date,notice_period_days,renewal,signed_at,file_url,notes,created_at").order("created_at", { ascending: false });
  if (error) throw new Error("Impossible de charger les contrats.");
  return data ?? [];
}

export function expiresWithin60(endDate: string | null, today: string) {
  if (!endDate) return false;
  const end = Date.parse(`${endDate}T00:00:00Z`);
  const start = Date.parse(`${today}T00:00:00Z`);
  const days = Math.floor((end - start) / 86_400_000);
  return days >= 0 && days <= 60;
}

export function contractMatchesTab(contract: Pick<Contract, "status" | "end_date">, tab: ContractTab, today: string) {
  if (tab === "tous") return true;
  if (tab === "signe") return contract.status === "signe";
  if (tab === "en_attente") return contract.status === "en_attente_signature";
  if (tab === "brouillon") return contract.status === "brouillon";
  return expiresWithin60(contract.end_date, today) && !["resilie", "expire"].includes(contract.status);
}

export function renewalTaskDate(endDate: string, noticePeriodDays: number) {
  const date = new Date(`${endDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - noticePeriodDays - 30);
  return date.toISOString().slice(0, 10);
}
