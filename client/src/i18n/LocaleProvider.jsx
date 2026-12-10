import { createContext, useContext, useLayoutEffect, useState } from "react";
import hu from "./hu.json";
import en from "./en.json";

const messages = { hu, en };
const languageKey = "techlines.language";
const defaultLocale = { language: "hu", locale: "hu-HU", messages: hu };
const LocaleContext = createContext(null);

function isLanguage(value) {
  return value === "hu" || value === "en";
}

function readLanguage() {
  try {
    const saved = window.localStorage.getItem(languageKey);
    return isLanguage(saved) ? saved : "hu";
  } catch {
    return "hu";
  }
}

export function LocaleProvider({ children }) {
  const [language, setLanguage] = useState(readLanguage);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  function changeLanguage(next) {
    if (!isLanguage(next)) return;
    setLanguage(next);
    try {
      window.localStorage.setItem(languageKey, next);
    } catch {
      // Switching still works for this page if browser storage is unavailable.
    }
  }

  return (
    <LocaleContext.Provider value={{ language, locale: language === "hu" ? "hu-HU" : "en-GB", messages: messages[language], changeLanguage }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext) ?? defaultLocale;
}
