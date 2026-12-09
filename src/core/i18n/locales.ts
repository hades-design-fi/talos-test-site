/**
 * Locale metadata and the Localized<T> helper type.
 * Most sites are Finnish only (site.locales = ['fi']); additional languages are the Zeus add-on.
 * Content translations belong to the project; core UI strings are in ./strings.ts.
 */
import type { LocaleCode } from '../../../site.config'

export type { LocaleCode }

/** A value that exists in every locale the project publishes. */
export type Localized<T = string> = Record<LocaleCode, T>

export const LOCALE_META: Record<LocaleCode, { htmlLang: string; ogLocale: string; label: string }> = {
  fi: { htmlLang: 'fi', ogLocale: 'fi_FI', label: 'Suomi' },
  en: { htmlLang: 'en', ogLocale: 'en_GB', label: 'English' },
}
