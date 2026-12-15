import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnvConfig(root);
const locales = ["en", "fa", "ps"];
const dictionaries = Object.fromEntries(
  locales.map((locale) => [
    locale,
    JSON.parse(fs.readFileSync(path.join(root, "src", "dictionaries", `${locale}.json`), "utf8")),
  ]),
);

function slugify(key) {
  return key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY before seeding content.");
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const translationRows = locales.map((locale) => ({
    locale,
    dictionary: dictionaries[locale],
    is_published: true,
  }));
  const { error: translationsError } = await supabase
    .from("site_translations")
    .upsert(translationRows, { onConflict: "locale" });
  if (translationsError) throw translationsError;

  const serviceSlugs = Object.keys(dictionaries.en.services.items);
  const serviceRows = serviceSlugs.map((key, index) => ({
    slug: slugify(key),
    sort_order: index + 1,
    is_published: true,
    translations: Object.fromEntries(locales.map((locale) => [locale, dictionaries[locale].services.items[key]])),
  }));
  const { error: servicesError } = await supabase
    .from("services")
    .upsert(serviceRows, { onConflict: "slug" });
  if (servicesError) throw servicesError;

  const destinationSlugs = Object.keys(dictionaries.en.destinations.items);
  const destinationRows = destinationSlugs.map((key, index) => ({
    slug: slugify(key),
    country_code: dictionaries.en.destinations.items[key].code,
    sort_order: index + 1,
    is_published: true,
    translations: Object.fromEntries(locales.map((locale) => {
      const { name, detail } = dictionaries[locale].destinations.items[key];
      return [locale, { name, detail }];
    })),
  }));
  const { error: destinationsError } = await supabase
    .from("destinations")
    .upsert(destinationRows, { onConflict: "slug" });
  if (destinationsError) throw destinationsError;

  console.log("Seeded localized site content, services, and destinations.");
}

main().catch((error) => {
  console.error("Content seeding failed:", error.message);
  process.exitCode = 1;
});
