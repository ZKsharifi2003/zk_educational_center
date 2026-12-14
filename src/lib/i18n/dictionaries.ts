
import en from "@/dictionaries/en.json";
import fa from "@/dictionaries/fa.json";
import ps from "@/dictionaries/ps.json";

import type { Locale } from "./config";

type Dictionary = typeof en;

const dictionaries: Record<Locale, Dictionary> = {
  en,
  fa,
  ps,
};

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
