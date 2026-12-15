import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const importCsvContacts = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.array(z.object({ full_name: z.string().trim().min(1).max(500), email: z.string().max(320), title: z.string().max(500), phone: z.string().max(100), linkedin_url: z.string().max(2000) })).min(1).max(500))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("import_contacts", { rows: data });
    if (error) throw new Error("L’import a échoué. Aucun contact n’a été ajouté. Vérifiez le fichier puis réessayez.");
    const parsed = z.object({ added: z.number(), skipped: z.number() }).parse(result);
    return parsed;
  });