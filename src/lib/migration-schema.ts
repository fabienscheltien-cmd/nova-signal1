// Static contract for migrations 0006–0008, not evidence that they are applied.
// Preserve generated live types and the existing client's credentials/RLS.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";

type AppUser = { user_id: string; email: string; role: string; acces: string; actif: boolean; created_at: string; created_by: string | null };
type Milestone = { id: string; owner_id: string; identifiant: string; created_at: string };
type Table<Row, Insert> = { Row: Row; Insert: Insert; Update: Partial<Row>; Relationships: []; ComputedFields: never };
type ContractFields = {
  client_nom: string | null; site: string | null; activite: string | null; cle: string | null;
  montant_ht: number | null; periodicite: string | null; duree_mois: number | null;
  reconduction_tacite: boolean | null; duree_reconduction_mois: number | null;
  preavis_denonciation_jours: number | null; date_limite_denonciation: string | null;
  indice: string | null; formule: string | null; date_revision: string | null; indice_reference: string | null;
  preuves: Json; points_a_verifier: Json; pilotage: Json | null; type_document: string;
  numero_avenant: number | null; contrat_parent: string | null; parent_id: string | null;
  groupe_origine: string | null; fichier_origine: string | null; courant: boolean;
};
type Contracts = Database["public"]["Tables"]["contracts"];
type MigrationDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables" | "Functions"> & {
    Tables: Omit<Database["public"]["Tables"], "contracts"> & {
      contracts: Omit<Contracts, "Row" | "Insert" | "Update"> & {
        Row: Contracts["Row"] & ContractFields;
        Insert: Contracts["Insert"] & Partial<ContractFields>;
        Update: Contracts["Update"] & Partial<ContractFields>;
      };
      app_users: Table<AppUser, Pick<AppUser, "user_id" | "email"> & Partial<Omit<AppUser, "user_id" | "email">>>;
      contract_milestones_done: Table<Milestone, Pick<Milestone, "identifiant"> & Partial<Omit<Milestone, "identifiant">>>;
    };
    Functions: Database["public"]["Functions"] & {
      is_super_admin: { Args: never; Returns: boolean };
      has_contract_access: { Args: never; Returns: boolean };
    };
  };
};

export function withMigrationSchema(client: SupabaseClient<Database>): SupabaseClient<MigrationDatabase> {
  return client as unknown as SupabaseClient<MigrationDatabase>;
}