export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type ProductType = "DROP" | "STOCK" | "CUSTOM";
export type ProductStatus = "AVAILABLE" | "SOLD_OUT" | "ARCHIVED";
export type GarmentCategory = "UPPER_BODY" | "LOWER_BODY" | "OUTERWEAR" | "ACCESSORY";
export type GarmentSize = "S" | "M" | "L" | "XL" | "UNIQUE";
export type OrderStatus = "PENDING" | "RESERVED" | "PAID" | "SHIPPED" | "CANCELLED";
export type CustomRequestType = "PERSONALIZADO" | "DOTACION";
export type CustomRequestStatus = "PENDING" | "IN_REVIEW" | "QUOTED" | "CLOSED";

export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string;
  technical_specs: Json;
  price: number;
  type: ProductType;
  status: ProductStatus;
  images: string[];
  tryon_garment_url: string | null;
  garment_category: GarmentCategory;
  created_at: string;
};

export type ProductVariant = {
  id: string;
  product_id: string;
  size: GarmentSize;
  stock_quantity: number;
  reserved_quantity: number;
};

export type Order = {
  id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: string;
  total_amount: number;
  status: OrderStatus;
  reservation_expires_at: string | null;
  created_at: string;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_variant_id: string;
  quantity: number;
  unit_price: number;
};

export type CustomRequest = {
  id: string;
  client_name: string;
  contact_info: string;
  request_type: CustomRequestType;
  estimated_quantity: number;
  description: string;
  reference_image_url: string | null;
  status: CustomRequestStatus;
  created_at: string;
};

export type TryOnSession = {
  id: string;
  session_token: string | null;
  user_id: string | null;
  attempts_count: number;
  last_reset_at: string;
};

export type TryOnAvailableProduct = Pick<Product, "id" | "slug" | "name" | "images" | "garment_category"> & {
  tryon_garment_url: string;
  available_quantity: number;
};

export type CheckoutItem = { variant_id: string; quantity: number };

type Table<Row, Defaulted extends keyof Row, Relationships extends object[] = []> = {
  Row: Row;
  Insert: Omit<Row, Defaulted> & Partial<Pick<Row, Defaulted>>;
  Update: Partial<Row>;
  Relationships: Relationships;
};

type ForeignKey<Name, Column, Relation, IsOneToOne = false> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: IsOneToOne;
  referencedRelation: Relation;
  referencedColumns: ["id"];
};

export type Database = {
  public: {
    Tables: {
      products: Table<Product, "id" | "technical_specs" | "status" | "images" | "tryon_garment_url" | "created_at">;
      product_variants: Table<
        ProductVariant,
        "id" | "stock_quantity" | "reserved_quantity",
        [ForeignKey<"product_variants_product_id_fkey", "product_id", "products">]
      >;
      orders: Table<Order, "id" | "status" | "reservation_expires_at" | "created_at">;
      order_items: Table<
        OrderItem,
        "id",
        [
          ForeignKey<"order_items_order_id_fkey", "order_id", "orders">,
          ForeignKey<"order_items_product_variant_id_fkey", "product_variant_id", "product_variants">,
        ]
      >;
      custom_requests: Table<CustomRequest, "id" | "reference_image_url" | "status" | "created_at">;
      tryon_sessions: Table<TryOnSession, "id" | "session_token" | "user_id" | "attempts_count" | "last_reset_at">;
    };
    Views: {
      tryon_available_products: { Row: TryOnAvailableProduct; Relationships: [] };
    };
    Functions: {
      reserve_order: {
        Args: {
          p_order_id: string;
          p_customer_name: string;
          p_customer_email: string;
          p_customer_phone: string;
          p_shipping_address: string;
          p_items: CheckoutItem[];
        };
        Returns: {
          order_id: string;
          status: OrderStatus;
          total_amount: number;
          reservation_expires_at: string | null;
        }[];
      };
      confirm_order_payment: { Args: { p_order_id: string }; Returns: OrderStatus };
      release_expired_reservations: { Args: Record<never, never>; Returns: number };
      consume_tryon_attempt: {
        Args: { p_variant_id: string; p_session_token?: string | null; p_user_id?: string | null };
        Returns: { attempts_count: number; remaining_attempts: number }[];
      };
    };
    Enums: {
      product_type: ProductType;
      product_status: ProductStatus;
      garment_category: GarmentCategory;
      garment_size: GarmentSize;
      order_status: OrderStatus;
      custom_request_type: CustomRequestType;
      custom_request_status: CustomRequestStatus;
    };
    CompositeTypes: Record<never, never>;
  };
};
