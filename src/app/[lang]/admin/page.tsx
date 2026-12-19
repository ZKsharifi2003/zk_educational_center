import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { DictionaryEditor } from "@/components/admin/dictionary-editor";
import { locales, localeNames, isLocale, type Locale } from "@/lib/i18n/config";
import { createSupabaseAuthServerClient, getStaffMember } from "@/lib/supabase/auth-server";
import type { Json } from "@/types/database";

import {
  saveContactAction,
  saveDestinationAction,
  saveServiceAction,
  signOutAction,
  updateEnquiryAction,
} from "./actions";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ saved?: string; error?: string }> };

function fieldValue(translations: Json, locale: Locale, field: string) {
  if (!translations || Array.isArray(translations) || typeof translations !== "object") return "";
  const language = translations[locale];
  if (!language || Array.isArray(language) || typeof language !== "object") return "";
  const value = language[field];
  return typeof value === "string" ? value : "";
}

function addressValue(address: Json, locale: Locale) {
  if (!address || Array.isArray(address) || typeof address !== "object") return "";
  const value = address[locale];
  return typeof value === "string" ? value : "";
}

function LocalizedInputs({
  translations,
  fields,
}: {
  translations: Json;
  fields: Array<{ key: string; label: string; multiline?: boolean }>;
}) {
  return <div className="admin-locale-grid">
    {locales.map((language) => <fieldset className="admin-locale-panel" key={language}>
      <legend>{localeNames[language]}</legend>
      {fields.map((field) => <label className="admin-field" key={field.key}>
        <span>{field.label}</span>
        {field.multiline
          ? <textarea name={`${language}.${field.key}`} defaultValue={fieldValue(translations, language, field.key)} rows={3} />
          : <input name={`${language}.${field.key}`} defaultValue={fieldValue(translations, language, field.key)} />}
      </label>)}
    </fieldset>)}
  </div>;
}

function SaveBar({ locale, published = true }: { locale: Locale; published?: boolean }) {
  return <div className="admin-save-bar">
    <label className="admin-checkbox"><input type="checkbox" name="is_published" defaultChecked={published} /> Published</label>
    <button className="admin-button" type="submit">Save changes</button>
    <input type="hidden" name="locale" value={locale} />
  </div>;
}

export default function StaffDashboard(props: Props) {
  return <Suspense fallback={<main className="admin-page"><div className="admin-content">Loading content manager…</div></main>}><StaffDashboardContent {...props} /></Suspense>;
}

async function StaffDashboardContent({ params, searchParams }: Props) {
  const { lang } = await params;
  const { saved, error: errorCode } = await searchParams;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const staff = await getStaffMember();
  if (!staff) redirect(`/${locale}/admin/login`);

  const supabase = await createSupabaseAuthServerClient();
  const [dictionaryResult, servicesResult, destinationsResult, contactResult] = await Promise.all([
    supabase.from("site_translations").select("locale, dictionary, is_published").order("locale"),
    supabase.from("services").select("slug, sort_order, translations, is_published").order("sort_order"),
    supabase.from("destinations").select("slug, country_code, sort_order, translations, is_published").order("sort_order"),
    supabase.from("contact_details").select("phone, email, whatsapp, address, is_published").eq("id", 1).maybeSingle(),
  ]);
  const enquiriesResult = staff.role === "admin"
    ? await supabase.from("enquiries").select("id, name, email, phone, message, locale, status, created_at").order("created_at", { ascending: false }).limit(100)
    : null;

  const dictionaries = Object.fromEntries((dictionaryResult.data ?? []).map((row) => [row.locale, row.dictionary])) as Partial<Record<Locale, Json>>;
  const publishedLocales = Object.fromEntries((dictionaryResult.data ?? []).map((row) => [row.locale, row.is_published])) as Partial<Record<Locale, boolean>>;
  const contact = contactResult.data;

  return (
    <main className="admin-page">
      <header className="admin-header">
        <a className="admin-brand" href={`/${locale}`}><span className="brand-logo">ZK</span><span><strong>ZK Educational Complex</strong><small>Website content manager</small></span></a>
        <div className="admin-user-actions">
          <span>{staff.role === "admin" ? "Administrator" : "Content editor"}</span>
          {staff.role === "admin" && <>
            <a className="admin-outline-button" href={`/${locale}/admin/applications`}>Review applications</a>
            <a className="admin-outline-button" href={`/${locale}/admin/staff`}>Staff accounts</a>
          </>}
          <form action={signOutAction}><input type="hidden" name="locale" value={locale} /><button className="admin-link-button">Sign out</button></form>
        </div>
      </header>

      <div className="admin-content">
        <div className="admin-title-row"><div><p className="admin-eyebrow">CONTENT MANAGEMENT</p><h1>Website content</h1><p>Changes publish to the public site when the record is marked as published.</p></div><a className="admin-outline-button" href={`/${locale}`} target="_blank">View website ↗</a></div>
        {saved && <p className="admin-success" role="status">Your changes have been saved.</p>}
        {errorCode && errorCode !== "forbidden" && <p className="admin-alert" role="alert">The change could not be saved. Check the fields and try again.</p>}
        {errorCode === "forbidden" && <p className="admin-alert" role="alert">This staff account does not have administrator access.</p>}

        <section className="admin-section" id="translations">
          <div className="admin-section-heading"><div><h2>Website translations</h2><p>Edit visible text for each language, grouped by page section.</p></div></div>
          <div className="admin-card">
            {dictionaryResult.error
              ? <p className="admin-alert">Could not load translations: {dictionaryResult.error.message}</p>
              : <DictionaryEditor locale={locale} dictionaries={dictionaries} publishedLocales={publishedLocales} />}
          </div>
        </section>

        <section className="admin-section" id="services">
          <div className="admin-section-heading"><div><h2>Services</h2><p>Manage service titles and descriptions in all three languages.</p></div></div>
          {servicesResult.error && <p className="admin-alert">Could not load services: {servicesResult.error.message}</p>}
          <div className="admin-record-list">
            {(servicesResult.data ?? []).map((service) => <form action={saveServiceAction} className="admin-card" key={service.slug}>
              <div className="admin-record-heading"><h3>{service.slug}</h3><span>Service</span></div>
              <div className="admin-inline-fields">
                <label className="admin-field"><span>Record key</span><input name="slug" defaultValue={service.slug} required pattern="[a-z0-9-]+" readOnly /></label>
                <label className="admin-field admin-order"><span>Display order</span><input name="sort_order" type="number" defaultValue={service.sort_order} /></label>
              </div>
              <LocalizedInputs translations={service.translations} fields={[{ key: "title", label: "Title" }, { key: "description", label: "Description", multiline: true }]} />
              <SaveBar locale={locale} published={service.is_published} />
            </form>)}
            <details className="admin-card admin-add-record"><summary>Add a service</summary>
              <form action={saveServiceAction}>
                <div className="admin-inline-fields"><label className="admin-field"><span>Record key</span><input name="slug" placeholder="student-support" required pattern="[a-z0-9-]+" /></label><label className="admin-field admin-order"><span>Display order</span><input name="sort_order" type="number" defaultValue={0} /></label></div>
                <LocalizedInputs translations={{}} fields={[{ key: "title", label: "Title" }, { key: "description", label: "Description", multiline: true }]} />
                <SaveBar locale={locale} published={false} />
              </form>
            </details>
          </div>
        </section>

        <section className="admin-section" id="destinations">
          <div className="admin-section-heading"><div><h2>Study destinations</h2><p>Manage destination names and descriptions across languages.</p></div></div>
          {destinationsResult.error && <p className="admin-alert">Could not load destinations: {destinationsResult.error.message}</p>}
          <div className="admin-record-list">
            {(destinationsResult.data ?? []).map((destination) => <form action={saveDestinationAction} className="admin-card" key={destination.slug}>
              <div className="admin-record-heading"><h3>{fieldValue(destination.translations, locale, "name") || destination.slug}</h3><span>{destination.country_code}</span></div>
              <div className="admin-inline-fields"><label className="admin-field"><span>Record key</span><input name="slug" defaultValue={destination.slug} required pattern="[a-z0-9-]+" readOnly /></label><label className="admin-field"><span>Country code</span><input name="country_code" defaultValue={destination.country_code} required pattern="[A-Za-z]{2}" maxLength={2} /></label><label className="admin-field admin-order"><span>Display order</span><input name="sort_order" type="number" defaultValue={destination.sort_order} /></label></div>
              <LocalizedInputs translations={destination.translations} fields={[{ key: "name", label: "Destination name" }, { key: "detail", label: "Description", multiline: true }]} />
              <SaveBar locale={locale} published={destination.is_published} />
            </form>)}
            <details className="admin-card admin-add-record"><summary>Add a destination</summary>
              <form action={saveDestinationAction}>
                <div className="admin-inline-fields"><label className="admin-field"><span>Record key</span><input name="slug" placeholder="canada" required pattern="[a-z0-9-]+" /></label><label className="admin-field"><span>Country code</span><input name="country_code" placeholder="CA" required pattern="[A-Za-z]{2}" maxLength={2} /></label><label className="admin-field admin-order"><span>Display order</span><input name="sort_order" type="number" defaultValue={0} /></label></div>
                <LocalizedInputs translations={{}} fields={[{ key: "name", label: "Destination name" }, { key: "detail", label: "Description", multiline: true }]} />
                <SaveBar locale={locale} published={false} />
              </form>
            </details>
          </div>
        </section>

        <section className="admin-section" id="contact">
          <div className="admin-section-heading"><div><h2>Contact details</h2><p>Set the contact information displayed on the website.</p></div></div>
          {contactResult.error && <p className="admin-alert">Could not load contact details: {contactResult.error.message}</p>}
          <form action={saveContactAction} className="admin-card">
            <div className="admin-inline-fields">
              <label className="admin-field"><span>Phone</span><input name="phone" type="tel" defaultValue={contact?.phone ?? ""} /></label>
              <label className="admin-field"><span>Email</span><input name="email" type="email" defaultValue={contact?.email ?? ""} /></label>
              <label className="admin-field"><span>WhatsApp number</span><input name="whatsapp" type="tel" defaultValue={contact?.whatsapp ?? ""} /></label>
            </div>
            <fieldset className="admin-locale-panel"><legend>Address by language</legend><div className="admin-locale-grid">{locales.map((language) => <label className="admin-field" key={language}><span>{localeNames[language]}</span><textarea name={`${language}.address`} defaultValue={addressValue(contact?.address ?? {}, language)} rows={2} /></label>)}</div></fieldset>
            <SaveBar locale={locale} published={contact?.is_published ?? false} />
          </form>
        </section>

        {staff.role === "admin" && <section className="admin-section" id="enquiries">
          <div className="admin-section-heading"><div><h2>Enquiries</h2><p>Latest 100 website enquiries. Contact the sender using the email or phone provided.</p></div></div>
          {enquiriesResult?.error && <p className="admin-alert">Could not load enquiries: {enquiriesResult.error.message}</p>}
          {(enquiriesResult?.data ?? []).length === 0 && <div className="admin-card"><p>No enquiries yet.</p></div>}
          <div className="admin-record-list">{(enquiriesResult?.data ?? []).map((enquiry) => <article className="admin-card admin-enquiry" key={enquiry.id}>
            <div className="admin-record-heading"><h3>{enquiry.name}</h3><span>{new Date(enquiry.created_at).toLocaleString()}</span></div>
            <p><a href={`mailto:${enquiry.email}`}>{enquiry.email}</a>{enquiry.phone && <> · <a href={`tel:${enquiry.phone}`}>{enquiry.phone}</a></>}</p>
            <details><summary>Read enquiry</summary><p className="admin-enquiry-message">{enquiry.message}</p></details>
            <form action={updateEnquiryAction} className="admin-enquiry-status"><input type="hidden" name="id" value={enquiry.id} /><input type="hidden" name="locale" value={locale} /><label className="admin-field"><span>Status</span><select name="status" defaultValue={enquiry.status}><option value="new">New</option><option value="in_progress">In progress</option><option value="closed">Closed</option></select></label><button className="admin-button" type="submit">Update status</button></form>
          </article>)}</div>
        </section>}
      </div>
    </main>
  );
}
