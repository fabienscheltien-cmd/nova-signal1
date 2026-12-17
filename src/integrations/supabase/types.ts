export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      app_users: {
        Row: {
          acces: string
          actif: boolean
          created_at: string
          created_by: string | null
          email: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acces?: string
          actif?: boolean
          created_at?: string
          created_by?: string | null
          email: string
          role?: string
          user_id: string
        }
        Update: {
          acces?: string
          actif?: boolean
          created_at?: string
          created_by?: string | null
          email?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          created_at: string
          domain: string | null
          id: string
          industry: string | null
          linkedin_url: string | null
          name: string
          notes: string | null
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain?: string | null
          id?: string
          industry?: string | null
          linkedin_url?: string | null
          name: string
          notes?: string | null
          owner_id?: string
        }
        Update: {
          created_at?: string
          domain?: string | null
          id?: string
          industry?: string | null
          linkedin_url?: string | null
          name?: string
          notes?: string | null
          owner_id?: string
        }
        Relationships: []
      }
      contact_interactions: {
        Row: {
          audio_path: string | null
          contact_id: string
          created_at: string
          id: string
          insights: NonNullable<Json>
          kind: string
          occurred_at: string
          owner_id: string
          raw_transcript: string | null
          summary: string
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          contact_id: string
          created_at?: string
          id?: string
          insights?: NonNullable<Json>
          kind?: string
          occurred_at?: string
          owner_id?: string
          raw_transcript?: string | null
          summary?: string
        }
        Update: {
          audio_path?: string | null
          contact_id?: string
          created_at?: string
          id?: string
          insights?: NonNullable<Json>
          kind?: string
          occurred_at?: string
          owner_id?: string
          raw_transcript?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_interactions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          company_id: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          last_contacted_at: string | null
          linkedin_url: string | null
          memory: NonNullable<Json>
          notes: string | null
          owner_id: string
          phone: string | null
          status: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          last_contacted_at?: string | null
          linkedin_url?: string | null
          memory?: NonNullable<Json>
          notes?: string | null
          owner_id?: string
          phone?: string | null
          status?: string
          title?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          last_contacted_at?: string | null
          linkedin_url?: string | null
          memory?: NonNullable<Json>
          notes?: string | null
          owner_id?: string
          phone?: string | null
          status?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_events: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          owner_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          id?: string
          owner_id?: string
          status: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          owner_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_events_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_milestones_done: {
        Row: {
          created_at: string
          id: string
          identifiant: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          identifiant: string
          owner_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          identifiant?: string
          owner_id?: string
        }
        Relationships: []
      }
      contracts: {
        Row: {
          activite: string | null
          amount: number
          cle: string | null
          client_nom: string | null
          company_id: string | null
          contact_id: string | null
          contrat_parent: string | null
          courant: boolean
          created_at: string
          currency: string
          date_limite_denonciation: string | null
          date_revision: string | null
          duree_mois: number | null
          duree_reconduction_mois: number | null
          end_date: string | null
          fichier_origine: string | null
          file_url: string | null
          formule: string | null
          groupe_origine: string | null
          id: string
          indice: string | null
          indice_reference: string | null
          montant_ht: number | null
          notes: string | null
          notice_period_days: number
          numero_avenant: number | null
          opportunity_id: string | null
          owner_id: string
          parent_id: string | null
          periodicite: string | null
          pilotage: Json | null
          points_a_verifier: NonNullable<Json>
          preavis_denonciation_jours: number | null
          preuves: NonNullable<Json>
          reconduction_tacite: boolean | null
          reference: string
          renewal: string
          signed_at: string | null
          site: string | null
          start_date: string | null
          status: string
          title: string
          type_document: string
        }
        ComputedFields: never
        Insert: {
          activite?: string | null
          amount?: number
          cle?: string | null
          client_nom?: string | null
          company_id?: string | null
          contact_id?: string | null
          contrat_parent?: string | null
          courant?: boolean
          created_at?: string
          currency?: string
          date_limite_denonciation?: string | null
          date_revision?: string | null
          duree_mois?: number | null
          duree_reconduction_mois?: number | null
          end_date?: string | null
          fichier_origine?: string | null
          file_url?: string | null
          formule?: string | null
          groupe_origine?: string | null
          id?: string
          indice?: string | null
          indice_reference?: string | null
          montant_ht?: number | null
          notes?: string | null
          notice_period_days?: number
          numero_avenant?: number | null
          opportunity_id?: string | null
          owner_id?: string
          parent_id?: string | null
          periodicite?: string | null
          pilotage?: Json | null
          points_a_verifier?: NonNullable<Json>
          preavis_denonciation_jours?: number | null
          preuves?: NonNullable<Json>
          reconduction_tacite?: boolean | null
          reference?: string
          renewal?: string
          signed_at?: string | null
          site?: string | null
          start_date?: string | null
          status?: string
          title: string
          type_document?: string
        }
        Update: {
          activite?: string | null
          amount?: number
          cle?: string | null
          client_nom?: string | null
          company_id?: string | null
          contact_id?: string | null
          contrat_parent?: string | null
          courant?: boolean
          created_at?: string
          currency?: string
          date_limite_denonciation?: string | null
          date_revision?: string | null
          duree_mois?: number | null
          duree_reconduction_mois?: number | null
          end_date?: string | null
          fichier_origine?: string | null
          file_url?: string | null
          formule?: string | null
          groupe_origine?: string | null
          id?: string
          indice?: string | null
          indice_reference?: string | null
          montant_ht?: number | null
          notes?: string | null
          notice_period_days?: number
          numero_avenant?: number | null
          opportunity_id?: string | null
          owner_id?: string
          parent_id?: string | null
          periodicite?: string | null
          pilotage?: Json | null
          points_a_verifier?: NonNullable<Json>
          preavis_denonciation_jours?: number | null
          preuves?: NonNullable<Json>
          reconduction_tacite?: boolean | null
          reference?: string
          renewal?: string
          signed_at?: string | null
          site?: string | null
          start_date?: string | null
          status?: string
          title?: string
          type_document?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          amount: number
          close_date: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          currency: string
          id: string
          loss_reason: string | null
          owner_id: string
          stage: string
          title: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          close_date?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          loss_reason?: string | null
          owner_id?: string
          stage?: string
          title: string
        }
        Update: {
          amount?: number
          close_date?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          loss_reason?: string | null
          owner_id?: string
          stage?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      email_drafts: {
        Row: {
          body: string
          contact_id: string | null
          created_at: string
          id: string
          news_item_id: string | null
          owner_id: string
          sent_at: string | null
          status: string
          subject: string
          to_email: string | null
          tone: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          contact_id?: string | null
          created_at?: string
          id?: string
          news_item_id?: string | null
          owner_id?: string
          sent_at?: string | null
          status?: string
          subject?: string
          to_email?: string | null
          tone?: string
        }
        Update: {
          body?: string
          contact_id?: string | null
          created_at?: string
          id?: string
          news_item_id?: string | null
          owner_id?: string
          sent_at?: string | null
          status?: string
          subject?: string
          to_email?: string | null
          tone?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_drafts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_drafts_news_item_id_fkey"
            columns: ["news_item_id"]
            isOneToOne: false
            referencedRelation: "news_items"
            referencedColumns: ["id"]
          },
        ]
      }
      news_items: {
        Row: {
          author: string | null
          company_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          id: string
          owner_id: string
          published_at: string
          source: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          company_id?: string | null
          contact_id?: string | null
          content: string
          created_at?: string
          id?: string
          owner_id?: string
          published_at?: string
          source?: string
          url?: string | null
        }
        Update: {
          author?: string | null
          company_id?: string | null
          contact_id?: string | null
          content?: string
          created_at?: string
          id?: string
          owner_id?: string
          published_at?: string
          source?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "news_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "news_items_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          contact_id: string | null
          created_at: string
          done: boolean
          due_date: string
          id: string
          opportunity_id: string | null
          owner_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          done?: boolean
          due_date?: string
          id?: string
          opportunity_id?: string | null
          owner_id?: string
          title: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          done?: boolean
          due_date?: string
          id?: string
          opportunity_id?: string | null
          owner_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_contract_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      import_contacts: { Args: { rows: Json }; Returns: Json }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
