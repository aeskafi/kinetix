import React, { createContext, useContext, useEffect } from 'react';
import type { UiLanguage } from '../types/ipc';
import { en } from './en';
import { fa } from './fa';
import { tr } from './tr';

const DICTS: Record<UiLanguage, Record<string, any>> = { en, fa, tr };

export function applyLanguageDirection(lang: UiLanguage): void {
  const root = document.documentElement;
  const isRtl = lang === 'fa';
  root.dir = isRtl ? 'rtl' : 'ltr';
  root.lang = lang;
  root.classList.toggle('rtl-ui', isRtl);
}

function getNestedValue(obj: Record<string, any>, key: string): string | undefined {
  const parts = key.split('.');
  let cur: any = obj;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = cur[p];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

export function translate(
  lang: UiLanguage,
  key: string,
  vars?: Record<string, string | number>
): string {
  const raw =
    getNestedValue(DICTS[lang] || en, key) ??
    getNestedValue(en, key) ??
    key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, name) =>
    vars[name] !== undefined ? String(vars[name]) : `{${name}}`
  );
}

interface I18nContextValue {
  lang: UiLanguage;
  isRtl: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  isRtl: false,
  t: (key, vars) => translate('en', key, vars),
});

export const I18nProvider: React.FC<{
  lang: UiLanguage;
  children: React.ReactNode;
}> = ({ lang, children }) => {
  useEffect(() => {
    applyLanguageDirection(lang);
  }, [lang]);

  const value: I18nContextValue = {
    lang,
    isRtl: lang === 'fa',
    t: (key, vars) => translate(lang, key, vars),
  };

  return React.createElement(I18nContext.Provider, { value }, children);
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
