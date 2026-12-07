import { sanitizeUsername } from "./username";

export const ROOT_DOMAIN =
  process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase() || "oraizive.com";

export type HostKind =
  | { type: "apex"; hostname: string; baseDomain: string; port: string }
  | { type: "app"; hostname: string; baseDomain: string; port: string }
  | {
      type: "user";
      hostname: string;
      baseDomain: string;
      port: string;
      username: string;
    };

function splitHostAndPort(hostHeader: string | null | undefined): {
  hostname: string;
  port: string;
} {
  const raw = (hostHeader ?? "").trim().toLowerCase();
  if (!raw) return { hostname: "", port: "" };

  const colonIndex = raw.lastIndexOf(":");
  if (colonIndex > -1 && !raw.includes("]")) {
    return {
      hostname: raw.slice(0, colonIndex),
      port: raw.slice(colonIndex + 1),
    };
  }
  return { hostname: raw, port: "" };
}

/**
 * Classifies an incoming Host header into apex (landing), app (dashboard/auth),
 * or user (<username>.oraizive.com / <username>.localhost) subdomain.
 */
export function parseHost(hostHeader: string | null | undefined): HostKind {
  const { hostname, port } = splitHostAndPort(hostHeader);

  if (!hostname || hostname === "127.0.0.1" || hostname.endsWith(".vercel.app")) {
    return {
      type: "apex",
      hostname,
      baseDomain: hostname || ROOT_DOMAIN,
      port,
    };
  }

  for (const base of [ROOT_DOMAIN, "localhost", "lvh.me"]) {
    if (hostname === base || hostname === `www.${base}`) {
      return { type: "apex", hostname, baseDomain: base, port };
    }
    if (hostname === `app.${base}`) {
      return { type: "app", hostname, baseDomain: base, port };
    }
    const suffix = `.${base}`;
    if (hostname.endsWith(suffix)) {
      const sub = hostname.slice(0, -suffix.length);
      if (sub && !sub.includes(".")) {
        return {
          type: "user",
          hostname,
          baseDomain: base,
          port,
          username: sanitizeUsername(sub),
        };
      }
    }
  }

  return { type: "apex", hostname, baseDomain: ROOT_DOMAIN, port };
}

export function isAppHost(hostHeader: string | null | undefined): boolean {
  return parseHost(hostHeader).type === "app";
}

export function isStrictProductionApexHost(
  hostHeader: string | null | undefined,
): boolean {
  const { hostname } = splitHostAndPort(hostHeader);
  return hostname === ROOT_DOMAIN || hostname === `www.${ROOT_DOMAIN}`;
}

export function buildOrigin(
  subdomain: string | null,
  hostHeader?: string | null,
): string {
  const parsed = parseHost(hostHeader);
  const isLocal =
    parsed.baseDomain === "localhost" || parsed.baseDomain === "lvh.me";
  const protocol = isLocal ? "http" : "https";
  const domain =
    parsed.hostname.endsWith(".vercel.app") || !parsed.hostname
      ? ROOT_DOMAIN
      : parsed.baseDomain;
  const host = subdomain ? `${subdomain}.${domain}` : domain;
  const portSuffix = isLocal && parsed.port ? `:${parsed.port}` : "";
  return `${protocol}://${host}${portSuffix}`;
}

export function getAppUrl(path = "/", hostHeader?: string | null): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${buildOrigin("app", hostHeader)}${normalizedPath}`;
}

export function getLandingUrl(path = "/", hostHeader?: string | null): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${buildOrigin(null, hostHeader)}${normalizedPath}`;
}

export function getPublicDocumentUrl(
  username: string | null | undefined,
  noteId: string,
  hostHeader?: string | null,
): string {
  const cleanUsername = username ? sanitizeUsername(username) : null;
  const origin = buildOrigin(cleanUsername, hostHeader);
  return `${origin}/public/document/${noteId}`;
}

/**
 * Normalizes dashboard pathnames whether accessed on app.oraizive.com (/, /<folderId>,
 * /<folderId>/<itemId>) or via internal /home/* routes (/home, /home/<folderId>, ...).
 */
export function getDashboardSegments(pathname: string): string[] {
  const segments = pathname.split("/").filter(Boolean);
  return segments[0] === "home" ? segments.slice(1) : segments;
}

export function isDashboardRootPath(pathname: string): boolean {
  return pathname === "/home" || pathname === "/home/" || pathname === "/";
}

export function buildDashboardPath(
  isAppSubdomain: boolean,
  ...segments: Array<string | undefined | null>
): string {
  const cleanSegments = segments
    .filter((s): s is string => Boolean(s))
    .map((s) => s.replace(/^\/+|\/+$/g, ""))
    .filter(Boolean);

  if (isAppSubdomain) {
    return cleanSegments.length > 0 ? `/${cleanSegments.join("/")}` : "/";
  }
  return cleanSegments.length > 0
    ? `/home/${cleanSegments.join("/")}`
    : "/home";
}
