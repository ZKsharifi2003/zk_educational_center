import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { signUpStudentAction } from "@/app/[lang]/portal/actions";
import { PasswordVisibilityField } from "@/components/portal/password-visibility-field";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-server";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ error?: string }> };

export default function StudentSignUpPage(props: Props) {
  return <Suspense fallback={<main className="admin-login-page"><p>Loading student registration…</p></main>}><StudentSignUpContent {...props} /></Suspense>;
}

async function StudentSignUpContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { error } = await searchParams;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  if (await getAuthenticatedUserId()) redirect(`/${locale}/portal`);

  return <main className="admin-login-page">
    <section className="admin-login-card">
      <a className="admin-back-link" href={`/${locale}`}>← Back to website</a>
      <span className="brand-logo">ZK</span>
      <p className="admin-eyebrow">STUDENT PORTAL</p>
      <h1>Create your student account</h1>
      <p>Your account keeps your profile, applications, and documents private.</p>
      {error === "setup" && <p className="admin-alert" role="alert">Student accounts are not configured yet. Add the Supabase URL and publishable key to the server environment, then restart the app.</p>}
      {error && error !== "setup" && <p className="admin-alert" role="alert">We could not create the account. Review the fields or try another email.</p>}
      <form action={signUpStudentAction} className="admin-form">
        <input type="hidden" name="locale" value={locale} />
        <label className="admin-field"><span>First name</span><input name="first_name" autoComplete="given-name" required maxLength={100} /></label>
        <label className="admin-field"><span>Last name</span><input name="last_name" autoComplete="family-name" required maxLength={100} /></label>
        <label className="admin-field"><span>Phone (optional)</span><input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
        <label className="admin-field"><span>Email</span><input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <PasswordVisibilityField id="signup-password" name="password" label="Password (at least 12 characters)" autoComplete="new-password" minLength={12} />
        <PasswordVisibilityField id="signup-confirm-password" name="confirm_password" label="Confirm password" autoComplete="new-password" minLength={12} />
        <button type="submit" className="admin-button">Create account</button>
      </form>
      <p className="portal-switch">Already registered? <a href={`/${locale}/portal/login`}>Sign in</a></p>
    </section>
  </main>;
}
