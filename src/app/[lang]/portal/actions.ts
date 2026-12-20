"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAuthenticatedUserId, createSupabaseAuthServerClient } from "@/lib/supabase/auth-server";
import { isLocale, type Locale } from "@/lib/i18n/config";

function getLocale(formData: FormData): Locale {
  const locale = String(formData.get("locale") ?? "");
  return isLocale(locale) ? locale : "en";
}

function redactRegistrationDiagnostic(message: string, privateValues: string[]) {
  let safeMessage = message;
  for (const value of privateValues.filter(Boolean).sort((a, b) => b.length - a.length)) {
    const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    safeMessage = safeMessage.replace(new RegExp(escapedValue, "gi"), "[redacted]");
  }

  return safeMessage
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
    .replace(/\bhttps?:\/\/\S+/gi, "[redacted URL]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\b(?:sb_(?:secret|publishable)_[\w-]+|eyJ[\w.-]+)\b/gi, "[redacted token]")
    .slice(0, 500);
}

async function requireStudent(locale: Locale) {
  if (!await getAuthenticatedUserId()) redirect(`/${locale}/portal/login`);
  return createSupabaseAuthServerClient();
}

export async function signUpStudentAction(formData: FormData) {
  const locale = getLocale(formData);
  const firstName = String(formData.get("first_name") ?? "").trim();
  const lastName = String(formData.get("last_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");

  if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100 || phone.length > 40 || password.length < 12 || password !== confirmPassword) {
    redirect(`/${locale}/portal/signup?error=invalid`);
  }

  let supabase;
  try {
    supabase = await createSupabaseAuthServerClient();
  } catch {
    redirect(`/${locale}/portal/signup?error=setup`);
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { first_name: firstName, last_name: lastName, phone },
      emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(`/${locale}/portal`)}`,
    },
  });

  if (error) {
    const diagnosticMessage = redactRegistrationDiagnostic(error.message, [
      firstName,
      lastName,
      phone,
      email,
      password,
      confirmPassword,
    ]);
    const diagnosticCode = typeof error.code === "string" && /^[a-z0-9_-]{1,80}$/i.test(error.code)
      ? error.code
      : null;
    const diagnosticStatus = typeof error.status === "number" && Number.isInteger(error.status)
      ? error.status
      : null;

    console.error("[student-registration] Supabase auth.signUp rejected", {
      message: diagnosticMessage,
      code: diagnosticCode,
      status: diagnosticStatus,
    });
    redirect(`/${locale}/portal/signup?error=signup`);
  }
  if (data.session) redirect(`/${locale}/portal`);
  redirect(`/${locale}/portal/login?notice=confirm`);
}

export async function signInStudentAction(formData: FormData) {
  const locale = getLocale(formData);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  let supabase;
  try {
    supabase = await createSupabaseAuthServerClient();
  } catch {
    redirect(`/${locale}/portal/login?error=setup`);
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !await getAuthenticatedUserId()) redirect(`/${locale}/portal/login?error=invalid`);
  redirect(`/${locale}/portal`);
}

export async function requestPasswordResetAction(formData: FormData) {
  const locale = getLocale(formData);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email || email.length > 254) redirect(`/${locale}/portal/reset-password?error=invalid`);
  try {
    const supabase = await createSupabaseAuthServerClient();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(`/${locale}/portal/reset-password/update`)}`,
    });
  } catch {
    // Keep the response generic so it doesn't reveal whether an email has an account.
  }
  redirect(`/${locale}/portal/reset-password?notice=sent`);
}

export async function updateStudentPasswordAction(formData: FormData) {
  const locale = getLocale(formData);
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");
  if (password.length < 12 || password !== confirmPassword) {
    redirect(`/${locale}/portal/reset-password/update?error=password`);
  }
  const supabase = await requireStudent(locale);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(`/${locale}/portal/reset-password/update?error=password`);
  redirect(`/${locale}/portal`);
}

export async function signOutStudentAction(formData: FormData) {
  const locale = getLocale(formData);
  try {
    const supabase = await createSupabaseAuthServerClient();
    await supabase.auth.signOut();
  } finally {
    redirect(`/${locale}/portal/login`);
  }
}

export async function updateStudentProfileAction(formData: FormData) {
  const locale = getLocale(formData);
  const supabase = await requireStudent(locale);
  const userId = await getAuthenticatedUserId();
  if (!userId) redirect(`/${locale}/portal/login`);

  const profile = {
    first_name: String(formData.get("first_name") ?? "").trim(),
    last_name: String(formData.get("last_name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim() || null,
    country: String(formData.get("country") ?? "").trim(),
    education_level: String(formData.get("education_level") ?? "").trim(),
    updated_at: new Date().toISOString(),
  };
  if (!profile.first_name || !profile.last_name || profile.first_name.length > 100 || profile.last_name.length > 100 || (profile.phone?.length ?? 0) > 40 || profile.country.length > 100 || profile.education_level.length > 120) {
    redirect(`/${locale}/portal?error=profile#profile`);
  }

  const { error } = await supabase.from("profiles").update(profile).eq("user_id", userId);
  if (error) redirect(`/${locale}/portal?error=save#profile`);
  revalidatePath(`/${locale}/portal`);
  redirect(`/${locale}/portal?saved=profile#profile`);
}

export async function createStudentApplicationAction(formData: FormData) {
  const locale = getLocale(formData);
  const supabase = await requireStudent(locale);
  const studentId = await getAuthenticatedUserId();
  if (!studentId) redirect(`/${locale}/portal/login`);

  const application = {
    student_id: studentId,
    destination: String(formData.get("destination") ?? "").trim(),
    study_level: String(formData.get("study_level") ?? "").trim(),
    field_of_study: String(formData.get("field_of_study") ?? "").trim(),
    intake: String(formData.get("intake") ?? "").trim(),
    student_message: String(formData.get("student_message") ?? "").trim(),
  };
  if (application.destination.length < 2 || application.destination.length > 120 || application.study_level.length < 2 || application.study_level.length > 120 || application.field_of_study.length < 2 || application.field_of_study.length > 160 || application.intake.length < 2 || application.intake.length > 80 || application.student_message.length > 3000) {
    redirect(`/${locale}/portal?error=application#applications`);
  }

  const { error } = await supabase.from("student_applications").insert(application);
  if (error) redirect(`/${locale}/portal?error=save#applications`);
  revalidatePath(`/${locale}/portal`);
  redirect(`/${locale}/portal?saved=application#applications`);
}

export async function withdrawApplicationAction(formData: FormData) {
  const locale = getLocale(formData);
  const studentId = await getAuthenticatedUserId();
  if (!studentId) redirect(`/${locale}/portal/login`);
  const supabase = await createSupabaseAuthServerClient();
  const id = String(formData.get("application_id") ?? "");
  const { data, error } = await supabase
    .from("student_applications")
    .update({ status: "withdrawn" })
    .eq("id", id)
    .eq("student_id", studentId)
    .eq("status", "submitted")
    .select("id")
    .maybeSingle();
  if (error || !data) redirect(`/${locale}/portal?error=withdraw#applications`);
  revalidatePath(`/${locale}/portal`);
  redirect(`/${locale}/portal?saved=withdrawn#applications`);
}
