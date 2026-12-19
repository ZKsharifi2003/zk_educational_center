"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isLocale, type Locale } from "@/lib/i18n/config";
import { createSupabaseAuthServerClient, getAuthenticatedUserId, getStaffMember } from "@/lib/supabase/auth-server";

function localeFrom(formData: FormData): Locale {
  const locale = formData.get("locale");
  return typeof locale === "string" && isLocale(locale) ? locale : "en";
}

async function requireStaff(locale: Locale) {
  const staff = await getStaffMember();
  if (!staff) redirect(`/${locale}/admin/login`);
  return createSupabaseAuthServerClient();
}

async function requireAdmin(locale: Locale) {
  const staff = await getStaffMember();
  if (!staff) redirect(`/${locale}/admin/login`);
  if (staff.role !== "admin") redirect(`/${locale}/admin?error=forbidden`);
  return createSupabaseAuthServerClient();
}

export async function signInAction(formData: FormData) {
  const locale = localeFrom(formData);
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect(`/${locale}/admin/login?error=invalid`);

  let supabase;
  try {
    supabase = await createSupabaseAuthServerClient();
  } catch {
    redirect(`/${locale}/admin/login?error=setup`);
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/${locale}/admin/login?error=invalid`);

  const staff = await getStaffMember();
  if (!staff) {
    await supabase.auth.signOut();
    redirect(`/${locale}/admin/login?error=unauthorized`);
  }

  redirect(`/${locale}/admin`);
}

export async function signOutAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await createSupabaseAuthServerClient();
  await supabase.auth.signOut();
  redirect(`/${locale}/admin/login`);
}

export async function saveDictionaryAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireStaff(locale);
  const targetLocale = formData.get("targetLocale");
  let dictionary: unknown;
  try {
    dictionary = JSON.parse(String(formData.get("dictionary") ?? ""));
  } catch {
    redirect(`/${locale}/admin?error=dictionary`);
  }
  if (!targetLocale || !isLocale(String(targetLocale)) || !dictionary || typeof dictionary !== "object") {
    redirect(`/${locale}/admin?error=dictionary`);
  }

  const { error } = await supabase.from("site_translations").upsert({
    locale: String(targetLocale),
    dictionary: dictionary as never,
    is_published: formData.get("is_published") === "on",
    updated_at: new Date().toISOString(),
  });
  if (error) redirect(`/${locale}/admin?error=save`);
  revalidatePath(`/${targetLocale}`);
  redirect(`/${locale}/admin?saved=translations#translations`);
}

export async function saveServiceAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireStaff(locale);
  const slug = String(formData.get("slug") ?? "").trim();
  if (!/^[a-z0-9-]+$/.test(slug)) redirect(`/${locale}/admin?error=service`);

  const translations = Object.fromEntries((["en", "fa", "ps"] as const).map((language) => [language, {
    title: String(formData.get(`${language}.title`) ?? "").trim(),
    description: String(formData.get(`${language}.description`) ?? "").trim(),
  }]));
  const { error } = await supabase.from("services").upsert({
    slug,
    sort_order: Number(formData.get("sort_order") ?? 0),
    is_published: formData.get("is_published") === "on",
    translations,
    updated_at: new Date().toISOString(),
  });
  if (error) redirect(`/${locale}/admin?error=save`);
  revalidatePath(`/${locale}`);
  redirect(`/${locale}/admin?saved=service#services`);
}

export async function saveDestinationAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireStaff(locale);
  const slug = String(formData.get("slug") ?? "").trim();
  const countryCode = String(formData.get("country_code") ?? "").trim().toUpperCase();
  if (!/^[a-z0-9-]+$/.test(slug) || !/^[A-Z]{2}$/.test(countryCode)) {
    redirect(`/${locale}/admin?error=destination`);
  }

  const translations = Object.fromEntries((["en", "fa", "ps"] as const).map((language) => [language, {
    name: String(formData.get(`${language}.name`) ?? "").trim(),
    detail: String(formData.get(`${language}.detail`) ?? "").trim(),
  }]));
  const { error } = await supabase.from("destinations").upsert({
    slug,
    country_code: countryCode,
    sort_order: Number(formData.get("sort_order") ?? 0),
    is_published: formData.get("is_published") === "on",
    translations,
    updated_at: new Date().toISOString(),
  });
  if (error) redirect(`/${locale}/admin?error=save`);
  revalidatePath(`/${locale}`);
  redirect(`/${locale}/admin?saved=destination#destinations`);
}

export async function saveContactAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireStaff(locale);
  const address = Object.fromEntries((["en", "fa", "ps"] as const).map((language) => [
    language,
    String(formData.get(`${language}.address`) ?? "").trim(),
  ]));
  const { error } = await supabase.from("contact_details").upsert({
    id: 1,
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || null,
    whatsapp: String(formData.get("whatsapp") ?? "").trim() || null,
    address,
    is_published: formData.get("is_published") === "on",
    updated_at: new Date().toISOString(),
  });
  if (error) redirect(`/${locale}/admin?error=save`);
  revalidatePath(`/${locale}`);
  redirect(`/${locale}/admin?saved=contact#contact`);
}

export async function updateEnquiryAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireAdmin(locale);
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["new", "in_progress", "closed"].includes(status)) redirect(`/${locale}/admin?error=enquiry`);
  const { error } = await supabase.from("enquiries").update({ status }).eq("id", id);
  if (error) redirect(`/${locale}/admin?error=save`);
  revalidatePath(`/${locale}/admin`);
  redirect(`/${locale}/admin?saved=enquiry#enquiries`);
}

export async function reviewApplicationAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireAdmin(locale);
  const applicationId = String(formData.get("application_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const allowedStatuses = ["submitted", "under_review", "needs_documents", "accepted", "rejected", "withdrawn"];
  if (!applicationId || !allowedStatuses.includes(status) || note.length > 3000) redirect(`/${locale}/admin/applications?error=application`);

  const { error } = await supabase.from("student_applications").update({ status }).eq("id", applicationId);
  if (error) redirect(`/${locale}/admin/applications?error=save`);

  if (note) {
    const actorId = await getAuthenticatedUserId();
    if (!actorId) redirect(`/${locale}/admin/login`);
    const { error: noteError } = await supabase.from("application_events").insert({
      application_id: applicationId,
      actor_id: actorId,
      event_type: "staff_note",
      detail: note,
      is_internal: formData.get("is_internal") === "on",
    });
    if (noteError) redirect(`/${locale}/admin/applications?error=save`);
  }

  revalidatePath(`/${locale}/portal`);
  revalidatePath(`/${locale}/admin/applications`);
  redirect(`/${locale}/admin/applications?saved=application`);
}

export async function reviewDocumentAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireAdmin(locale);
  const documentId = String(formData.get("document_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const reviewNote = String(formData.get("review_note") ?? "").trim();
  if (!documentId || !["received", "approved", "rejected"].includes(status) || reviewNote.length > 2000) redirect(`/${locale}/admin/applications?error=document`);

  const { data: document, error: lookupError } = await supabase
    .from("application_documents")
    .select("application_id")
    .eq("id", documentId)
    .maybeSingle();
  if (lookupError || !document) redirect(`/${locale}/admin/applications?error=document`);

  const { error } = await supabase.from("application_documents").update({ status, review_note: reviewNote }).eq("id", documentId);
  if (error) redirect(`/${locale}/admin/applications?error=save`);

  const actorId = await getAuthenticatedUserId();
  if (!actorId) redirect(`/${locale}/admin/login`);
  const { error: eventError } = await supabase.from("application_events").insert({
    application_id: document.application_id,
    actor_id: actorId,
    event_type: "document_review",
    detail: `Document ${status}${reviewNote ? `: ${reviewNote}` : ""}`,
    is_internal: false,
  });
  if (eventError) redirect(`/${locale}/admin/applications?error=save`);

  revalidatePath(`/${locale}/portal`);
  revalidatePath(`/${locale}/admin/applications`);
  redirect(`/${locale}/admin/applications?saved=document`);
}

export async function saveStaffRoleAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireAdmin(locale);
  const account = String(formData.get("account") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  const isUserId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(account);
  const email = account.toLowerCase();
  if ((!isUserId && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) || !["editor", "admin"].includes(role)) {
    redirect(`/${locale}/admin/staff?error=invalid`);
  }

  let userId = account;
  if (!isUserId) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("user_id")
      .eq("email", email)
      .maybeSingle();
    if (profileError || !profile) redirect(`/${locale}/admin/staff?error=account`);
    userId = profile.user_id;
  }
  const actor = await getStaffMember();
  if (actor?.user_id === userId) redirect(`/${locale}/admin/staff?error=self`);

  const { error } = await supabase.from("staff_members").upsert({
    user_id: userId,
    role: role as "editor" | "admin",
  });
  if (error) redirect(`/${locale}/admin/staff?error=save`);
  revalidatePath(`/${locale}/admin/staff`);
  redirect(`/${locale}/admin/staff?saved=role`);
}

export async function removeStaffRoleAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await requireAdmin(locale);
  const userId = String(formData.get("user_id") ?? "");
  const staff = await getStaffMember();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    redirect(`/${locale}/admin/staff?error=invalid`);
  }
  if (staff?.user_id === userId) redirect(`/${locale}/admin/staff?error=self`);

  const { error } = await supabase.from("staff_members").delete().eq("user_id", userId);
  if (error) redirect(`/${locale}/admin/staff?error=save`);
  revalidatePath(`/${locale}/admin/staff`);
  redirect(`/${locale}/admin/staff?saved=remove`);
}
