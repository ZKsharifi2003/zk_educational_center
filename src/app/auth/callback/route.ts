import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseAuthServerClient } from "@/lib/supabase/auth-server";

const safePortalPath = /^\/(en|fa|ps)\/portal(?:\/|$)/;

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next") ?? "/en/portal";
  const locale = next.match(/^\/(en|fa|ps)\/portal(?:\/|$)/)?.[1] ?? "en";
  let destination = `/${locale}/portal`;
  try {
    const candidate = new URL(next, request.nextUrl.origin);
    if (candidate.origin === request.nextUrl.origin && safePortalPath.test(candidate.pathname)) {
      destination = `${candidate.pathname}${candidate.search}${candidate.hash}`;
    }
  } catch {
    // Keep the localized portal fallback for malformed destinations.
  }

  if (code) {
    try {
      const supabase = await createSupabaseAuthServerClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(destination, request.url));
    } catch {
      // Send the user to sign in if Supabase cannot establish the session.
    }
  }

  return NextResponse.redirect(new URL(`/${locale}/portal/login?error=callback`, request.url));
}
