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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_requests: {
        Row: {
          account_balance: number
          broker_name: string
          created_at: string
          full_name: string
          id: string
          mt5_investor_password: string
          mt5_login_id: string
          status: string
          trading_server: string
          user_id: string
          whatsapp_number: string
        }
        ComputedFields: never
        Insert: {
          account_balance?: number
          broker_name: string
          created_at?: string
          full_name: string
          id?: string
          mt5_investor_password: string
          mt5_login_id: string
          status?: string
          trading_server: string
          user_id?: string
          whatsapp_number: string
        }
        Update: {
          account_balance?: number
          broker_name?: string
          created_at?: string
          full_name?: string
          id?: string
          mt5_investor_password?: string
          mt5_login_id?: string
          status?: string
          trading_server?: string
          user_id?: string
          whatsapp_number?: string
        }
        Relationships: []
      }
      bot_logs: {
        Row: {
          bot_id: string
          created_at: string
          id: string
          level: string
          message: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_id: string
          created_at?: string
          id?: string
          level?: string
          message: string
          user_id: string
        }
        Update: {
          bot_id?: string
          created_at?: string
          id?: string
          level?: string
          message?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_logs_bot_id_fkey"
            columns: ["bot_id"]
            isOneToOne: false
            referencedRelation: "bots"
            referencedColumns: ["id"]
          },
        ]
      }
      bots: {
        Row: {
          created_at: string
          id: string
          last_error: string | null
          last_tick_at: string | null
          lot_size: number
          max_daily_loss: number
          max_open_trades: number
          mode: string
          name: string
          paper_balance: number
          plan_id: string
          status: string
          stop_loss_pips: number
          strategy: string
          symbol: string
          take_profit_pips: number
          timeframe: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_error?: string | null
          last_tick_at?: string | null
          lot_size?: number
          max_daily_loss?: number
          max_open_trades?: number
          mode?: string
          name: string
          paper_balance?: number
          plan_id: string
          status?: string
          stop_loss_pips?: number
          strategy: string
          symbol: string
          take_profit_pips?: number
          timeframe?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_error?: string | null
          last_tick_at?: string | null
          lot_size?: number
          max_daily_loss?: number
          max_open_trades?: number
          mode?: string
          name?: string
          paper_balance?: number
          plan_id?: string
          status?: string
          stop_loss_pips?: number
          strategy?: string
          symbol?: string
          take_profit_pips?: number
          timeframe?: string
          user_id?: string
        }
        Relationships: []
      }
      news_events: {
        Row: {
          actual: string
          created_at: string
          currency: string
          event_time: string
          external_key: string | null
          forecast: string
          id: string
          impact: string
          previous: string
          title: string
        }
        ComputedFields: never
        Insert: {
          actual?: string
          created_at?: string
          currency?: string
          event_time: string
          external_key?: string | null
          forecast?: string
          id?: string
          impact?: string
          previous?: string
          title: string
        }
        Update: {
          actual?: string
          created_at?: string
          currency?: string
          event_time?: string
          external_key?: string | null
          forecast?: string
          id?: string
          impact?: string
          previous?: string
          title?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string
          read: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          link?: string
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          amount: number
          activated_at: string | null
          expires_at: string | null
          created_at: string
          id: string
          note: string
          payment_method: string
          product_id: string
          product_name: string
          product_type: string
          status: string
          user_email: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          activated_at?: string | null
          expires_at?: string | null
          created_at?: string
          id?: string
          note?: string
          payment_method: string
          product_id: string
          product_name?: string
          product_type?: string
          status?: string
          user_email?: string
          user_id?: string
          user_name?: string
        }
        Update: {
          activated_at?: string | null
          expires_at?: string | null
          amount?: number
          created_at?: string
          id?: string
          note?: string
          payment_method?: string
          product_id?: string
          product_name?: string
          product_type?: string
          status?: string
          user_email?: string
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["product_id"]
          },
        ]
      }
      predictions: {
        Row: {
          bias: string
          confidence: number
          created_at: string
          created_by: string | null
          current_price: number | null
          entry_zone: string
          id: string
          macro_analysis: string
          market_sentiment: string
          news_event_id: string
          pair: string
          risk_analysis: string
          source: string
          stop_loss: string
          technical_analysis: string
          tp1: string
          tp2: string
          tp3: string
        }
        ComputedFields: never
        Insert: {
          bias: string
          confidence?: number
          created_at?: string
          created_by?: string | null
          current_price?: number | null
          entry_zone?: string
          id?: string
          macro_analysis?: string
          market_sentiment?: string
          news_event_id: string
          pair: string
          risk_analysis?: string
          source?: string
          stop_loss?: string
          technical_analysis?: string
          tp1?: string
          tp2?: string
          tp3?: string
        }
        Update: {
          bias?: string
          confidence?: number
          created_at?: string
          created_by?: string | null
          current_price?: number | null
          entry_zone?: string
          id?: string
          macro_analysis?: string
          market_sentiment?: string
          news_event_id?: string
          pair?: string
          risk_analysis?: string
          source?: string
          stop_loss?: string
          technical_analysis?: string
          tp1?: string
          tp2?: string
          tp3?: string
        }
        Relationships: [
          {
            foreignKeyName: "predictions_news_event_id_fkey"
            columns: ["news_event_id"]
            isOneToOne: false
            referencedRelation: "news_events"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          name: string
          price: number
          product_id: string
          product_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          name: string
          price: number
          product_id: string
          product_type: string
          updated_at?: string
        }
        Update: {
          name?: string
          price?: number
          product_id?: string
          product_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          country: string
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          created_at?: string
          email?: string
          full_name?: string
          id: string
          phone?: string
        }
        Update: {
          country?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          phone?: string
        }
        Relationships: []
      }
      smart_signals: {
        Row: {
          confidence: number
          created_at: string
          created_by: string
          direction: string
          entry: string
          id: string
          pair: string
          reason: string
          recipients: number
          status: string
          stop_loss: string
          tp1: string
          tp2: string
        }
        ComputedFields: never
        Insert: {
          confidence: number
          created_at?: string
          created_by?: string
          direction: string
          entry: string
          id?: string
          pair: string
          reason: string
          recipients?: number
          status?: string
          stop_loss: string
          tp1: string
          tp2: string
        }
        Update: {
          confidence?: number
          created_at?: string
          created_by?: string
          direction?: string
          entry?: string
          id?: string
          pair?: string
          reason?: string
          recipients?: number
          status?: string
          stop_loss?: string
          tp1?: string
          tp2?: string
        }
        Relationships: []
      }
      sync_state: {
        Row: {
          key: string
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          key: string
          synced_at?: string
        }
        Update: {
          key?: string
          synced_at?: string
        }
        Relationships: []
      }
      trades: {
        Row: {
          bot_id: string
          close_reason: string | null
          closed_at: string | null
          entry_price: number
          exit_price: number | null
          id: string
          lot_size: number
          mode: string
          opened_at: string
          pnl: number | null
          side: string
          status: string
          stop_loss: number
          symbol: string
          take_profit: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_id: string
          close_reason?: string | null
          closed_at?: string | null
          entry_price: number
          exit_price?: number | null
          id?: string
          lot_size: number
          mode?: string
          opened_at?: string
          pnl?: number | null
          side: string
          status?: string
          stop_loss: number
          symbol: string
          take_profit: number
          user_id: string
        }
        Update: {
          bot_id?: string
          close_reason?: string | null
          closed_at?: string | null
          entry_price?: number
          exit_price?: number | null
          id?: string
          lot_size?: number
          mode?: string
          opened_at?: string
          pnl?: number | null
          side?: string
          status?: string
          stop_loss?: number
          symbol?: string
          take_profit?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trades_bot_id_fkey"
            columns: ["bot_id"]
            isOneToOne: false
            referencedRelation: "bots"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_product_type: {
        Args: { _type: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
