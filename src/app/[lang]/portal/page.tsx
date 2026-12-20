import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { DocumentUpload } from "@/components/portal/document-upload";
import { WithdrawApplicationForm } from "@/components/portal/withdraw-application-form";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { createSupabaseAuthServerClient, getAuthenticatedUserId } from "@/lib/supabase/auth-server";
import type { Json } from "@/types/database";

import {
  createStudentApplicationAction,
  signOutStudentAction,
  updateStudentProfileAction,
} from "./actions";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ saved?: string; error?: string }> };

const withdrawalMessages: Record<Locale, { confirmation: string; button: string; pending: string; success: string; error: string }> = {
  en: {
    confirmation: "Are you sure you want to withdraw this application? This action may not be reversible.",
    button: "Withdraw application",
    pending: "Withdrawing…",
    success: "Your application has been withdrawn.",
    error: "We could not withdraw that application. It may no longer be eligible for withdrawal.",
  },
  fa: {
    confirmation: "آیا مطمئن هستید که می‌خواهید این درخواست را لغو کنید؟ این کار ممکن است برگشت‌پذیر نباشد.",
    button: "لغو درخواست",
    pending: "در حال لغو…",
    success: "درخواست شما لغو شد.",
    error: "لغو این درخواست ممکن نشد. شاید دیگر شرایط لغو را نداشته باشد.",
  },
  ps: {
    confirmation: "ایا ډاډه یاست چې دا غوښتنلیک لغوه کول غواړئ؟ دا کار ښايي بېرته ونه ګرځول شي.",
    button: "غوښتنلیک لغوه کړئ",
    pending: "د لغوه کولو په حال کې…",
    success: "ستاسو غوښتنلیک لغوه شو.",
    error: "دا غوښتنلیک لغوه نه شو. کېدای شي نور د لغوه کولو شرایط پوره نه کړي.",
  },
};

function localizedText(translations: Json, locale: Locale, key: string) {
  if (!translations || Array.isArray(translations) || typeof translations !== "object") return "";
  const translation = translations[locale];
  if (!translation || Array.isArray(translation) || typeof translation !== "object") return "";
  const value = translation[key];
  return typeof value === "string" ? value : "";
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`portal-status portal-status-${status.replaceAll("_", "-")}`}>{status.replaceAll("_", " ")}</span>;
}

export default function StudentPortalPage(props: Props) {
  return <Suspense fallback={<main className="admin-page"><div className="admin-content">Loading student portal…</div></main>}><StudentPortalContent {...props} /></Suspense>;
}

async function StudentPortalContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { saved, error } = await searchParams;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const userId = await getAuthenticatedUserId();
  if (!userId) redirect(`/${locale}/portal/login`);

  const supabase = await createSupabaseAuthServerClient();
  const [profileResult, applicationsResult, destinationsResult] = await Promise.all([
    supabase.from("profiles").select("user_id, email, first_name, last_name, phone, country, education_level").eq("user_id", userId).maybeSingle(),
    supabase.from("student_applications").select("id, student_id, destination, study_level, field_of_study, intake, student_message, status, created_at, updated_at").order("created_at", { ascending: false }),
    supabase.from("destinations").select("slug, translations").eq("is_published", true).order("sort_order"),
  ]);
  const applications = applicationsResult.data ?? [];
  const applicationIds = applications.map((application) => application.id);
  const [documentsResult, eventsResult] = applicationIds.length
    ? await Promise.all([
      supabase.from("application_documents").select("id, application_id, storage_path, original_name, document_type, status, review_note, created_at").in("application_id", applicationIds).order("created_at", { ascending: false }),
      supabase.from("application_events").select("id, application_id, event_type, detail, created_at").eq("is_internal", false).in("application_id", applicationIds).order("created_at"),
    ])
    : [{ data: [], error: null }, { data: [], error: null }];
  const documents = documentsResult.data ?? [];
  const signedDocumentUrls = await Promise.all(documents.map(async (document) => {
    const { data } = await supabase.storage.from("student-documents").createSignedUrl(document.storage_path, 120);
    return [document.id, data?.signedUrl ?? ""] as const;
  }));
  const documentUrls = Object.fromEntries(signedDocumentUrls);
  const destinations = (destinationsResult.data ?? []).flatMap((destination) => {
    const name = localizedText(destination.translations, locale, "name");
    return name ? [{ value: name, label: name }] : [];
  });
  if (destinations.length === 0) destinations.push(
    { value: "Turkey", label: "Turkey" },
    { value: "Germany", label: "Germany" },
    { value: "Malaysia", label: "Malaysia" },
    { value: "United Kingdom", label: "United Kingdom" },
  );
  const profile = profileResult.data;

  return <main className="admin-page">
    <header className="admin-header">
      <a className="admin-brand" href={`/${locale}`}><span className="brand-logo">ZK</span><span><strong>ZK Educational Complex</strong><small>Student portal</small></span></a>
      <div className="admin-user-actions"><span>{profile?.email}</span><form action={signOutStudentAction}><input type="hidden" name="locale" value={locale} /><button className="admin-link-button">Sign out</button></form></div>
    </header>

    <div className="admin-content">
      <div className="admin-title-row"><div><p className="admin-eyebrow">STUDENT PORTAL</p><h1>Welcome{profile?.first_name ? `, ${profile.first_name}` : ""}</h1><p>Manage your profile, applications, and supporting documents in one place.</p></div><a className="admin-outline-button" href={`/${locale}`}>View website ↗</a></div>
      {saved && <p className="admin-success" role="status">{saved === "withdrawn" ? withdrawalMessages[locale].success : "Your changes have been saved."}</p>}
      {error && <p className="admin-alert" role="alert">{error === "withdraw" ? withdrawalMessages[locale].error : "We could not save that change. Review the fields and try again."}</p>}
      {profileResult.error && <p className="admin-alert" role="alert">Profile data is unavailable. Confirm that the student portal migration has been applied.</p>}
      {applicationsResult.error && <p className="admin-alert" role="alert">Application data is unavailable. Confirm that the student portal migration has been applied.</p>}

      <section className="admin-section" id="profile">
        <div className="admin-section-heading"><div><h2>Student profile</h2><p>Keep your contact and education details up to date.</p></div></div>
        <form action={updateStudentProfileAction} className="admin-card portal-profile-form">
          <input type="hidden" name="locale" value={locale} />
          <div className="admin-inline-fields portal-profile-grid">
            <label className="admin-field"><span>Email</span><input value={profile?.email ?? ""} readOnly /></label>
            <label className="admin-field"><span>First name</span><input name="first_name" autoComplete="given-name" defaultValue={profile?.first_name ?? ""} required maxLength={100} /></label>
            <label className="admin-field"><span>Last name</span><input name="last_name" autoComplete="family-name" defaultValue={profile?.last_name ?? ""} required maxLength={100} /></label>
            <label className="admin-field"><span>Phone</span><input name="phone" type="tel" autoComplete="tel" defaultValue={profile?.phone ?? ""} maxLength={40} /></label>
            <label className="admin-field"><span>Country</span><input name="country" autoComplete="country-name" defaultValue={profile?.country ?? ""} maxLength={100} /></label>
            <label className="admin-field"><span>Current education level</span><input name="education_level" defaultValue={profile?.education_level ?? ""} maxLength={120} /></label>
          </div>
          <div className="admin-save-bar"><button className="admin-button">Save profile</button></div>
        </form>
      </section>

      <section className="admin-section" id="applications">
        <div className="admin-section-heading"><div><h2>Applications</h2><p>Track each study application and respond to staff follow-ups.</p></div></div>
        <details className="admin-card admin-add-record" open={applications.length === 0}>
          <summary>Start a new application</summary>
          <form action={createStudentApplicationAction} className="portal-application-form">
            <input type="hidden" name="locale" value={locale} />
            <div className="admin-inline-fields portal-profile-grid">
              <label className="admin-field"><span>Study destination</span><select name="destination" required defaultValue=""><option value="" disabled>Select a destination</option>{destinations.map((destination) => <option key={destination.value} value={destination.value}>{destination.label}</option>)}</select></label>
              <label className="admin-field"><span>Study level</span><select name="study_level" required defaultValue=""><option value="" disabled>Select a level</option><option>Undergraduate</option><option>Graduate</option><option>Doctoral</option><option>Foundation</option><option>Language program</option></select></label>
              <label className="admin-field"><span>Field of study</span><input name="field_of_study" required minLength={2} maxLength={160} /></label>
              <label className="admin-field"><span>Preferred intake</span><input name="intake" required placeholder="e.g. Fall 2027" maxLength={80} /></label>
            </div>
            <label className="admin-field"><span>Additional information</span><textarea name="student_message" rows={3} maxLength={3000} /></label>
            <div className="admin-save-bar"><button className="admin-button">Submit application</button></div>
          </form>
        </details>

        <div className="admin-record-list portal-applications">
          {applications.map((application) => {
            const applicationDocuments = documents.filter((document) => document.application_id === application.id);
            const applicationEvents = eventsResult.data?.filter((item) => item.application_id === application.id) ?? [];
            return <article className="admin-card portal-application-card" key={application.id}>
              <div className="admin-record-heading"><div><p className="admin-eyebrow">APPLICATION {application.id.slice(0, 8).toUpperCase()}</p><h3>{application.field_of_study}</h3></div><StatusBadge status={application.status} /></div>
              <div className="portal-application-facts"><span><strong>Destination</strong>{application.destination}</span><span><strong>Level</strong>{application.study_level}</span><span><strong>Intake</strong>{application.intake}</span><span><strong>Submitted</strong>{new Date(application.created_at).toLocaleDateString()}</span></div>
              {application.student_message && <p className="portal-student-message">{application.student_message}</p>}

              <details className="portal-subsection" open={applicationDocuments.length > 0}>
                <summary>Documents ({applicationDocuments.length})</summary>
                <div className="portal-document-list">
                  {applicationDocuments.map((document) => <div className="portal-document-row" key={document.id}>
                    <div><strong>{document.original_name}</strong><small>{document.document_type.replaceAll("_", " ")} · {new Date(document.created_at).toLocaleDateString()}</small>
                      {document.review_note && <small className="portal-review-note">Staff note: {document.review_note}</small>}</div>
                    <StatusBadge status={document.status} />
                    {documentUrls[document.id] && <a className="admin-outline-button" href={documentUrls[document.id]} target="_blank" rel="noreferrer">Open file ↗</a>}
                  </div>)}
                </div>
                <DocumentUpload applicationId={application.id} studentId={userId} />
              </details>

              {applicationEvents.length > 0 && <details className="portal-subsection"><summary>Application updates ({applicationEvents.length})</summary><ul className="portal-timeline">{applicationEvents.map((event) => <li key={event.id}><time>{new Date(event.created_at).toLocaleString()}</time><p>{event.detail}</p></li>)}</ul></details>}

              {application.status === "submitted" && <WithdrawApplicationForm locale={locale} applicationId={application.id} messages={withdrawalMessages[locale]} />}
            </article>;
          })}
        </div>
      </section>
    </div>
  </main>;
}
