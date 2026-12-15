import { NextResponse } from "next/server";

import { isLocale } from "@/lib/i18n/config";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Enquiries are not configured." }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Silently accept bot submissions that fill the visually hidden field.
  if (text(body.company)) return NextResponse.json({ ok: true });

  const name = text(body.name);
  const email = text(body.email).toLowerCase();
  const phone = text(body.phone);
  const message = text(body.message);
  const locale = text(body.locale);

  if (
    name.length < 2 || name.length > 120 ||
    email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    phone.length > 40 || message.length < 10 || message.length > 5000 ||
    !isLocale(locale)
  ) {
    return NextResponse.json({ error: "Please check the enquiry details." }, { status: 400 });
  }

  let insertError: { message: string } | null = null;
  try {
    const { error } = await createSupabaseServerClient().from("enquiries").insert({
      name,
      email,
      phone: phone || null,
      message,
      locale,
    });
    insertError = error;
  } catch {
    insertError = { message: "Supabase connection failed." };
  }

  if (insertError) {
    return NextResponse.json({ error: "Unable to save the enquiry." }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
