export const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "api",
  "admin",
  "mail",
  "smtp",
  "imap",
  "pop",
  "ftp",
  "ns1",
  "ns2",
  "static",
  "assets",
  "cdn",
  "docs",
  "help",
  "support",
  "blog",
  "status",
  "auth",
  "login",
  "signup",
  "public",
  "home",
  "dashboard",
  "_acme-challenge",
  "localhost",
]);

/**
 * Normalizes a display name or email prefix into a valid DNS subdomain label.
 */
export function sanitizeUsername(raw: string | undefined | null): string {
  const cleaned = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");

  const base = cleaned || "user";
  if (RESERVED_SUBDOMAINS.has(base)) {
    return `${base.slice(0, 58)}-user`;
  }
  return base;
}

export function deriveBaseUsername(user: {
  username?: string | null;
  name?: string | null;
  email?: string | null;
}): string {
  if (user.username && user.username.trim()) {
    return sanitizeUsername(user.username);
  }
  if (user.name && user.name.trim()) {
    return sanitizeUsername(user.name);
  }
  const emailPrefix = user.email?.split("@")[0];
  return sanitizeUsername(emailPrefix);
}
