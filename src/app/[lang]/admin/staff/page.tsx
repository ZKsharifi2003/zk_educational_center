import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { isLocale, type Locale } from "@/lib/i18n/config";
import { createSupabaseAuthServerClient, getStaffMember } from "@/lib/supabase/auth-server";

import { removeStaffRoleAction, saveStaffRoleAction, signOutAction } from "../actions";

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
};

export default function StaffManagementPage(props: Props) {
  return <Suspense fallback={<main className="admin-page"><div className="admin-content">Loading staff accounts…</div></main>}><StaffManagementContent {...props} /></Suspense>;
}

async function StaffManagementContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { saved, error } = await searchParams;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const actor = await getStaffMember();
  if (!actor) redirect(`/${locale}/admin/login`);
  if (actor.role !== "admin") redirect(`/${locale}/admin?error=forbidden`);

  const supabase = await createSupabaseAuthServerClient();
  const { data: members, error: membersError } = await supabase
    .from("staff_members")
    .select("user_id, role, created_at")
    .order("created_at", { ascending: true });
  const memberIds = (members ?? []).map((member) => member.user_id);
  const { data: profiles } = memberIds.length
    ? await supabase.from("profiles").select("user_id, email").in("user_id", memberIds)
    : { data: [] };
  const emails = Object.fromEntries((profiles ?? []).map((profile) => [profile.user_id, profile.email]));

  return <main className="admin-page">
    <header className="admin-header">
      <a className="admin-brand" href={`/${locale}/admin`}><span className="brand-logo">ZK</span><span><strong>ZK Educational Complex</strong><small>Staff access management</small></span></a>
      <div className="admin-user-actions"><a className="admin-outline-button" href={`/${locale}/admin`}>Content manager</a><a className="admin-outline-button" href={`/${locale}/admin/applications`}>Applications</a><form action={signOutAction}><input type="hidden" name="locale" value={locale} /><button className="admin-link-button">Sign out</button></form></div>
    </header>
    <div className="admin-content">
      <div className="admin-title-row"><div><p className="admin-eyebrow">ADMINISTRATION</p><h1>Staff accounts</h1><p>Grant or remove website staff access and assign roles.</p></div></div>
      {saved && <p className="admin-success" role="status">Staff access was updated.</p>}
      {error === "account" && <p className="admin-alert" role="alert">No profile matched that email. Create or invite the account in Supabase Authentication first, or enter its user ID.</p>}
      {error === "self" && <p className="admin-alert" role="alert">You cannot change or remove your own administrator access.</p>}
      {error && error !== "account" && error !== "self" && <p className="admin-alert" role="alert">Staff access could not be updated. Check the email and role, then try again.</p>}
      {membersError && <p className="admin-alert" role="alert">Staff accounts are unavailable. Apply the staff permissions migration first.</p>}

      <section className="admin-section">
        <div className="admin-section-heading"><div><h2>Add or change staff role</h2><p>Accounts must already exist in Supabase Authentication. Their profile email is used to locate the account.</p></div></div>
        <form action={saveStaffRoleAction} className="admin-card">
          <input type="hidden" name="locale" value={locale} />
          <div className="admin-inline-fields">
            <label className="admin-field"><span>Account email or Auth user ID</span><input name="account" type="text" autoComplete="off" maxLength={254} required /></label>
            <label className="admin-field"><span>Staff role</span><select name="role" defaultValue="editor"><option value="editor">Editor — public website content</option><option value="admin">Admin — all staff and student workflows</option></select></label>
          </div>
          <button className="admin-button" type="submit">Save staff access</button>
        </form>
      </section>

      <section className="admin-section">
        <div className="admin-section-heading"><div><h2>Current staff</h2><p>Removing access does not delete the Supabase Auth account.</p></div></div>
        {membersError ? null : (members ?? []).length === 0
          ? <div className="admin-card"><p>No staff accounts are assigned.</p></div>
          : <div className="admin-record-list">{(members ?? []).map((member) => <article className="admin-card" key={member.user_id}>
            <div className="admin-record-heading"><div><h3>{emails[member.user_id] ?? "Email unavailable"}</h3><p className="staff-user-id">{member.user_id}</p></div><span>{member.role === "admin" ? "Administrator" : "Content editor"}</span></div>
            {member.user_id === actor.user_id
              ? <p className="admin-success">Your administrator access is protected from self-removal here.</p>
              : <form action={removeStaffRoleAction}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="user_id" value={member.user_id} />
                <button className="admin-outline-button" type="submit">Remove staff access</button>
              </form>}
          </article>)}</div>}
      </section>
    </div>
  </main>;
}
