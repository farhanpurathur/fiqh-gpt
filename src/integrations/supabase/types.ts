export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      admin_emails: {
        Row: {
          created_at: string;
          email: string;
        };
        Insert: {
          created_at?: string;
          email: string;
        };
        Update: {
          created_at?: string;
          email?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: string | null;
        };
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: string | null;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: string | null;
        };
        Relationships: [];
      };
      book_passages: {
        Row: {
          book_id: string;
          chapter: string | null;
          content: string;
          content_norm: string | null;
          created_at: string;
          embedding: string | null;
          id: string;
          page_label: string | null;
          position: number;
          school: string;
          topic: string;
        };
        Insert: {
          book_id: string;
          chapter?: string | null;
          content: string;
          content_norm?: string | null;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          page_label?: string | null;
          position?: number;
          school?: string;
          topic?: string;
        };
        Update: {
          book_id?: string;
          chapter?: string | null;
          content?: string;
          content_norm?: string | null;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          page_label?: string | null;
          position?: number;
          school?: string;
          topic?: string;
        };
        Relationships: [
          {
            foreignKeyName: "book_passages_book_id_fkey";
            columns: ["book_id"];
            isOneToOne: false;
            referencedRelation: "books";
            referencedColumns: ["id"];
          },
        ];
      };
      books: {
        Row: {
          author: string | null;
          created_at: string;
          file_public_id: string | null;
          file_type: string | null;
          file_url: string | null;
          id: string;
          language: string;
          notes: string | null;
          passage_count: number;
          school: string;
          status: string;
          status_message: string | null;
          title: string;
          title_arabic: string | null;
          topic: string;
          updated_at: string;
          uploaded_by: string | null;
        };
        Insert: {
          author?: string | null;
          created_at?: string;
          file_public_id?: string | null;
          file_type?: string | null;
          file_url?: string | null;
          id?: string;
          language?: string;
          notes?: string | null;
          passage_count?: number;
          school?: string;
          status?: string;
          status_message?: string | null;
          title: string;
          title_arabic?: string | null;
          topic?: string;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          author?: string | null;
          created_at?: string;
          file_public_id?: string | null;
          file_type?: string | null;
          file_url?: string | null;
          id?: string;
          language?: string;
          notes?: string | null;
          passage_count?: number;
          school?: string;
          status?: string;
          status_message?: string | null;
          title?: string;
          title_arabic?: string | null;
          topic?: string;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          created_at: string;
          id: string;
          mode: string;
          school: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          mode?: string;
          school?: string;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          mode?: string;
          school?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      council_requests: {
        Row: {
          answered_at: string | null;
          content: string;
          council_id: string | null;
          council_name: string | null;
          council_scope: string | null;
          created_at: string;
          email: string;
          id: string;
          location: string | null;
          name: string;
          reply: string | null;
          school: string;
          status: string;
          title: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          answered_at?: string | null;
          content: string;
          council_id?: string | null;
          council_name?: string | null;
          council_scope?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          location?: string | null;
          name: string;
          reply?: string | null;
          school?: string;
          status?: string;
          title: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          answered_at?: string | null;
          content?: string;
          council_id?: string | null;
          council_name?: string | null;
          council_scope?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          location?: string | null;
          name?: string;
          reply?: string | null;
          school?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "council_requests_council_id_fkey";
            columns: ["council_id"];
            isOneToOne: false;
            referencedRelation: "councils";
            referencedColumns: ["id"];
          },
        ];
      };
      councils: {
        Row: {
          active: boolean;
          city: string | null;
          country: string | null;
          created_at: string;
          description: string | null;
          email: string | null;
          id: string;
          languages: string | null;
          madhab: string;
          manhaj: string;
          members: string | null;
          name: string;
          name_arabic: string | null;
          phone: string | null;
          region: string | null;
          scope: string;
          verified: boolean;
          website: string | null;
        };
        Insert: {
          active?: boolean;
          city?: string | null;
          country?: string | null;
          created_at?: string;
          description?: string | null;
          email?: string | null;
          id?: string;
          languages?: string | null;
          madhab?: string;
          manhaj?: string;
          members?: string | null;
          name: string;
          name_arabic?: string | null;
          phone?: string | null;
          region?: string | null;
          scope?: string;
          verified?: boolean;
          website?: string | null;
        };
        Update: {
          active?: boolean;
          city?: string | null;
          country?: string | null;
          created_at?: string;
          description?: string | null;
          email?: string | null;
          id?: string;
          languages?: string | null;
          madhab?: string;
          manhaj?: string;
          members?: string | null;
          name?: string;
          name_arabic?: string | null;
          phone?: string | null;
          region?: string | null;
          scope?: string;
          verified?: boolean;
          website?: string | null;
        };
        Relationships: [];
      };
      firm_members: {
        Row: {
          created_at: string;
          email: string;
          firm_id: string;
          id: string;
          role: string;
          status: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          email: string;
          firm_id: string;
          id?: string;
          role?: string;
          status?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          firm_id?: string;
          id?: string;
          role?: string;
          status?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "firm_members_firm_id_fkey";
            columns: ["firm_id"];
            isOneToOne: false;
            referencedRelation: "firms";
            referencedColumns: ["id"];
          },
        ];
      };
      firm_owners: {
        Row: {
          created_at: string;
          firm_id: string;
          id: string;
          name: string;
          notes: string | null;
          share_percent: number;
        };
        Insert: {
          created_at?: string;
          firm_id: string;
          id?: string;
          name: string;
          notes?: string | null;
          share_percent?: number;
        };
        Update: {
          created_at?: string;
          firm_id?: string;
          id?: string;
          name?: string;
          notes?: string | null;
          share_percent?: number;
        };
        Relationships: [
          {
            foreignKeyName: "firm_owners_firm_id_fkey";
            columns: ["firm_id"];
            isOneToOne: false;
            referencedRelation: "firms";
            referencedColumns: ["id"];
          },
        ];
      };
      firms: {
        Row: {
          business_type: string;
          calendar: string;
          created_at: string;
          currency: string;
          hawl_start: string;
          id: string;
          name: string;
          next_hawl_date: string | null;
          nisab_basis: string;
          owner_id: string;
          school: string;
          updated_at: string;
        };
        Insert: {
          business_type?: string;
          calendar?: string;
          created_at?: string;
          currency?: string;
          hawl_start?: string;
          id?: string;
          name: string;
          next_hawl_date?: string | null;
          nisab_basis?: string;
          owner_id: string;
          school?: string;
          updated_at?: string;
        };
        Update: {
          business_type?: string;
          calendar?: string;
          created_at?: string;
          currency?: string;
          hawl_start?: string;
          id?: string;
          name?: string;
          next_hawl_date?: string | null;
          nisab_basis?: string;
          owner_id?: string;
          school?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      mcp_connections: {
        Row: {
          app_id: string;
          created_at: string;
          id: string;
          name: string;
          state: string;
          token: string | null;
          tool_count: number;
          updated_at: string;
          url: string;
          user_id: string;
        };
        Insert: {
          app_id: string;
          created_at?: string;
          id?: string;
          name: string;
          state?: string;
          token?: string | null;
          tool_count?: number;
          updated_at?: string;
          url: string;
          user_id: string;
        };
        Update: {
          app_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          state?: string;
          token?: string | null;
          tool_count?: number;
          updated_at?: string;
          url?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          citations: Json;
          content: string;
          conversation_id: string;
          created_at: string;
          id: string;
          role: string;
          user_id: string;
        };
        Insert: {
          citations?: Json;
          content: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          role: string;
          user_id: string;
        };
        Update: {
          citations?: Json;
          content?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      personal_memory: {
        Row: {
          category: string | null;
          conversation_id: string | null;
          created_at: string;
          id: string;
          label: string;
          updated_at: string;
          user_id: string;
          value: string;
        };
        Insert: {
          category?: string | null;
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          label: string;
          updated_at?: string;
          user_id: string;
          value: string;
        };
        Update: {
          category?: string | null;
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          label?: string;
          updated_at?: string;
          user_id?: string;
          value?: string;
        };
        Relationships: [
          {
            foreignKeyName: "personal_memory_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          email: string | null;
          id: string;
          memory_enabled: boolean | null;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          email?: string | null;
          id: string;
          memory_enabled?: boolean | null;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          email?: string | null;
          id?: string;
          memory_enabled?: boolean | null;
        };
        Relationships: [];
      };
      usage_events: {
        Row: {
          created_at: string;
          id: string;
          mode: string;
          question: string | null;
          school: string | null;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          mode: string;
          question?: string | null;
          school?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          mode?: string;
          question?: string | null;
          school?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      zakat_runs: {
        Row: {
          calendar: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          firm_id: string;
          id: string;
          inputs: Json;
          label: string;
          nisab_basis: string;
          notes: string | null;
          period_end: string | null;
          period_start: string | null;
          result: Json;
          splits: Json;
          status: string;
        };
        Insert: {
          calendar?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          firm_id: string;
          id?: string;
          inputs?: Json;
          label?: string;
          nisab_basis?: string;
          notes?: string | null;
          period_end?: string | null;
          period_start?: string | null;
          result?: Json;
          splits?: Json;
          status?: string;
        };
        Update: {
          calendar?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          firm_id?: string;
          id?: string;
          inputs?: Json;
          label?: string;
          nisab_basis?: string;
          notes?: string | null;
          period_end?: string | null;
          period_start?: string | null;
          result?: Json;
          splits?: Json;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "zakat_runs_firm_id_fkey";
            columns: ["firm_id"];
            isOneToOne: false;
            referencedRelation: "firms";
            referencedColumns: ["id"];
          },
        ];
      };
      zakat_settings: {
        Row: {
          key: string;
          label: string | null;
          unit: string | null;
          updated_at: string;
          value: number;
        };
        Insert: {
          key: string;
          label?: string | null;
          unit?: string | null;
          updated_at?: string;
          value: number;
        };
        Update: {
          key?: string;
          label?: string | null;
          unit?: string | null;
          updated_at?: string;
          value?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      batch_update_passage_embeddings: {
        Args: { p_embeddings: string[]; p_ids: string[] };
        Returns: number;
      };
      firm_member_of: {
        Args: { _firm_id: string; _user_id: string };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      match_book_passages: {
        Args: {
          match_count?: number;
          p_book_ids?: string[] | null;
          p_schools: string[];
          p_topics: string[];
          query_embedding: string;
          query_text: string;
        };
        Returns: {
          book_author: string;
          book_id: string;
          book_title: string;
          chapter: string;
          content: string;
          id: string;
          page_label: string;
          school: string;
          score: number;
          topic: string;
        }[];
      };
      normalize_arabic: { Args: { input: string }; Returns: string };
    };
    Enums: {
      app_role: "admin" | "user";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const;
