  export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[];

  export type Database = {
    public: {
      Tables: {
        profiles: {
          Row: {
            id: string;
            full_name: string | null;
            phone: string | null;
            role: Database["public"]["Enums"]["platform_role"];
            created_at: string;
            updated_at: string;
          };
          Insert: {
            id: string;
            full_name?: string | null;
            phone?: string | null;
            created_at?: string;
            updated_at?: string;
          };
          Update: {
            id?: string;
            full_name?: string | null;
            phone?: string | null;
            created_at?: string;
            updated_at?: string;
          };
          Relationships: [];
        };
        restaurants: {
          Row: {
            id: string;
            name: string;
            slug: string;
            description: string;
            address_line: string;
            city: string;
            postal_code: string;
            phone: string;
            email: string;
            logo_path: string | null;
            cover_image_path: string | null;
            operating_hours: Json;
            is_active: boolean;
            created_by: string | null;
            created_at: string;
            updated_at: string;
          };
          Insert: {
            id?: string;
            name: string;
            slug: string;
            description?: string;
            address_line?: string;
            city?: string;
            postal_code?: string;
            phone?: string;
            email?: string;
            logo_path?: string | null;
            cover_image_path?: string | null;
            operating_hours?: Json;
            is_active?: boolean;
            created_by?: string | null;
            created_at?: string;
            updated_at?: string;
          };
          Update: {
            id?: string;
            name?: string;
            slug?: string;
            description?: string;
            address_line?: string;
            city?: string;
            postal_code?: string;
            phone?: string;
            email?: string;
            logo_path?: string | null;
            cover_image_path?: string | null;
            operating_hours?: Json;
            is_active?: boolean;
            created_by?: string | null;
            created_at?: string;
            updated_at?: string;
          };
          Relationships: [];
        };
        restaurant_staff: {
          Row: {
            id: string;
            restaurant_id: string;
            user_id: string;
            role: Database["public"]["Enums"]["restaurant_staff_role"];
            created_at: string;
            updated_at: string;
          };
          Insert: {
            id?: string;
            restaurant_id: string;
            user_id: string;
            role: Database["public"]["Enums"]["restaurant_staff_role"];
            created_at?: string;
            updated_at?: string;
          };
          Update: {
            id?: string;
            restaurant_id?: string;
            user_id?: string;
            role?: Database["public"]["Enums"]["restaurant_staff_role"];
            created_at?: string;
            updated_at?: string;
          };
          Relationships: [
            {
              foreignKeyName: "restaurant_staff_restaurant_id_fkey";
              columns: ["restaurant_id"];
              isOneToOne: false;
              referencedRelation: "restaurants";
              referencedColumns: ["id"];
            },
            {
              foreignKeyName: "restaurant_staff_user_id_fkey";
              columns: ["user_id"];
              isOneToOne: false;
              referencedRelation: "profiles";
              referencedColumns: ["id"];
            },
          ];
        };
        categories: {
          Row: {
            id: string;
            restaurant_id: string;
            name: string;
            slug: string;
            display_order: number;
            is_active: boolean;
            created_at: string;
            updated_at: string;
          };
          Insert: {
            id?: string;
            restaurant_id: string;
            name: string;
            slug: string;
            display_order?: number;
            is_active?: boolean;
            created_at?: string;
            updated_at?: string;
          };
          Update: {
            id?: string;
            restaurant_id?: string;
            name?: string;
            slug?: string;
            display_order?: number;
            is_active?: boolean;
            created_at?: string;
            updated_at?: string;
          };
          Relationships: [
            {
              foreignKeyName: "categories_restaurant_id_fkey";
              columns: ["restaurant_id"];
              isOneToOne: false;
              referencedRelation: "restaurants";
              referencedColumns: ["id"];
            },
          ];
        };
        products: {
          Row: {
            id: string;
            restaurant_id: string;
            category_id: string;
            name: string;
            description: string;
            price: number;
            image_path: string | null;
            is_available: boolean;
            created_at: string;
            updated_at: string;
          };
          Insert: {
            id?: string;
            restaurant_id: string;
            category_id: string;
            name: string;
            description?: string;
            price: number;
            image_path?: string | null;
            is_available?: boolean;
            created_at?: string;
            updated_at?: string;
          };
          Update: {
            id?: string;
            restaurant_id?: string;
            category_id?: string;
            name?: string;
            description?: string;
            price?: number;
            image_path?: string | null;
            is_available?: boolean;
            created_at?: string;
            updated_at?: string;
          };
          Relationships: [
            {
              foreignKeyName: "products_category_id_restaurant_id_fkey";
              columns: ["category_id", "restaurant_id"];
              isOneToOne: false;
              referencedRelation: "categories";
              referencedColumns: ["id", "restaurant_id"];
            },
            {
              foreignKeyName: "products_restaurant_id_fkey";
              columns: ["restaurant_id"];
              isOneToOne: false;
              referencedRelation: "restaurants";
              referencedColumns: ["id"];
            },
          ];
        };
        orders: {
          Row: {
            id: string;
            reference: string;
            idempotency_key: string;
            customer_id: string;
            customer_name: string;
            customer_phone: string;
            customer_email: string;
            fulfillment: Database["public"]["Enums"]["fulfillment_method"];
            payment_method: Database["public"]["Enums"]["payment_method"] | null;
            delivery_street: string | null;
            delivery_city: string | null;
            delivery_postal_code: string | null;
            subtotal: number;
            delivery_fee: number;
            total: number;
            created_at: string;
            updated_at: string;
          };
          Insert: {
            id?: string;
            reference: string;
            idempotency_key: string;
            customer_id: string;
            customer_name: string;
            customer_phone: string;
            customer_email: string;
            fulfillment: Database["public"]["Enums"]["fulfillment_method"];
            payment_method?: Database["public"]["Enums"]["payment_method"] | null;
            delivery_street?: string | null;
            delivery_city?: string | null;
            delivery_postal_code?: string | null;
            subtotal: number;
            delivery_fee: number;
            total: number;
            created_at?: string;
            updated_at?: string;
          };
          Update: {
            id?: string;
            reference?: string;
            idempotency_key?: string;
            customer_id?: string;
            customer_name?: string;
            customer_phone?: string;
            customer_email?: string;
            fulfillment?: Database["public"]["Enums"]["fulfillment_method"];
            payment_method?: Database["public"]["Enums"]["payment_method"] | null;
            delivery_street?: string | null;
            delivery_city?: string | null;
            delivery_postal_code?: string | null;
            subtotal?: number;
            delivery_fee?: number;
            total?: number;
            created_at?: string;
            updated_at?: string;
          };
          Relationships: [
            {
              foreignKeyName: "orders_customer_id_fkey";
              columns: ["customer_id"];
              isOneToOne: false;
              referencedRelation: "profiles";
              referencedColumns: ["id"];
            },
          ];
        };
        restaurant_orders: {
          Row: {
            id: string;
            order_id: string;
            restaurant_id: string;
            order_reference: string;
            customer_name: string;
            customer_phone: string;
            customer_email: string;
            fulfillment: Database["public"]["Enums"]["fulfillment_method"];
            payment_method: Database["public"]["Enums"]["payment_method"] | null;
            payment_received_at: string | null;
            payment_received_by: string | null;
            delivery_street: string | null;
            delivery_city: string | null;
            delivery_postal_code: string | null;
            status: Database["public"]["Enums"]["restaurant_order_status"];
            subtotal: number;
            created_at: string;
            updated_at: string;
          };
          Insert: {
            id?: string;
            order_id: string;
            restaurant_id: string;
            order_reference: string;
            customer_name: string;
            customer_phone: string;
            customer_email: string;
            fulfillment: Database["public"]["Enums"]["fulfillment_method"];
            payment_method?: Database["public"]["Enums"]["payment_method"] | null;
            payment_received_at?: string | null;
            payment_received_by?: string | null;
            delivery_street?: string | null;
            delivery_city?: string | null;
            delivery_postal_code?: string | null;
            status?: Database["public"]["Enums"]["restaurant_order_status"];
            subtotal: number;
            created_at?: string;
            updated_at?: string;
          };
          Update: {
            id?: string;
            order_id?: string;
            restaurant_id?: string;
            order_reference?: string;
            customer_name?: string;
            customer_phone?: string;
            customer_email?: string;
            fulfillment?: Database["public"]["Enums"]["fulfillment_method"];
            payment_method?: Database["public"]["Enums"]["payment_method"] | null;
            payment_received_at?: string | null;
            payment_received_by?: string | null;
            delivery_street?: string | null;
            delivery_city?: string | null;
            delivery_postal_code?: string | null;
            status?: Database["public"]["Enums"]["restaurant_order_status"];
            subtotal?: number;
            created_at?: string;
            updated_at?: string;
          };
          Relationships: [
            {
              foreignKeyName: "restaurant_orders_order_id_fkey";
              columns: ["order_id"];
              isOneToOne: false;
              referencedRelation: "orders";
              referencedColumns: ["id"];
            },
            {
              foreignKeyName: "restaurant_orders_restaurant_id_fkey";
              columns: ["restaurant_id"];
              isOneToOne: false;
              referencedRelation: "restaurants";
              referencedColumns: ["id"];
            },
          ];
        };
        order_items: {
          Row: {
            id: string;
            restaurant_order_id: string;
            restaurant_id: string;
            product_id: string | null;
            product_name: string;
            unit_price: number;
            quantity: number;
            created_at: string;
          };
          Insert: {
            id?: string;
            restaurant_order_id: string;
            restaurant_id: string;
            product_id?: string | null;
            product_name: string;
            unit_price: number;
            quantity: number;
            created_at?: string;
          };
          Update: {
            id?: string;
            restaurant_order_id?: string;
            restaurant_id?: string;
            product_id?: string | null;
            product_name?: string;
            unit_price?: number;
            quantity?: number;
            created_at?: string;
          };
          Relationships: [
            {
              foreignKeyName: "order_items_product_id_restaurant_id_fkey";
              columns: ["product_id", "restaurant_id"];
              isOneToOne: false;
              referencedRelation: "products";
              referencedColumns: ["id", "restaurant_id"];
            },
            {
              foreignKeyName: "order_items_restaurant_order_id_restaurant_id_fkey";
              columns: ["restaurant_order_id", "restaurant_id"];
              isOneToOne: false;
              referencedRelation: "restaurant_orders";
              referencedColumns: ["id", "restaurant_id"];
            },
          ];
        };
      };
      Views: Record<string, never>;
      Functions: {
        add_restaurant_staff_by_email: {
          Args: {
            target_restaurant_id: string;
            target_email: string;
            target_role: Database["public"]["Enums"]["restaurant_staff_role"];
          };
          Returns: string;
        };
        add_restaurant_staff_admin: {
          Args: {
            p_restaurant_id: string;
            p_user_id: string;
            p_role: Database["public"]["Enums"]["restaurant_staff_role"];
          };
          Returns: string;
        };
        create_restaurant_product: {
          Args: {
            p_restaurant_id: string;
            p_category_id: string;
            p_name: string;
            p_description: string;
            p_price: number;
            p_image_path: string | null;
          };
          Returns: string;
        };
        get_restaurant_staff: {
          Args: {
            target_restaurant_id: string;
          };
          Returns: Array<{
            membership_id: string;
            user_id: string;
            full_name: string | null;
            email: string;
            role: Database["public"]["Enums"]["restaurant_staff_role"];
            created_at: string;
          }>;
        };
        remove_restaurant_staff_admin: {
          Args: { p_membership_id: string };
          Returns: string;
        };
        remove_restaurant_staff_member: {
          Args: {
            target_restaurant_id: string;
            target_membership_id: string;
          };
          Returns: string;
        };
        replace_restaurant_product_image: {
          Args: {
            p_product_id: string;
            p_restaurant_id: string;
            p_image_path: string;
          };
          Returns: string | null;
        };
        set_restaurant_active: {
          Args: { p_restaurant_id: string; p_is_active: boolean };
          Returns: undefined;
        };
        update_restaurant_product_details: {
          Args: {
            p_product_id: string;
            p_restaurant_id: string;
            p_category_id: string;
            p_name: string;
            p_description: string;
            p_price: number;
            p_image_path: string | null;
            p_replace_image: boolean;
          };
          Returns: string | null;
        };
        update_restaurant_staff_role: {
          Args: {
            target_restaurant_id: string;
            target_membership_id: string;
            target_role: Database["public"]["Enums"]["restaurant_staff_role"];
          };
          Returns: string;
        };
        update_restaurant_staff_role_admin: {
          Args: {
            p_membership_id: string;
            p_role: Database["public"]["Enums"]["restaurant_staff_role"];
          };
          Returns: string;
        };
        can_access_customer_profile: {
          Args: { target_customer_id: string };
          Returns: boolean;
        };
        can_access_order: {
          Args: { target_order_id: string };
          Returns: boolean;
        };
        can_access_restaurant_order: {
          Args: { target_restaurant_order_id: string };
          Returns: boolean;
        };
        can_manage_restaurant_media: {
          Args: { restaurant_folder: string };
          Returns: boolean;
        };
        has_restaurant_role: {
          Args: {
            target_restaurant_id: string;
            allowed_roles?: Database["public"]["Enums"]["restaurant_staff_role"][] | null;
          };
          Returns: boolean;
        };
        is_platform_admin: {
          Args: Record<PropertyKey, never>;
          Returns: boolean;
        };
        place_order: {
          Args: {
            p_idempotency_key: string;
            p_fulfillment: Database["public"]["Enums"]["fulfillment_method"];
            p_customer: Json;
            p_delivery_address: Json | null;
            p_items: Json;
          };
          Returns: string;
        };
        place_order_with_payment: {
          Args: {
            p_idempotency_key: string;
            p_fulfillment: Database["public"]["Enums"]["fulfillment_method"];
            p_payment_method: Database["public"]["Enums"]["payment_method"];
            p_customer: Json;
            p_delivery_address: Json | null;
            p_items: Json;
          };
          Returns: string;
        };
        record_restaurant_cod_payment: {
          Args: {
            p_restaurant_id: string;
            p_restaurant_order_id: string;
          };
          Returns: string;
        };
        update_restaurant_order_status: {
          Args: {
            p_restaurant_order_id: string;
            p_next_status: Database["public"]["Enums"]["restaurant_order_status"];
          };
          Returns: undefined;
        };
      };
      Enums: {
        fulfillment_method: "delivery" | "pickup";
        payment_method: "cash_on_delivery" | "cash_on_pickup";
        platform_role: "customer" | "platform_admin";
        restaurant_order_status:
          | "Pending"
          | "Confirmed"
          | "Preparing"
          | "Ready for Pickup"
          | "Out for Delivery"
          | "Completed"
          | "Cancelled";
        restaurant_staff_role: "owner" | "manager" | "staff";
      };
      CompositeTypes: Record<string, never>;
    };
  };
