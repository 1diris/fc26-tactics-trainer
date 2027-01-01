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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      careers: {
        Row: {
          badge: Json | null
          club: string
          created_at: string
          current_season_id: string | null
          deleted_at: string | null
          deleted_challenge_ids: string[]
          id: string
          league: string | null
          name: string
          starting_squad_at: string | null
          transfer_budget: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge?: Json | null
          club: string
          created_at?: string
          current_season_id?: string | null
          deleted_at?: string | null
          deleted_challenge_ids?: string[]
          id?: string
          league?: string | null
          name: string
          starting_squad_at?: string | null
          transfer_budget?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          badge?: Json | null
          club?: string
          created_at?: string
          current_season_id?: string | null
          deleted_at?: string | null
          deleted_challenge_ids?: string[]
          id?: string
          league?: string | null
          name?: string
          starting_squad_at?: string | null
          transfer_budget?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "careers_current_season_fk"
            columns: ["current_season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_progress: {
        Row: {
          career_id: string | null
          challenge_id: string
          completions: NonNullable<Json>
          extras: NonNullable<Json>
          penalty_count: number
          started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          career_id?: string | null
          challenge_id: string
          completions?: NonNullable<Json>
          extras?: NonNullable<Json>
          penalty_count?: number
          started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          career_id?: string | null
          challenge_id?: string
          completions?: NonNullable<Json>
          extras?: NonNullable<Json>
          penalty_count?: number
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_progress_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_verifications: {
        Row: {
          ai_response: Json | null
          challenge_id: string
          created_at: string
          details: string | null
          extracted_value: Json | null
          goal_id: string
          id: string
          photos_deleted_at: string | null
          status: string
          storage_paths: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_response?: Json | null
          challenge_id: string
          created_at?: string
          details?: string | null
          extracted_value?: Json | null
          goal_id: string
          id?: string
          photos_deleted_at?: string | null
          status?: string
          storage_paths?: string[]
          user_id: string
        }
        Update: {
          ai_response?: Json | null
          challenge_id?: string
          created_at?: string
          details?: string | null
          extracted_value?: Json | null
          goal_id?: string
          id?: string
          photos_deleted_at?: string | null
          status?: string
          storage_paths?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_verifications_user_id_challenge_id_fkey"
            columns: ["user_id", "challenge_id"]
            isOneToOne: false
            referencedRelation: "challenge_progress"
            referencedColumns: ["user_id", "challenge_id"]
          },
        ]
      }
      fc_club_name_backup: {
        Row: {
          backed_up_at: string
          fc_player_id: string
          new_club_name: string
          old_club_name: string
        }
        ComputedFields: never
        Insert: {
          backed_up_at?: string
          fc_player_id: string
          new_club_name: string
          old_club_name: string
        }
        Update: {
          backed_up_at?: string
          fc_player_id?: string
          new_club_name?: string
          old_club_name?: string
        }
        Relationships: []
      }
      fc_players: {
        Row: {
          age: number | null
          club_name: string | null
          contract_until: number | null
          created_at: string
          defending: number | null
          dribbling: number | null
          external_id: number
          face_url: string | null
          height_cm: number | null
          id: string
          league_country: string | null
          league_level: number | null
          league_name: string | null
          long_name: string | null
          nationality_name: string | null
          overall: number | null
          pace: number | null
          passing: number | null
          physic: number | null
          position_ratings: Json | null
          positions: string[]
          potential: number | null
          preferred_foot: string | null
          release_clause_eur: number | null
          search_text: string | null
          shooting: number | null
          short_name: string
          skill_moves: number | null
          value_eur: number | null
          wage_eur: number | null
          weak_foot: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          club_name?: string | null
          contract_until?: number | null
          created_at?: string
          defending?: number | null
          dribbling?: number | null
          external_id: number
          face_url?: string | null
          height_cm?: number | null
          id?: string
          league_country?: string | null
          league_level?: number | null
          league_name?: string | null
          long_name?: string | null
          nationality_name?: string | null
          overall?: number | null
          pace?: number | null
          passing?: number | null
          physic?: number | null
          position_ratings?: Json | null
          positions?: string[]
          potential?: number | null
          preferred_foot?: string | null
          release_clause_eur?: number | null
          search_text?: never
          shooting?: number | null
          short_name: string
          skill_moves?: number | null
          value_eur?: number | null
          wage_eur?: number | null
          weak_foot?: number | null
          weight_kg?: number | null
        }
        Update: {
          age?: number | null
          club_name?: string | null
          contract_until?: number | null
          created_at?: string
          defending?: number | null
          dribbling?: number | null
          external_id?: number
          face_url?: string | null
          height_cm?: number | null
          id?: string
          league_country?: string | null
          league_level?: number | null
          league_name?: string | null
          long_name?: string | null
          nationality_name?: string | null
          overall?: number | null
          pace?: number | null
          passing?: number | null
          physic?: number | null
          position_ratings?: Json | null
          positions?: string[]
          potential?: number | null
          preferred_foot?: string | null
          release_clause_eur?: number | null
          search_text?: never
          shooting?: number | null
          short_name?: string
          skill_moves?: number | null
          value_eur?: number | null
          wage_eur?: number | null
          weak_foot?: number | null
          weight_kg?: number | null
        }
        Relationships: []
      }
      fc_position_ratings_staging: {
        Row: {
          external_id: number
          ratings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          external_id: number
          ratings: NonNullable<Json>
        }
        Update: {
          external_id?: number
          ratings?: NonNullable<Json>
        }
        Relationships: []
      }
      photo_retention_settings: {
        Row: {
          auto_delete_from: string
          id: boolean
          old_photos_counted_from: string | null
        }
        ComputedFields: never
        Insert: {
          auto_delete_from: string
          id?: boolean
          old_photos_counted_from?: string | null
        }
        Update: {
          auto_delete_from?: string
          id?: boolean
          old_photos_counted_from?: string | null
        }
        Relationships: []
      }
      player_snapshots: {
        Row: {
          age: number | null
          career_id: string
          contract_until: string | null
          created_at: string
          form: number | null
          id: string
          market_value: number | null
          overall: number | null
          player_id: string
          position: string | null
          potential: number | null
          season_id: string
          stats: NonNullable<Json>
          updated_at: string
          user_id: string
          wage: number | null
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          career_id: string
          contract_until?: string | null
          created_at?: string
          form?: number | null
          id?: string
          market_value?: number | null
          overall?: number | null
          player_id: string
          position?: string | null
          potential?: number | null
          season_id: string
          stats?: NonNullable<Json>
          updated_at?: string
          user_id: string
          wage?: number | null
        }
        Update: {
          age?: number | null
          career_id?: string
          contract_until?: string | null
          created_at?: string
          form?: number | null
          id?: string
          market_value?: number | null
          overall?: number | null
          player_id?: string
          position?: string | null
          potential?: number | null
          season_id?: string
          stats?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          wage?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_snapshots_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_snapshots_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_snapshots_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          career_id: string
          created_at: string
          fc_match_source: string | null
          fc_player_id: string | null
          id: string
          name: string
          nationality: string | null
          preferred_foot: string | null
          primary_position: string | null
          shirt_number: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          career_id: string
          created_at?: string
          fc_match_source?: string | null
          fc_player_id?: string | null
          id?: string
          name: string
          nationality?: string | null
          preferred_foot?: string | null
          primary_position?: string | null
          shirt_number?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          career_id?: string
          created_at?: string
          fc_match_source?: string | null
          fc_player_id?: string | null
          id?: string
          name?: string
          nationality?: string | null
          preferred_foot?: string | null
          primary_position?: string | null
          shirt_number?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "players_fc_player_id_fkey"
            columns: ["fc_player_id"]
            isOneToOne: false
            referencedRelation: "fc_players"
            referencedColumns: ["id"]
          },
        ]
      }
      private_challenges: {
        Row: {
          created_at: string
          definition: NonNullable<Json>
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          definition: NonNullable<Json>
          id: string
          user_id: string
        }
        Update: {
          created_at?: string
          definition?: NonNullable<Json>
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "private_challenges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      screenshot_import_jobs: {
        Row: {
          dispatched_at: string | null
          import_id: string
          token: string
          worker_url: string | null
        }
        ComputedFields: never
        Insert: {
          dispatched_at?: string | null
          import_id: string
          token?: string
          worker_url?: string | null
        }
        Update: {
          dispatched_at?: string | null
          import_id?: string
          token?: string
          worker_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "screenshot_import_jobs_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: true
            referencedRelation: "screenshot_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      screenshot_imports: {
        Row: {
          attempts: number
          batch_id: string | null
          career_id: string
          created_at: string
          error_message: string | null
          file_name: string | null
          id: string
          mime_type: string | null
          photo_deleted_at: string | null
          player_count: number | null
          raw_result: Json | null
          reading_deleted_at: string | null
          season_id: string | null
          started_at: string | null
          status: string
          storage_path: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          batch_id?: string | null
          career_id: string
          created_at?: string
          error_message?: string | null
          file_name?: string | null
          id?: string
          mime_type?: string | null
          photo_deleted_at?: string | null
          player_count?: number | null
          raw_result?: Json | null
          reading_deleted_at?: string | null
          season_id?: string | null
          started_at?: string | null
          status?: string
          storage_path: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          batch_id?: string | null
          career_id?: string
          created_at?: string
          error_message?: string | null
          file_name?: string | null
          id?: string
          mime_type?: string | null
          photo_deleted_at?: string | null
          player_count?: number | null
          raw_result?: Json | null
          reading_deleted_at?: string | null
          season_id?: string | null
          started_at?: string | null
          status?: string
          storage_path?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "screenshot_imports_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "screenshot_imports_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          career_id: string
          created_at: string
          id: string
          label: string
          notes: string | null
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          career_id: string
          created_at?: string
          id?: string
          label: string
          notes?: string | null
          sort_order?: number
          user_id: string
        }
        Update: {
          career_id?: string
          created_at?: string
          id?: string
          label?: string
          notes?: string | null
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seasons_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
        ]
      }
      tactics: {
        Row: {
          career_id: string
          created_at: string
          formation: string
          id: string
          lineup: NonNullable<Json>
          name: string
          notes: string | null
          season_id: string | null
          settings: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          career_id: string
          created_at?: string
          formation?: string
          id?: string
          lineup?: NonNullable<Json>
          name?: string
          notes?: string | null
          season_id?: string | null
          settings?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          career_id?: string
          created_at?: string
          formation?: string
          id?: string
          lineup?: NonNullable<Json>
          name?: string
          notes?: string | null
          season_id?: string | null
          settings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tactics_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tactics_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      transfer_targets: {
        Row: {
          career_id: string
          created_at: string
          expected_price: number | null
          fc_player_id: string
          id: string
          note: string | null
          priority: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          career_id: string
          created_at?: string
          expected_price?: number | null
          fc_player_id: string
          id?: string
          note?: string | null
          priority?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          career_id?: string
          created_at?: string
          expected_price?: number | null
          fc_player_id?: string
          id?: string
          note?: string | null
          priority?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfer_targets_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_targets_fc_player_id_fkey"
            columns: ["fc_player_id"]
            isOneToOne: false
            referencedRelation: "fc_players"
            referencedColumns: ["id"]
          },
        ]
      }
      youth_players: {
        Row: {
          age: number | null
          career_id: string
          created_at: string
          id: string
          name: string
          overall: number | null
          photo_data_url: string | null
          plan: string
          position: string | null
          potential_max: number | null
          potential_min: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          career_id: string
          created_at?: string
          id?: string
          name: string
          overall?: number | null
          photo_data_url?: string | null
          plan?: string
          position?: string | null
          potential_max?: number | null
          potential_min?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          age?: number | null
          career_id?: string
          created_at?: string
          id?: string
          name?: string
          overall?: number | null
          photo_data_url?: string | null
          plan?: string
          position?: string | null
          potential_max?: number | null
          potential_min?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "youth_players_career_id_fkey"
            columns: ["career_id"]
            isOneToOne: false
            referencedRelation: "careers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_starting_squad: {
        Args: { p_career_id: string; p_players: Json; p_season_id: string }
        Returns: number
      }
      can_access_challenge: { Args: { p_id: string }; Returns: boolean }
      career_delete_summary: {
        Args: { p_career_id: string }
        Returns: {
          challenge_ids: string[]
          photos: number
          players: number
        }[]
      }
      change_challenge_extras: {
        Args: { p_action: string; p_challenge_id: string; p_payload?: Json }
        Returns: Json
      }
      change_challenge_progress: {
        Args: {
          p_action: string
          p_challenge_id: string
          p_completed?: boolean
          p_delta?: number
          p_goal_id?: string
          p_source?: string
        }
        Returns: undefined
      }
      claim_screenshot_import: {
        Args: { p_import_id: string; p_token?: string }
        Returns: {
          attempts: number
          batch_id: string | null
          career_id: string
          created_at: string
          error_message: string | null
          file_name: string | null
          id: string
          mime_type: string | null
          photo_deleted_at: string | null
          player_count: number | null
          raw_result: Json | null
          reading_deleted_at: string | null
          season_id: string | null
          started_at: string | null
          status: string
          storage_path: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "screenshot_imports"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      create_career_with_squad: {
        Args: {
          p_club: string
          p_league: string
          p_name: string
          p_players: Json
          p_season_label: string
        }
        Returns: {
          career_id: string
          season_id: string
        }[]
      }
      deleted_careers: {
        Args: Record<PropertyKey, never>
        Returns: {
          badge: Json
          club: string
          deleted_at: string
          id: string
          league: string
          name: string
          player_count: number
        }[]
      }
      dispatch_screenshot_imports: {
        Args: { p_career_id: string }
        Returns: undefined
      }
      enqueue_screenshot_imports: {
        Args: {
          p_batch_id: string
          p_career_id: string
          p_mimes: string[]
          p_names: string[]
          p_origin: string
          p_paths: string[]
          p_season_id: string
        }
        Returns: string[]
      }
      expire_import_readings: { Args: { p_days: number }; Returns: number }
      expired_career_photos: {
        Args: { p_days: number; p_limit?: number }
        Returns: {
          bucket: string
          path: string
        }[]
      }
      fc_club_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          club_name: string
          country: string
          goalkeepers: number
          league_name: string
          players: number
        }[]
      }
      fc_clubs: {
        Args: Record<PropertyKey, never>
        Returns: {
          club_name: string
          league_name: string
          players: number
        }[]
      }
      fc_league_names: {
        Args: Record<PropertyKey, never>
        Returns: {
          league_level: number
          league_name: string
        }[]
      }
      fc_leagues: {
        Args: Record<PropertyKey, never>
        Returns: {
          country: string
          league_level: number
          league_name: string
        }[]
      }
      fix_mojibake: { Args: { t: string }; Returns: string }
      fold_text: { Args: { p: string }; Returns: string }
      orphan_career_photos: {
        Args: { p_limit?: number }
        Returns: {
          bucket: string
          path: string
        }[]
      }
      own_photo_paths: {
        Args: { p_career_id?: string }
        Returns: {
          bucket: string
          path: string
        }[]
      }
      purge_career: { Args: { p_career_id: string }; Returns: undefined }
      reserve_challenge_verification: {
        Args: { p_challenge_id: string; p_goal_id: string; p_paths: string[] }
        Returns: string
      }
      restore_career: { Args: { p_career_id: string }; Returns: undefined }
      retry_screenshot_imports: {
        Args: { p_ids: string[]; p_origin: string }
        Returns: string
      }
      screenshot_import_worker_url: {
        Args: { p_origin: string }
        Returns: string
      }
      soft_delete_career: { Args: { p_career_id: string }; Returns: undefined }
      stale_career_photos: {
        Args: { p_days: number; p_limit?: number }
        Returns: {
          path: string
          saved: boolean
          uploaded_at: string
        }[]
      }
      stale_challenge_photos: {
        Args: { p_days: number; p_limit?: number }
        Returns: {
          path: string
          saved: boolean
          uploaded_at: string
        }[]
      }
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
