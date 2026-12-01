// Generated from supabase/migrations. Regenerate with:
//   npx supabase gen types typescript --project-id <ref> > src/lib/supabase/database.types.ts
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      activities: {
        Row: {
          id: string;
          company_id: string;
          author_id: string;
          type: Database["public"]["Enums"]["activity_type"];
          summary: string;
          occurred_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          author_id?: string;
          type: Database["public"]["Enums"]["activity_type"];
          summary: string;
          occurred_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          author_id?: string;
          type?: Database["public"]["Enums"]["activity_type"];
          summary?: string;
          occurred_at?: string;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "activities_author_id_fkey"; columns: ["author_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "activities_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
        ];
      };
      app_settings: {
        Row: {
          id: number;
          scoring_weights: Json;
          sources: Json;
          ai: Json;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          id?: number;
          scoring_weights?: Json;
          sources?: Json;
          ai?: Json;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          id?: number;
          scoring_weights?: Json;
          sources?: Json;
          ai?: Json;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          { foreignKeyName: "app_settings_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      companies: {
        Row: {
          ai_analysis: Json | null
          ai_analyzed_at: string | null
          brand: Json | null
          mockup: Json | null
          mockup_at: string | null
          id: string;
          owner_id: string;
          name: string;
          sector: string | null;
          sector_id: string | null;
          address: string | null;
          city: string | null;
          province: string | null;
          postal_code: string | null;
          lat: number | null;
          lng: number | null;
          website: string | null;
          socials: string[];
          phone: string | null;
          email: string | null;
          opened_at: string | null;
          rating: number | null;
          review_count: number | null;
          score: number;
          score_factors: Json;
          confidence: Database["public"]["Enums"]["confidence_level"];
          signals: Json;
          recommended_services: string[];
          recommendation_reason: string | null;
          proposal: string | null;
          primary_source: string;
          sources: Json;
          source_ref: string | null;
          checked_at: string;
          verified: boolean;
          unverified_fields: string[];
          stage: Database["public"]["Enums"]["prospect_stage"];
          is_saved: boolean;
          possibly_inactive: boolean;
          merged_into: string | null;
          name_key: string | null;
          phone_key: string | null;
          domain_key: string | null;
          is_complete: boolean | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          ai_analysis?: Json | null
          ai_analyzed_at?: string | null
          brand?: Json | null
          mockup?: Json | null
          mockup_at?: string | null
          id?: string;
          owner_id: string;
          name: string;
          sector?: string | null;
          sector_id?: string | null;
          address?: string | null;
          city?: string | null;
          province?: string | null;
          postal_code?: string | null;
          lat?: number | null;
          lng?: number | null;
          website?: string | null;
          socials?: string[];
          phone?: string | null;
          email?: string | null;
          opened_at?: string | null;
          rating?: number | null;
          review_count?: number | null;
          score?: number;
          score_factors?: Json;
          confidence?: Database["public"]["Enums"]["confidence_level"];
          signals?: Json;
          recommended_services?: string[];
          recommendation_reason?: string | null;
          proposal?: string | null;
          primary_source: string;
          sources?: Json;
          source_ref?: string | null;
          checked_at?: string;
          verified?: boolean;
          unverified_fields?: string[];
          stage?: Database["public"]["Enums"]["prospect_stage"];
          is_saved?: boolean;
          possibly_inactive?: boolean;
          merged_into?: string | null;
          name_key?: string | null;
          phone_key?: string | null;
          domain_key?: string | null;
          is_complete?: never;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          ai_analysis?: Json | null
          ai_analyzed_at?: string | null
          brand?: Json | null
          mockup?: Json | null
          mockup_at?: string | null
          id?: string;
          owner_id?: string;
          name?: string;
          sector?: string | null;
          sector_id?: string | null;
          address?: string | null;
          city?: string | null;
          province?: string | null;
          postal_code?: string | null;
          lat?: number | null;
          lng?: number | null;
          website?: string | null;
          socials?: string[];
          phone?: string | null;
          email?: string | null;
          opened_at?: string | null;
          rating?: number | null;
          review_count?: number | null;
          score?: number;
          score_factors?: Json;
          confidence?: Database["public"]["Enums"]["confidence_level"];
          signals?: Json;
          recommended_services?: string[];
          recommendation_reason?: string | null;
          proposal?: string | null;
          primary_source?: string;
          sources?: Json;
          source_ref?: string | null;
          checked_at?: string;
          verified?: boolean;
          unverified_fields?: string[];
          stage?: Database["public"]["Enums"]["prospect_stage"];
          is_saved?: boolean;
          possibly_inactive?: boolean;
          merged_into?: string | null;
          name_key?: string | null;
          phone_key?: string | null;
          domain_key?: string | null;
          is_complete?: never;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "companies_merged_into_fkey"; columns: ["merged_into"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "companies_owner_id_fkey"; columns: ["owner_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      duplicate_candidates: {
        Row: {
          id: string;
          company_a: string;
          company_b: string;
          reason: string;
          similarity: number | null;
          status: Database["public"]["Enums"]["duplicate_status"];
          created_at: string;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        Insert: {
          id?: string;
          company_a: string;
          company_b: string;
          reason: string;
          similarity?: number | null;
          status?: Database["public"]["Enums"]["duplicate_status"];
          created_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Update: {
          id?: string;
          company_a?: string;
          company_b?: string;
          reason?: string;
          similarity?: number | null;
          status?: Database["public"]["Enums"]["duplicate_status"];
          created_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Relationships: [
          { foreignKeyName: "duplicate_candidates_company_a_fkey"; columns: ["company_a"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "duplicate_candidates_company_b_fkey"; columns: ["company_b"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "duplicate_candidates_resolved_by_fkey"; columns: ["resolved_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      favorites: {
        Row: {
          user_id: string;
          company_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          company_id: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          company_id?: string;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "favorites_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "favorites_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      list_items: {
        Row: {
          list_id: string;
          company_id: string;
          added_by: string | null;
          added_at: string;
        };
        Insert: {
          list_id: string;
          company_id: string;
          added_by?: string | null;
          added_at?: string;
        };
        Update: {
          list_id?: string;
          company_id?: string;
          added_by?: string | null;
          added_at?: string;
        };
        Relationships: [
          { foreignKeyName: "list_items_added_by_fkey"; columns: ["added_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "list_items_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "list_items_list_id_fkey"; columns: ["list_id"]; isOneToOne: false; referencedRelation: "lists"; referencedColumns: ["id"] },
        ];
      };
      list_members: {
        Row: {
          list_id: string;
          user_id: string;
          permission: Database["public"]["Enums"]["list_permission"];
          created_at: string;
        };
        Insert: {
          list_id: string;
          user_id: string;
          permission?: Database["public"]["Enums"]["list_permission"];
          created_at?: string;
        };
        Update: {
          list_id?: string;
          user_id?: string;
          permission?: Database["public"]["Enums"]["list_permission"];
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "list_members_list_id_fkey"; columns: ["list_id"]; isOneToOne: false; referencedRelation: "lists"; referencedColumns: ["id"] },
          { foreignKeyName: "list_members_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      lists: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          description: string | null;
          kind: string;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          description?: string | null;
          kind?: string;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          description?: string | null;
          kind?: string;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "lists_owner_id_fkey"; columns: ["owner_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      notes: {
        Row: {
          id: string;
          company_id: string;
          author_id: string;
          body: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          author_id?: string;
          body: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          author_id?: string;
          body?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "notes_author_id_fkey"; columns: ["author_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "notes_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
        ];
      };
      osm_import_runs: {
        Row: {
          finished_at: string | null
          id: string
          message: string | null
          region: string
          rows_deleted: number
          rows_imported: number
          started_at: string
          status: string
        }
        Insert: {
          finished_at?: string | null
          id: string
          message?: string | null
          region: string
          rows_deleted?: number
          rows_imported?: number
          started_at?: string
          status: string
        }
        Update: {
          finished_at?: string | null
          id?: string
          message?: string | null
          region?: string
          rows_deleted?: number
          rows_imported?: number
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      osm_pois: {
        Row: {
          amenity: string | null
          craft: string | null
          healthcare: string | null
          import_run: string
          lat: number
          leisure: string | null
          lng: number
          name: string
          office: string | null
          osm_id: number
          osm_type: string
          shop: string | null
          tags: Json
          tourism: string | null
          updated_at: string
        }
        Insert: {
          amenity?: string | null
          craft?: string | null
          healthcare?: string | null
          import_run: string
          lat: number
          leisure?: string | null
          lng: number
          name: string
          office?: string | null
          osm_id: number
          osm_type: string
          shop?: string | null
          tags?: Json
          tourism?: string | null
          updated_at?: string
        }
        Update: {
          amenity?: string | null
          craft?: string | null
          healthcare?: string | null
          import_run?: string
          lat?: number
          leisure?: string | null
          lng?: number
          name?: string
          office?: string | null
          osm_id?: number
          osm_type?: string
          shop?: string | null
          tags?: Json
          tourism?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          role: Database["public"]["Enums"]["user_role"];
          activated_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          activated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          activated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      search_results: {
        Row: {
          search_id: string;
          company_id: string;
          was_saved: boolean;
          was_contacted: boolean;
        };
        Insert: {
          search_id: string;
          company_id: string;
          was_saved?: boolean;
          was_contacted?: boolean;
        };
        Update: {
          search_id?: string;
          company_id?: string;
          was_saved?: boolean;
          was_contacted?: boolean;
        };
        Relationships: [
          { foreignKeyName: "search_results_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "search_results_search_id_fkey"; columns: ["search_id"]; isOneToOne: false; referencedRelation: "searches"; referencedColumns: ["id"] },
        ];
      };
      searches: {
        Row: {
          id: string;
          owner_id: string;
          mode: Database["public"]["Enums"]["search_mode"];
          params: Json;
          sources: string[];
          target_count: number;
          found_count: number;
          incomplete_count: number;
          status: Database["public"]["Enums"]["search_status"];
          stop_reason: string | null;
          usage: Json;
          created_at: string;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          mode: Database["public"]["Enums"]["search_mode"];
          params: Json;
          sources: string[];
          target_count: number;
          found_count?: number;
          incomplete_count?: number;
          status?: Database["public"]["Enums"]["search_status"];
          stop_reason?: string | null;
          usage?: Json;
          created_at?: string;
          finished_at?: string | null;
        };
        Update: {
          id?: string;
          owner_id?: string;
          mode?: Database["public"]["Enums"]["search_mode"];
          params?: Json;
          sources?: string[];
          target_count?: number;
          found_count?: number;
          incomplete_count?: number;
          status?: Database["public"]["Enums"]["search_status"];
          stop_reason?: string | null;
          usage?: Json;
          created_at?: string;
          finished_at?: string | null;
        };
        Relationships: [
          { foreignKeyName: "searches_owner_id_fkey"; columns: ["owner_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      source_usage: {
        Row: {
          source: string;
          day: string;
          requests: number;
        };
        Insert: {
          source: string;
          day?: string;
          requests?: number;
        };
        Update: {
          source?: string;
          day?: string;
          requests?: number;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          owner_id: string;
          company_id: string | null;
          title: string;
          details: string | null;
          due_at: string | null;
          remind_at: string | null;
          done: boolean;
          done_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          company_id?: string | null;
          title: string;
          details?: string | null;
          due_at?: string | null;
          remind_at?: string | null;
          done?: boolean;
          done_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          company_id?: string | null;
          title?: string;
          details?: string | null;
          due_at?: string | null;
          remind_at?: string | null;
          done?: boolean;
          done_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "tasks_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "tasks_owner_id_fkey"; columns: ["owner_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      can_edit_company: { Args: { target_company: string; }; Returns: boolean };
      can_view_company: { Args: { target_company: string; }; Returns: boolean };
      is_admin: { Args: never; Returns: boolean };
      list_access: { Args: { target_list: string; }; Returns: Database["public"]["Enums"]["list_permission"] };
    };
    Enums: {
      activity_type: "call" | "email" | "meeting";
      confidence_level: "high" | "medium" | "low";
      duplicate_status: "pending" | "merged" | "dismissed";
      list_permission: "view" | "edit";
      prospect_stage: "pending" | "contacted" | "interested" | "client" | "discarded";
      search_mode: "quick" | "advanced";
      search_status: "running" | "completed" | "partial" | "stopped" | "failed";
      user_role: "admin" | "collaborator";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
