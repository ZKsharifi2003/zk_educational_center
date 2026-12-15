import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabaseConfig } from "@/lib/supabase/config";
import type { Database } from "@/types/database";

export async function createSupabaseAuthServerClient() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) throw new Error("Supabase Auth is not configured.");

  const cookieStore = await cookies();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot write cookies; the proxy refreshes sessions for page requests.
        }
      },
    },
  });
}

export async function getStaffMember() {
  try {
    const supabase = await createSupabaseAuthServerClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    const userId = claimsData?.claims?.sub;
    if (typeof userId !== "string") return null;

    const { data, error } = await supabase
      .from("staff_members")
      .select("user_id, role")
      .eq("user_id", userId)
      .maybeSingle();

    return error || !data ? null : data;
  } catch {
    return null;
  }
}

export async function getAuthenticatedUserId() {
  try {
    const supabase = await createSupabaseAuthServerClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    return typeof userId === "string" ? userId : null;
  } catch {
    return null;
  }
}
