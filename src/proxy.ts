
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  defaultLocale,
  isLocale,
} from "./lib/i18n/config";
import { refreshSupabaseSession } from "./lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const pathnameSegments = pathname.split("/");
  const firstSegment = pathnameSegments[1];

  // Refresh cookie sessions only on staff routes.
  const isProtectedRoute = firstSegment && isLocale(firstSegment) && ["admin", "portal"].includes(pathnameSegments[2] ?? "");
  const sessionResponse = isProtectedRoute
    ? await refreshSupabaseSession(request)
    : NextResponse.next({ request });

  // Allow routes that already have a supported language.
  if (firstSegment && isLocale(firstSegment)) {
    return sessionResponse;
  }

  // Redirect unlocalized routes to the default language.
  const url = request.nextUrl.clone();
  url.pathname = `/${defaultLocale}${pathname}`;

  const redirectResponse = NextResponse.redirect(url);
  sessionResponse.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
  return redirectResponse;
}

export const config = {
  matcher: [
    "/((?!api|auth/callback|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\..*).*)",
  ],
};
