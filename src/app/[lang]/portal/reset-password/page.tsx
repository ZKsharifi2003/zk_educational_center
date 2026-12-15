import { Suspense } from "react";
import { notFound } from "next/navigation";

import { requestPasswordResetAction } from "@/app/[lang]/portal/actions";
import { isLocale } from "@/lib/i18n/config";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ notice?: string; error?: string }> };

export default function ResetPasswordPage(props: Props) {
  return <Suspense fallback={<main className="admin-login-page"><p>Loading password reset…</p></main>}><ResetPasswordContent {...props} /></Suspense>;
}

async function ResetPasswordContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { notice, error } = await searchParams;
  if (!isLocale(lang)) notFound();

  return <main className="admin-login-page"><section className="admin-login-card">
    <a className="admin-back-link" href={`/${lang}/portal/login`}>← Back to sign in</a>
    <span className="brand-logo">ZK</span><p className="admin-eyebrow">STUDENT PORTAL</p>
    <h1>Reset your password</h1>
    <p>Enter your account email. If it is registered, we will send a secure reset link.</p>
    {notice && <p className="admin-success" role="status">If an account uses that email, a password reset link has been sent.</p>}
    {error && <p className="admin-alert" role="alert">Enter a valid email address.</p>}
    <form action={requestPasswordResetAction} className="admin-form">
      <input type="hidden" name="locale" value={lang} />
      <label className="admin-field"><span>Email</span><input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <button className="admin-button">Send reset link</button>
    </form>
  </section></main>;
}
