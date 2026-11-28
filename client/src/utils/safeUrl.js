// Returns a safe http(s) URL for use in href, or null.
// Stops values like "javascript:alert(1)" from becoming clickable links.
export const safeUrl = (value) => {
  if (!value) return null;
  const trimmed = String(value).trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};
