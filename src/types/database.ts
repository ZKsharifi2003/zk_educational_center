export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      site_translations: Table<
        { locale: string; dictionary: Json; is_published: boolean; updated_at: string },
        { locale: string; dictionary: Json; is_published?: boolean; updated_at?: string }
      >;
      services: Table<
        { slug: string; sort_order: number; translations: Json; is_published: boolean; updated_at: string },
        { slug: string; sort_order?: number; translations?: Json; is_published?: boolean; updated_at?: string }
      >;
      destinations: Table<
        { slug: string; country_code: string; sort_order: number; translations: Json; is_published: boolean; updated_at: string },
        { slug: string; country_code: string; sort_order?: number; translations?: Json; is_published?: boolean; updated_at?: string }
      >;
      contact_details: Table<
        { id: number; phone: string | null; email: string | null; whatsapp: string | null; address: Json; is_published: boolean; updated_at: string },
        { id?: number; phone?: string | null; email?: string | null; whatsapp?: string | null; address?: Json; is_published?: boolean; updated_at?: string }
      >;
      enquiries: Table<
        { id: string; name: string; email: string; phone: string | null; message: string; locale: string; status: string; created_at: string },
        { id?: string; name: string; email: string; phone?: string | null; message: string; locale?: string; status?: string; created_at?: string }
      >;
      staff_members: Table<
        { user_id: string; role: "editor" | "admin"; created_at: string },
        { user_id: string; role?: "editor" | "admin"; created_at?: string }
      >;
      profiles: Table<
        { user_id: string; email: string; first_name: string; last_name: string; phone: string | null; country: string; education_level: string; updated_at: string },
        { user_id: string; email?: string; first_name?: string; last_name?: string; phone?: string | null; country?: string; education_level?: string; updated_at?: string }
      >;
      student_applications: Table<
        { id: string; student_id: string; destination: string; study_level: string; field_of_study: string; intake: string; student_message: string; status: string; created_at: string; updated_at: string },
        { id?: string; student_id: string; destination: string; study_level: string; field_of_study: string; intake: string; student_message?: string; status?: string; created_at?: string; updated_at?: string }
      >;
      application_documents: Table<
        { id: string; application_id: string; uploaded_by: string; storage_path: string; original_name: string; mime_type: string; size_bytes: number; document_type: string; status: string; review_note: string; created_at: string },
        { id?: string; application_id: string; uploaded_by: string; storage_path: string; original_name: string; mime_type: string; size_bytes: number; document_type: string; status?: string; review_note?: string; created_at?: string }
      >;
      application_events: Table<
        { id: string; application_id: string; actor_id: string | null; event_type: string; detail: string; is_internal: boolean; created_at: string },
        { id?: string; application_id: string; actor_id?: string | null; event_type: string; detail?: string; is_internal?: boolean; created_at?: string }
      >;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
