import { supabase } from "@/integrations/supabase/client";

export const PRIVATE_FILE_BUCKET = "crm-private";
export const SIGNED_FILE_SECONDS = 300;

export async function signPrivateFile(path: string) {
  const { data, error } = await supabase.storage.from(PRIVATE_FILE_BUCKET).createSignedUrl(path, SIGNED_FILE_SECONDS);
  if (error) throw new Error("Impossible d’ouvrir ce document privé.");
  return data.signedUrl;
}