import {
  convexAuthNextjsMiddleware,
  createRouteMatcher,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";
import { NextResponse } from "next/server";
import {
  getAppUrl,
  getLandingUrl,
  isStrictProductionApexHost,
  parseHost,
} from "@/lib/domains";

const isSignInPage = createRouteMatcher(["/signup", "/"]);
const isProtectedRoute = createRouteMatcher(["/home(.*)"]);

const APP_PASSTHROUGH_PREFIXES = [
  "/privacy-policy",
  "/terms-of-service",
  "/public/",
];

function isAppPassthroughPath(pathname: string): boolean {
  return APP_PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export default convexAuthNextjsMiddleware(
  async (request, { convexAuth }) => {
    const { pathname, search } = request.nextUrl;

    if (pathname.startsWith("/api") || pathname.startsWith("/trpc")) {
      return NextResponse.next();
    }

    const hostHeader = request.headers.get("host");
    const hostKind = parseHost(hostHeader);

    if (hostKind.type === "app") {
      const authenticated = await convexAuth.isAuthenticated();

      if (pathname === "/") {
        const targetPath = authenticated ? "/home" : "/signup";
        return NextResponse.rewrite(
          new URL(`${targetPath}${search}`, request.url),
        );
      }

      if (pathname === "/signup") {
        if (authenticated) {
          return nextjsMiddlewareRedirect(request, "/");
        }
        return NextResponse.next();
      }

      if (pathname === "/home" || pathname.startsWith("/home/")) {
        const cleanPath = pathname.slice("/home".length) || "/";
        const target = authenticated ? `${cleanPath}${search}` : "/";
        return NextResponse.redirect(new URL(target, request.url));
      }

      if (isAppPassthroughPath(pathname)) {
        return NextResponse.next();
      }

      if (!authenticated) {
        return nextjsMiddlewareRedirect(request, "/");
      }

      return NextResponse.rewrite(
        new URL(`/home${pathname}${search}`, request.url),
      );
    }

    if (hostKind.type === "user") {
      if (pathname.startsWith("/public/document/")) {
        const requestHeaders = new Headers(request.headers);
        requestHeaders.set("x-oraizive-subdomain-user", hostKind.username);
        return NextResponse.next({
          request: {
            headers: requestHeaders,
          },
        });
      }

      if (pathname === "/") {
        return NextResponse.redirect(getLandingUrl("/", hostHeader));
      }

      return NextResponse.rewrite(
        new URL("/__subdomain-not-found__", request.url),
      );
    }

    if (isStrictProductionApexHost(hostHeader)) {
      if (pathname === "/signup") {
        return NextResponse.redirect(getAppUrl("/", hostHeader));
      }
      if (pathname === "/home" || pathname.startsWith("/home/")) {
        const cleanPath = pathname.slice("/home".length) || "/";
        return NextResponse.redirect(
          getAppUrl(`${cleanPath}${search}`, hostHeader),
        );
      }
      return NextResponse.next();
    }

    const authenticated = await convexAuth.isAuthenticated();

    if (isSignInPage(request) && authenticated) {
      return nextjsMiddlewareRedirect(request, "/home");
    }
    if (isProtectedRoute(request) && !authenticated) {
      return nextjsMiddlewareRedirect(request, "/");
    }
  },
  { cookieConfig: { maxAge: 60 * 60 * 24 * 30 } },
);

export const config = {
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
