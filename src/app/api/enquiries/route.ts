import { NextResponse } from "next/server";

import { isLocale } from "@/lib/i18n/config";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

const maxRequestBodyBytes = 10 * 1024;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    if (declaredLength > maxRequestBodyBytes) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    }
  }

  let body: Record<string, unknown>;
  try {
    const reader = request.body?.getReader();
    if (!reader) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > maxRequestBodyBytes) {
          try {
            await reader.cancel();
          } catch {
            // The request is already rejected; cancellation is best effort.
          }
          return NextResponse.json({ error: "Request is too large." }, { status: 413 });
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const parsed: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Enquiries are not configured." }, { status: 503 });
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
