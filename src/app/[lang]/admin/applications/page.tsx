import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { isLocale, type Locale } from "@/lib/i18n/config";
import { createSupabaseAuthServerClient, getStaffMember } from "@/lib/supabase/auth-server";

import { reviewApplicationAction, reviewDocumentAction, signOutAction } from "../actions";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ saved?: string; error?: string }> };

const applicationStatuses = ["submitted", "under_review", "needs_documents", "accepted", "rejected", "withdrawn"];

export default function StaffApplicationsPage(props: Props) {
  return <Suspense fallback={<main className="admin-page"><div className="admin-content">Loading applications…</div></main>}><StaffApplicationsContent {...props} /></Suspense>;
}

async function StaffApplicationsContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { saved, error } = await searchParams;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const staff = await getStaffMember();
  if (!staff) redirect(`/${locale}/admin/login`);
  if (staff.role !== "admin") redirect(`/${locale}/admin?error=forbidden`);

  const supabase = await createSupabaseAuthServerClient();
  const { data: applications, error: applicationsError } = await supabase
    .from("student_applications")
    .select("id, student_id, destination, study_level, field_of_study, intake, student_message, status, created_at, updated_at")
    .order("created_at", { ascending: false });
  const applicationIds = applications?.map((application) => application.id) ?? [];
  const studentIds = [...new Set(applications?.map((application) => application.student_id) ?? [])];
  const [profilesResult, documentsResult, eventsResult] = applicationIds.length
    ? await Promise.all([
      supabase.from("profiles").select("user_id, email, first_name, last_name, phone, country, education_level").in("user_id", studentIds),
      supabase.from("application_documents").select("id, application_id, storage_path, original_name, mime_type, size_bytes, document_type, status, review_note, created_at").in("application_id", applicationIds).order("created_at", { ascending: false }),
      supabase.from("application_events").select("id, application_id, detail, is_internal, created_at").in("application_id", applicationIds).order("created_at", { ascending: false }),
    ])
    : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  const profiles = Object.fromEntries((profilesResult.data ?? []).map((profile) => [profile.user_id, profile]));
  const documents = documentsResult.data ?? [];
  const signedUrls = await Promise.all(documents.map(async (document) => {
    const { data } = await supabase.storage.from("student-documents").createSignedUrl(document.storage_path, 120);
    return [document.id, data?.signedUrl ?? ""] as const;
  }));
  const downloadUrls = Object.fromEntries(signedUrls);

  return <main className="admin-page">
    <header className="admin-header">
      <a className="admin-brand" href={`/${locale}/admin`}><span className="brand-logo">ZK</span><span><strong>ZK Educational Complex</strong><small>Admissions workflow</small></span></a>
      <div className="admin-user-actions"><a className="admin-outline-button" href={`/${locale}/admin`}>Content manager</a><form action={signOutAction}><input type="hidden" name="locale" value={locale} /><button className="admin-link-button">Sign out</button></form></div>
    </header>
    <div className="admin-content">
      <div className="admin-title-row"><div><p className="admin-eyebrow">STAFF WORKSPACE</p><h1>Applications</h1><p>Review student applications, documents, and follow-up notes.</p></div><span className="admin-outline-button">{applications?.length ?? 0} total</span></div>
      {saved && <p className="admin-success" role="status">Your update has been saved.</p>}
      {error && <p className="admin-alert" role="alert">We could not save that update. Please review and try again.</p>}
      {applicationsError && <p className="admin-alert" role="alert">Application data is unavailable. Apply the student portal migration first.</p>}
      {!applicationsError && (applications ?? []).length === 0 && <div className="admin-card"><p>No student applications yet.</p></div>}

      <div className="admin-record-list">
        {(applications ?? []).map((application) => {
          const profile = profiles[application.student_id];
          const appDocuments = documents.filter((document) => document.application_id === application.id);
          const appEvents = eventsResult.data?.filter((event) => event.application_id === application.id) ?? [];
          return <article className="admin-card staff-application-card" key={application.id}>
            <div className="admin-record-heading"><div><p className="admin-eyebrow">{application.id.slice(0, 8).toUpperCase()} · {new Date(application.created_at).toLocaleString()}</p><h2>{profile ? `${profile.first_name} ${profile.last_name}` : "Student"}</h2><p>{profile?.email}{profile?.phone ? ` · ${profile.phone}` : ""}</p></div><span className={`portal-status portal-status-${application.status.replaceAll("_", "-")}`}>{application.status.replaceAll("_", " ")}</span></div>
            <div className="portal-application-facts"><span><strong>Destination</strong>{application.destination}</span><span><strong>Study level</strong>{application.study_level}</span><span><strong>Field</strong>{application.field_of_study}</span><span><strong>Intake</strong>{application.intake}</span><span><strong>Country</strong>{profile?.country || "Not provided"}</span><span><strong>Education</strong>{profile?.education_level || "Not provided"}</span></div>
            {application.student_message && <p className="portal-student-message"><strong>Student message</strong><br />{application.student_message}</p>}

            <details className="portal-subsection" open={appDocuments.length > 0}>
              <summary>Documents ({appDocuments.length})</summary>
              <div className="portal-document-list">{appDocuments.map((document) => <div className="staff-document-row" key={document.id}>
                <div><strong>{document.original_name}</strong><small>{document.document_type.replaceAll("_", " ")} · {(document.size_bytes / (1024 * 1024)).toFixed(1)} MB · {document.mime_type}</small>
                  {document.review_note && <small className="portal-review-note">Review note: {document.review_note}</small>}</div>
                {downloadUrls[document.id] && <a className="admin-outline-button" href={downloadUrls[document.id]} target="_blank" rel="noreferrer">Open private file ↗</a>}
                <form action={reviewDocumentAction} className="staff-document-review">
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="document_id" value={document.id} />
                  <label className="admin-field"><span>Review status</span><select name="status" defaultValue={document.status}><option value="received">Received</option><option value="approved">Approved</option><option value="rejected">Needs replacement</option></select></label>
                  <label className="admin-field"><span>Student facing note</span><input name="review_note" defaultValue={document.review_note} maxLength={2000} /></label>
                  <button className="admin-button">Save review</button>
                </form>
              </div>)}</div>
            </details>

            {appEvents.length > 0 && <details className="portal-subsection"><summary>Activity and notes ({appEvents.length})</summary><ul className="portal-timeline">{appEvents.map((event) => <li key={event.id}><time>{new Date(event.created_at).toLocaleString()}{event.is_internal ? " · Staff only" : " · Student visible"}</time><p>{event.detail}</p></li>)}</ul></details>}

            <form action={reviewApplicationAction} className="staff-review-form">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="application_id" value={application.id} />
              <label className="admin-field"><span>Application status</span><select name="status" defaultValue={application.status}>{applicationStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
              <label className="admin-field"><span>Add a note or student follow-up</span><textarea name="note" rows={3} maxLength={3000} placeholder="Use a staff only note, or uncheck the box to send a follow-up visible to the student." /></label>
              <label className="admin-checkbox"><input type="checkbox" name="is_internal" defaultChecked /> Keep note staff only</label>
              <button className="admin-button">Save application update</button>
            </form>
          </article>;
        })}
      </div>
    </div>
  </main>;
}
