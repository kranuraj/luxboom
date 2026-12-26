export type SiteTheme = "light" | "dark" | "system";

/** The phone's status bar around the site (and the Android app's), the same as the page's background. */
export const BAR = { light: "#ffffff", dark: "#0f1115" } as const;

/** Light, dark or the device's setting, for the whole site from now on. Kept in a cookie for a year. */
export function applyTheme(mode: SiteTheme) {
  document.documentElement.dataset.theme = mode;
  document.cookie = `lb_theme=${mode}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = dark ? BAR.dark : BAR.light;
}
