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
      addresses: {
        Row: {
          cep: string
          city: string
          complement: string | null
          created_at: string
          id: string
          is_default: boolean
          label: string
          neighborhood: string
          number: string
          phone: string | null
          recipient_name: string | null
          state: string
          street: string
          updated_at: string
          user_id: string
        }
        Insert: {
          cep: string
          city: string
          complement?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          neighborhood: string
          number: string
          phone?: string | null
          recipient_name?: string | null
          state: string
          street: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cep?: string
          city?: string
          complement?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          neighborhood?: string
          number?: string
          phone?: string | null
          recipient_name?: string | null
          state?: string
          street?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cielo_transactions: {
        Row: {
          cart_id: string
          cielo_authorization_code: string | null
          cielo_env: string
          cielo_payment_id: string | null
          cielo_proof_of_sale: string | null
          cielo_return_code: string | null
          cielo_status: number | null
          cielo_tid: string | null
          created_at: string
          error: string | null
          id: string
          merchant_order_id: string
          shopify_draft_order_id: string | null
          shopify_order_id: string | null
          shopify_order_name: string | null
          status: string
          updated_at: string
          user_id: string | null
          valor_cents: number
        }
        Insert: {
          cart_id: string
          cielo_authorization_code?: string | null
          cielo_env: string
          cielo_payment_id?: string | null
          cielo_proof_of_sale?: string | null
          cielo_return_code?: string | null
          cielo_status?: number | null
          cielo_tid?: string | null
          created_at?: string
          error?: string | null
          id?: string
          merchant_order_id: string
          shopify_draft_order_id?: string | null
          shopify_order_id?: string | null
          shopify_order_name?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          valor_cents: number
        }
        Update: {
          cart_id?: string
          cielo_authorization_code?: string | null
          cielo_env?: string
          cielo_payment_id?: string | null
          cielo_proof_of_sale?: string | null
          cielo_return_code?: string | null
          cielo_status?: number | null
          cielo_tid?: string | null
          created_at?: string
          error?: string | null
          id?: string
          merchant_order_id?: string
          shopify_draft_order_id?: string | null
          shopify_order_id?: string | null
          shopify_order_name?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          valor_cents?: number
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          line_total_cents: number
          order_id: string
          product_handle: string | null
          product_title: string
          properties: Json | null
          quantity: number
          shopify_line_item_id: string | null
          shopify_product_id: string | null
          shopify_variant_id: string | null
          unit_price_cents: number
          variant_title: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          line_total_cents: number
          order_id: string
          product_handle?: string | null
          product_title: string
          properties?: Json | null
          quantity: number
          shopify_line_item_id?: string | null
          shopify_product_id?: string | null
          shopify_variant_id?: string | null
          unit_price_cents: number
          variant_title?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          line_total_cents?: number
          order_id?: string
          product_handle?: string | null
          product_title?: string
          properties?: Json | null
          quantity?: number
          shopify_line_item_id?: string | null
          shopify_product_id?: string | null
          shopify_variant_id?: string | null
          unit_price_cents?: number
          variant_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_at: string
          from_status: string | null
          id: string
          note: string | null
          order_id: string
          source: string
          to_status: string
        }
        Insert: {
          changed_at?: string
          from_status?: string | null
          id?: string
          note?: string | null
          order_id: string
          source?: string
          to_status: string
        }
        Update: {
          changed_at?: string
          from_status?: string | null
          id?: string
          note?: string | null
          order_id?: string
          source?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          bling_nfe_id: string | null
          bling_order_id: string | null
          coupon_code: string | null
          created_at: string | null
          currency: string | null
          customer_email: string
          customer_name: string | null
          customer_phone: string | null
          delivery_method: string | null
          delivery_status: string | null
          discount_cents: number | null
          id: string
          line_items: Json
          notes: string | null
          payment_method: string | null
          payment_status: string | null
          placed_at: string | null
          shipping_address: Json | null
          shipping_cents: number | null
          shipping_fee_cents: number | null
          shopify_checkout_token: string | null
          shopify_order_id: string
          shopify_order_number: string | null
          status: string
          subtotal_cents: number
          total_cents: number
          uber_delivery_id: string | null
          uber_quote_id: string | null
          uber_tracking_url: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          bling_nfe_id?: string | null
          bling_order_id?: string | null
          coupon_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_email: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_method?: string | null
          delivery_status?: string | null
          discount_cents?: number | null
          id?: string
          line_items?: Json
          notes?: string | null
          payment_method?: string | null
          payment_status?: string | null
          placed_at?: string | null
          shipping_address?: Json | null
          shipping_cents?: number | null
          shipping_fee_cents?: number | null
          shopify_checkout_token?: string | null
          shopify_order_id: string
          shopify_order_number?: string | null
          status?: string
          subtotal_cents: number
          total_cents: number
          uber_delivery_id?: string | null
          uber_quote_id?: string | null
          uber_tracking_url?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          bling_nfe_id?: string | null
          bling_order_id?: string | null
          coupon_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_email?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_method?: string | null
          delivery_status?: string | null
          discount_cents?: number | null
          id?: string
          line_items?: Json
          notes?: string | null
          payment_method?: string | null
          payment_status?: string | null
          placed_at?: string | null
          shipping_address?: Json | null
          shipping_cents?: number | null
          shipping_fee_cents?: number | null
          shopify_checkout_token?: string | null
          shopify_order_id?: string
          shopify_order_number?: string | null
          status?: string
          subtotal_cents?: number
          total_cents?: number
          uber_delivery_id?: string | null
          uber_quote_id?: string | null
          uber_tracking_url?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          address_complement: string | null
          address_number: string | null
          cep: string | null
          city: string | null
          cpf: string | null
          created_at: string | null
          default_shipping_address_id: string | null
          full_name: string | null
          id: string
          neighborhood: string | null
          phone: string | null
          shopify_customer_id: string | null
          state: string | null
          updated_at: string | null
        }
        Insert: {
          address?: string | null
          address_complement?: string | null
          address_number?: string | null
          cep?: string | null
          city?: string | null
          cpf?: string | null
          created_at?: string | null
          default_shipping_address_id?: string | null
          full_name?: string | null
          id: string
          neighborhood?: string | null
          phone?: string | null
          shopify_customer_id?: string | null
          state?: string | null
          updated_at?: string | null
        }
        Update: {
          address?: string | null
          address_complement?: string | null
          address_number?: string | null
          cep?: string | null
          city?: string | null
          cpf?: string | null
          created_at?: string | null
          default_shipping_address_id?: string | null
          full_name?: string | null
          id?: string
          neighborhood?: string | null
          phone?: string | null
          shopify_customer_id?: string | null
          state?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_default_shipping_address_fkey"
            columns: ["default_shipping_address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
        ]
      }
      shopify_admin_tokens: {
        Row: {
          access_token: string
          client_id: string
          created_at: string
          expires_at: string
          id: string
          refreshed_at: string
          scope: string
          shop_domain: string
        }
        Insert: {
          access_token: string
          client_id: string
          created_at?: string
          expires_at: string
          id?: string
          refreshed_at?: string
          scope: string
          shop_domain: string
        }
        Update: {
          access_token?: string
          client_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          refreshed_at?: string
          scope?: string
          shop_domain?: string
        }
        Relationships: []
      }
      vr_transactions: {
        Row: {
          cart_id: string
          created_at: string
          error: string | null
          id: string
          id_transacao_van: string
          shopify_draft_order_id: string | null
          shopify_order_id: string | null
          shopify_order_name: string | null
          status: string
          updated_at: string
          user_id: string | null
          valor_cents: number
          vr_codigo_autorizacao: string | null
          vr_codigo_retorno: string | null
          vr_id_transacao: string | null
        }
        Insert: {
          cart_id: string
          created_at?: string
          error?: string | null
          id?: string
          id_transacao_van: string
          shopify_draft_order_id?: string | null
          shopify_order_id?: string | null
          shopify_order_name?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          valor_cents: number
          vr_codigo_autorizacao?: string | null
          vr_codigo_retorno?: string | null
          vr_id_transacao?: string | null
        }
        Update: {
          cart_id?: string
          created_at?: string
          error?: string | null
          id?: string
          id_transacao_van?: string
          shopify_draft_order_id?: string | null
          shopify_order_id?: string | null
          shopify_order_name?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          valor_cents?: number
          vr_codigo_autorizacao?: string | null
          vr_codigo_retorno?: string | null
          vr_id_transacao?: string | null
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          created_at: string | null
          error: string | null
          event_type: string
          external_id: string
          id: string
          payload: Json
          processed: boolean | null
          processed_at: string | null
          source: string
        }
        Insert: {
          created_at?: string | null
          error?: string | null
          event_type: string
          external_id: string
          id?: string
          payload?: Json
          processed?: boolean | null
          processed_at?: string | null
          source?: string
        }
        Update: {
          created_at?: string | null
          error?: string | null
          event_type?: string
          external_id?: string
          id?: string
          payload?: Json
          processed?: boolean | null
          processed_at?: string | null
          source?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
