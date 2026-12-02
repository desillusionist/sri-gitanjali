/** Where the song data, fonts and images live (under the site's base path). */
export const STORAGE_URL = `${import.meta.env.BASE_URL}manus-storage/`;
const STORAGE = STORAGE_URL;
/** PWA content sources. */
export const SONGS_JSON_URL = STORAGE + "songs_577f33d4.json";
export const RUSSIAN_SECONDARY_TRANSLATIONS_URL = STORAGE + "ru_user_updates_cd7dcc2b.json";
/** Packaged second-language translations, keyed by language code. */
export const SECONDARY_TRANSLATION_PACKAGE_URLS = {
  ru: RUSSIAN_SECONDARY_TRANSLATIONS_URL,
  zh: STORAGE + "secondary-translations-zh.json",
  th: STORAGE + "secondary-translations-th.json",
  // Published translations from kirtan.site (Ukrainian: only the human-made ones). Rebuild with scripts/kirtan-site.
  uk: STORAGE + "secondary-translations-uk.json",
  es: STORAGE + "secondary-translations-es.json",
  pt: STORAGE + "secondary-translations-pt.json",
  lv: STORAGE + "secondary-translations-lv.json",
} as const;

export const brandAssets = {
  // Shown at about 38 px: a 96 px copy (the 1920 px original stays for the app icons).
  mark: STORAGE + "kirtan-guide-peacock-plume-96_09e0a26b.webp",
  // 720 px for phones, 992 px (the original's size, re-encoded) for wider screens.
  libraryHero: STORAGE + "nabadwip-temple02-hero-992_14e93d5b.webp",
  libraryHeroSmall: STORAGE + "nabadwip-temple02-hero-720_14e93d5b.webp",
} as const;
