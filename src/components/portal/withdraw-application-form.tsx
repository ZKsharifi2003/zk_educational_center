"use client";

import { useRef, useState, type FormEvent } from "react";

import { withdrawApplicationAction } from "@/app/[lang]/portal/actions";
import type { Locale } from "@/lib/i18n/config";

type Props = {
  locale: Locale;
  applicationId: string;
  messages: {
    confirmation: string;
    button: string;
    pending: string;
  };
};

export function WithdrawApplicationForm({ locale, applicationId, messages }: Props) {
  const submitting = useRef(false);
  const [isPending, setIsPending] = useState(false);

  function confirmWithdrawal(event: FormEvent<HTMLFormElement>) {
    if (submitting.current) {
      event.preventDefault();
      return;
    }
    if (!window.confirm(messages.confirmation)) {
      event.preventDefault();
      return;
    }
    submitting.current = true;
    setIsPending(true);
  }

  return (
    <form action={withdrawApplicationAction} onSubmit={confirmWithdrawal} className="portal-withdraw-form">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="application_id" value={applicationId} />
      <button className="admin-link-button" type="submit" disabled={isPending}>
        {isPending ? messages.pending : messages.button}
      </button>
    </form>
  );
}
