"use client";

import { useState, type FormEvent } from "react";

import type { Locale } from "@/lib/i18n/config";

type EnquiryCopy = {
  formTitle: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  submit: string;
  sending: string;
  success: string;
  error: string;
};

export function EnquiryForm({ locale, copy }: { locale: Locale; copy: EnquiryCopy }) {
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");

    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          email: formData.get("email"),
          phone: formData.get("phone"),
          message: formData.get("message"),
          locale,
          company: formData.get("company"),
        }),
      });

      if (response.ok) {
        form.reset();
        setState("success");
      } else {
        setState("error");
      }
    } catch {
      setState("error");
    }
  }

  return (
    <form className="enquiry-form" onSubmit={handleSubmit}>
      <h3>{copy.formTitle}</h3>
      <label>
        {copy.name}
        <input name="name" autoComplete="name" required minLength={2} maxLength={120} />
      </label>
      <label>
        {copy.email}
        <input name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      <label>
        {copy.phone}
        <input name="phone" type="tel" autoComplete="tel" maxLength={40} />
      </label>
      <label>
        {copy.message}
        <textarea name="message" required minLength={10} maxLength={5000} rows={4} />
      </label>
      <label className="enquiry-honeypot" aria-hidden="true" tabIndex={-1}>
        Company
        <input name="company" tabIndex={-1} autoComplete="off" />
      </label>
      <button type="submit" className="cta-button" disabled={state === "sending"}>
        {state === "sending" ? copy.sending : copy.submit}
      </button>
      {state === "success" && <p role="status">{copy.success}</p>}
      {state === "error" && <p role="alert">{copy.error}</p>}
    </form>
  );
}
