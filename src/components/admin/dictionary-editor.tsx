"use client";

import { useState } from "react";

import { locales, localeNames, type Locale } from "@/lib/i18n/config";
import { saveDictionaryAction } from "@/app/[lang]/admin/actions";
import type { Json } from "@/types/database";

type Props = { locale: Locale; dictionaries: Partial<Record<Locale, Json>>; publishedLocales: Partial<Record<Locale, boolean>> };

function updateValue(root: Json, path: string[], nextValue: string): Json {
  if (!path.length || root === null || Array.isArray(root) || typeof root !== "object") return root;
  const [head, ...tail] = path;
  if (!head) return root;
  return { ...root, [head]: tail.length ? updateValue(root[head] ?? {}, tail, nextValue) : nextValue };
}

function flatten(value: Json, path: string[] = []): Array<{ path: string[]; value: string }> {
  if (typeof value === "string") return [{ path, value }];
  if (value === null || Array.isArray(value) || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => flatten(child ?? null, [...path, key]));
}

export function DictionaryEditor({ locale, dictionaries, publishedLocales }: Props) {
  const firstLocale = locales.find((language) => dictionaries[language]) ?? "en";
  const [targetLocale, setTargetLocale] = useState<Locale>(firstLocale);
  const [allDictionaries, setDictionaries] = useState(dictionaries);
  const activeDictionary = allDictionaries[targetLocale] ?? {};
  const activeSections = activeDictionary && !Array.isArray(activeDictionary) && typeof activeDictionary === "object"
    ? Object.entries(activeDictionary)
    : [];

  function updateSection(section: string, path: string[], value: string) {
    const current = allDictionaries[targetLocale] ?? {};
    if (!current || Array.isArray(current) || typeof current !== "object") return;
    const nextSection = updateValue(current[section] ?? {}, path, value);
    setDictionaries((all) => ({ ...all, [targetLocale]: { ...current, [section]: nextSection } }));
  }

  return (
    <>
      <label className="admin-select-label">
        Editing language
        <select value={targetLocale} onChange={(event) => setTargetLocale(event.target.value as Locale)}>
          {locales.map((language) => <option key={language} value={language}>{localeNames[language]}</option>)}
        </select>
      </label>
      <form action={saveDictionaryAction} key={targetLocale}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="targetLocale" value={targetLocale} />
        <input type="hidden" name="dictionary" value={JSON.stringify(activeDictionary)} readOnly />
        <div className="admin-accordions">
          {activeSections.map(([section, value]) => (
            <details className="admin-accordion" key={section}>
              <summary>{section}</summary>
              <div className="admin-field-grid">
                {flatten(value ?? null)
                  .filter((field) => !(["services", "destinations"].includes(section) && field.path[0] === "items"))
                  .map((field) => {
                  const name = field.path.join(".");
                  const label = name.split(".").map((part) => part.replace(/([A-Z])/g, " $1")).join(" / ");
                  const fieldValue = field.value;
                  const long = fieldValue.length > 100 || fieldValue.includes("\n");
                  return <label className="admin-field" key={name}>
                    <span>{label}</span>
                    {long
                      ? <textarea value={fieldValue} rows={3} onChange={(event) => updateSection(section, field.path, event.target.value)} />
                      : <input value={fieldValue} onChange={(event) => updateSection(section, field.path, event.target.value)} />}
                  </label>;
                  })}
              </div>
            </details>
          ))}
        </div>
        <label className="admin-checkbox"><input type="checkbox" name="is_published" defaultChecked={publishedLocales[targetLocale] ?? true} /> Publish this language</label>
        <button className="admin-button" type="submit">Save translations</button>
      </form>
    </>
  );
}
