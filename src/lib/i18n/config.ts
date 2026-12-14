
export const locales = ["en", "fa", "ps"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

export const localeDirections: Record<Locale, "ltr" | "rtl"> = {
  en: "ltr",
  fa: "rtl",
  ps: "rtl",
};

export const localeNames: Record<Locale, string> = {
  en: "English",
  fa: "\u062F\u0631\u06CC",
  ps: "\u067E\u069A\u062A\u0648",
};

export function isLocale(value: string): value is Locale {
  return locales.some((locale) => locale === value);
}

export function getDirection(locale: Locale): "ltr" | "rtl" {
  return localeDirections[locale];
}
