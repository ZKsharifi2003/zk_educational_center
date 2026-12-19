import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { signInStudentAction } from "@/app/[lang]/portal/actions";
import { PasswordVisibilityField } from "@/components/portal/password-visibility-field";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-server";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ error?: string; notice?: string }> };

export default function StudentLoginPage(props: Props) {
  return <Suspense fallback={<main className="admin-login-page"><p>Loading student portal…</p></main>}><StudentLoginContent {...props} /></Suspense>;
}

async function StudentLoginContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { error, notice } = await searchParams;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  if (await getAuthenticatedUserId()) redirect(`/${locale}/portal`);

  return <main className="admin-login-page">
    <section className="admin-login-card">
      <a className="admin-back-link" href={`/${locale}`}>← Back to website</a>
      <span className="brand-logo">ZK</span>
      <p className="admin-eyebrow">STUDENT PORTAL</p>
      <h1>Sign in to your account</h1>
      <p>Track applications, update your profile, and manage your documents.</p>
      {notice === "confirm" && <p className="admin-success" role="status">Check your email to confirm your account, then sign in.</p>}
      {error === "setup" && <p className="admin-alert" role="alert">Student accounts are not configured yet.</p>}
      {error && error !== "setup" && <p className="admin-alert" role="alert">We could not sign you in. Check your details and try again.</p>}
      <form action={signInStudentAction} className="admin-form">
        <input type="hidden" name="locale" value={locale} />
        <label className="admin-field"><span>Email</span><input name="email" type="email" autoComplete="username" required /></label>
        <PasswordVisibilityField id="student-login-password" name="password" label="Password" autoComplete="current-password" />
        <button type="submit" className="admin-button">Sign in</button>
      </form>
      <p className="portal-switch"><a href={`/${locale}/portal/reset-password`}>Forgot your password?</a></p>
      <p className="portal-switch">New to ZK? <a href={`/${locale}/portal/signup`}>Create a student account</a></p>
    </section>
  </main>;
}
