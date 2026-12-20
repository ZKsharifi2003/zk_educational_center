import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { updateStudentPasswordAction } from "@/app/[lang]/portal/actions";
import { PasswordVisibilityField } from "@/components/portal/password-visibility-field";
import { isLocale } from "@/lib/i18n/config";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-server";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ error?: string }> };

export default function UpdatePasswordPage(props: Props) {
  return <Suspense fallback={<main className="admin-login-page"><p>Loading password form…</p></main>}><UpdatePasswordContent {...props} /></Suspense>;
}

async function UpdatePasswordContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { error } = await searchParams;
  if (!isLocale(lang)) notFound();
  if (!await getAuthenticatedUserId()) redirect(`/${lang}/portal/login?error=callback`);

  return <main className="admin-login-page"><section className="admin-login-card">
    <span className="brand-logo">ZK</span><p className="admin-eyebrow">STUDENT PORTAL</p>
    <h1>Choose a new password</h1>
    <p>Use at least 12 characters for your new password.</p>
    {error && <p className="admin-alert" role="alert">Password update failed. Please try again.</p>}
    <form action={updateStudentPasswordAction} className="admin-form">
      <input type="hidden" name="locale" value={lang} />
      <PasswordVisibilityField id="updated-password" name="password" label="New password" autoComplete="new-password" minLength={12} />
      <PasswordVisibilityField id="confirm-updated-password" name="confirm_password" label="Confirm new password" autoComplete="new-password" minLength={12} />
      <button className="admin-button">Update password</button>
    </form>
  </section></main>;
}
