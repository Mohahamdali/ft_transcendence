"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import en from "@/translations/en.json";
import fr from "@/translations/fr.json";
import ar from "@/translations/ar.json";

export type Locale = "fr" | "en" | "ar";
type MessageDictionary = Record<string, string>;

const dictionaries: Record<Locale, MessageDictionary> = {
  fr,
  en,
  ar,
};

const localeDirection: Record<Locale, "ltr" | "rtl"> = {
  fr: "ltr",
  en: "ltr",
  ar: "rtl",
};

type I18nContextValue = {
  locale: Locale;
  direction: "ltr" | "rtl";
  setLocale: (locale: Locale) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);
const STORAGE_KEY = "connecta-language";

function isLocale(value: string | null): value is Locale {
  return value === "fr" || value === "en" || value === "ar";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    try {
      const savedLocale = window.localStorage.getItem(STORAGE_KEY);
      if (isLocale(savedLocale)) setLocaleState(savedLocale);
    } catch (error) {
      console.error("Could not read the saved language preference.", error);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = localeDirection[locale];
    document.cookie = `django_language=${locale}; path=/; max-age=31536000; SameSite=Lax; Secure`;
  }, [locale]);

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLocale);
    } catch (error) {
      console.error("Could not save the language preference.", error);
    }
  }, []);

  const t = useCallback(
    (key: string, values?: Record<string, string | number>) => {
      // "{count} members" may have a singular text under "<key>_one".
      const singular = values?.count === 1 ? dictionaries[locale][`${key}_one`] : undefined;
      let message =
        singular ?? dictionaries[locale][key] ?? dictionaries.en[key] ?? key;
      if (values) {
        for (const [name, value] of Object.entries(values)) {
          message = message.replaceAll(`{${name}}`, String(value));
        }
      }
      return message;
    },
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      direction: localeDirection[locale],
      setLocale,
      t,
    }),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
