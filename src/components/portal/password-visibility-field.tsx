"use client";

import { useState } from "react";

type PasswordVisibilityFieldProps = {
  id: string;
  name: string;
  label: string;
  autoComplete: string;
  minLength?: number;
};

export function PasswordVisibilityField({ id, name, label, autoComplete, minLength }: PasswordVisibilityFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  const accessibleLabel = label.toLowerCase();

  return (
    <label className="admin-field" htmlFor={id}>
      <span>{label}</span>
      <span className="password-field-control">
        <input
          id={id}
          name={name}
          type={isVisible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={minLength}
        />
        <button
          type="button"
          className="password-visibility-toggle"
          aria-label={`${isVisible ? "Hide" : "Show"} ${accessibleLabel}`}
          aria-pressed={isVisible}
          aria-controls={id}
          onClick={() => setIsVisible((visible) => !visible)}
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            {isVisible ? (
              <>
                <path d="M3 3l18 18" />
                <path d="M10.58 10.58a2 2 0 0 0 2.83 2.83" />
                <path d="M9.88 5.09A10.94 10.94 0 0 1 12 4.9c5.5 0 9 7.1 9 7.1a15.7 15.7 0 0 1-3.06 3.78" />
                <path d="M6.61 6.61C4.04 8.34 3 12 3 12s3.5 7.1 9 7.1a9.9 9.9 0 0 0 4.39-1.12" />
              </>
            ) : (
              <>
                <path d="M2.5 12s3.4-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.4 6.5-9.5 6.5S2.5 12 2.5 12Z" />
                <circle cx="12" cy="12" r="2.7" />
              </>
            )}
          </svg>
        </button>
      </span>
    </label>
  );
}
