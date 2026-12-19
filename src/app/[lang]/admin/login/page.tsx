import { Suspense } from "react";
import { redirect, notFound } from "next/navigation";

import { signInAction } from "@/app/[lang]/admin/actions";
import { PasswordVisibilityField } from "@/components/portal/password-visibility-field";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { getStaffMember } from "@/lib/supabase/auth-server";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ error?: string }> };

export default function StaffLoginPage(props: Props) {
  return <Suspense fallback={<main className="admin-login-page"><p>Loading sign in…</p></main>}><StaffLoginContent {...props} /></Suspense>;
}

async function StaffLoginContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { error } = await searchParams;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  if (await getStaffMember()) redirect(`/${locale}/admin`);

  return (
    <main className="admin-login-page">
      <section className="admin-login-card">
        <a className="admin-back-link" href={`/${locale}`}>← Back to website</a>
        <span className="brand-logo">ZK</span>
        <p className="admin-eyebrow">STAFF CONTENT PORTAL</p>
        <h1>Sign in to manage the website</h1>
        <p>Use your staff account to update translations, services, destinations, and contact details.</p>
        {error === "setup" && <p className="admin-alert" role="alert">Supabase Auth is not configured for this site.</p>}
        {error === "unauthorized" && <p className="admin-alert" role="alert">This account has not been granted staff access.</p>}
        {error && error !== "setup" && error !== "unauthorized" && <p className="admin-alert" role="alert">Sign in failed. Check your email and password.</p>}
        <form action={signInAction} className="admin-form">
          <input type="hidden" name="locale" value={locale} />
          <label className="admin-field"><span>Email</span><input name="email" type="email" autoComplete="username" required /></label>
          <PasswordVisibilityField id="staff-login-password" name="password" label="Password" autoComplete="current-password" />
          <button type="submit" className="admin-button">Sign in</button>
        </form>
      </section>
    </main>
  );
}
