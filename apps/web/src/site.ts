// Public build-time branding only. No provider or model credentials here.
export const siteName = import.meta.env.VITE_ISLAND_NAME?.trim() || "心灵家园";
function link(value: string | undefined, official: string) {
  if (value === undefined) return official;
  if (!value.trim()) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    if (
      url.username ||
      url.password ||
      !["http:", "https:"].includes(url.protocol)
    )
      return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
export const siteHome = link(
  import.meta.env.VITE_ISLAND_HOME_URL,
  "https://joyhouse.chat/",
);
export const siteUpdates = link(
  import.meta.env.VITE_ISLAND_UPDATES_URL,
  "https://joyhouse.chat/updates.html",
);
