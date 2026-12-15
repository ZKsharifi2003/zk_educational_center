import en from "@/dictionaries/en.json";
import fa from "@/dictionaries/fa.json";
import ps from "@/dictionaries/ps.json";

import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import type { Locale } from "./config";

export type Dictionary = typeof en;

const localDictionaries: Record<Locale, Dictionary> = { en, fa, ps };

type ServiceTranslation = { title: string; description: string };
type DestinationTranslation = { name: string; detail: string; code: string };
function translationsFor<T>(translations: Json, locale: Locale): T | undefined {
  if (!translations || Array.isArray(translations) || typeof translations !== "object") return;
  const translation = translations[locale];
  if (!translation || Array.isArray(translation) || typeof translation !== "object") return;
  return translation as unknown as T;
}

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await createSupabaseServerClient()
        .from("site_translations")
        .select("dictionary")
        .eq("locale", locale)
        .maybeSingle();

      if (!error && data?.dictionary) return data.dictionary as unknown as Dictionary;
    } catch {
      // Keep the site usable with its bundled translations while the database is unavailable.
    }
  }

  return localDictionaries[locale];
}

export async function getServices(locale: Locale, dictionary: Dictionary) {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await createSupabaseServerClient()
        .from("services")
        .select("slug, translations")
        .eq("is_published", true)
        .order("sort_order");

      if (!error && data?.length) {
        return data.flatMap((service) => {
          const translation = translationsFor<ServiceTranslation>(service.translations, locale);
          return translation ? [{ slug: service.slug, ...translation }] : [];
        });
      }
    } catch {
      // Fall back to the bundled content if Supabase is unavailable.
    }
  }

  return Object.entries(dictionary.services.items).map(([slug, item]) => ({ slug, ...item }));
}

export async function getDestinations(locale: Locale, dictionary: Dictionary) {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await createSupabaseServerClient()
        .from("destinations")
        .select("slug, country_code, translations")
        .eq("is_published", true)
        .order("sort_order");

      if (!error && data?.length) {
        return data.flatMap((destination) => {
          const translation = translationsFor<Omit<DestinationTranslation, "code">>(destination.translations, locale);
          return translation
            ? [{ slug: destination.slug, ...translation, code: destination.country_code }]
            : [];
        });
      }
    } catch {
      // Fall back to the bundled content if Supabase is unavailable.
    }
  }

  return Object.entries(dictionary.destinations.items).map(([slug, item]) => ({ slug, ...item }));
}

export async function getContactDetails(locale: Locale) {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await createSupabaseServerClient()
      .from("contact_details")
      .select("phone, email, whatsapp, address")
      .eq("id", 1)
      .eq("is_published", true)
      .maybeSingle();

    if (error || !data) return null;
    const address = data.address && !Array.isArray(data.address) && typeof data.address === "object"
      ? data.address[locale]
      : undefined;

    return { ...data, address: typeof address === "string" ? address : null };
  } catch {
    return null;
  }
}
