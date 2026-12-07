import GitHub from "@auth/core/providers/github";
import Resend from "@auth/core/providers/resend";
import Google from "@auth/core/providers/google";
import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { ResendOTP } from "./otp/ResendOTP";
import { ResendMagicLink } from "./ResendMagicLink";
import { ensureUserUsername } from "./userSubdomain";

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    GitHub,
    Google,
    ResendMagicLink,
    ResendOTP,
    Password,
    Password({ id: "password-link", verify: Resend }),
  ],
  callbacks: {
    async redirect({ redirectTo }) {
      const siteUrl = (process.env.SITE_URL ?? "http://localhost:3000").replace(
        /\/$/,
        "",
      );
      if (redirectTo.startsWith("?") || redirectTo.startsWith("/")) {
        return `${siteUrl}${redirectTo}`;
      }
      let parsed: URL;
      try {
        parsed = new URL(redirectTo);
      } catch {
        throw new Error(`Invalid redirectTo URL: ${redirectTo}`);
      }
      const hostname = parsed.hostname.toLowerCase();
      const isLocal =
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "app.localhost" ||
        hostname === "app.lvh.me";
      const isProdApp =
        hostname === "oraizive.com" ||
        hostname === "www.oraizive.com" ||
        hostname === "app.oraizive.com" ||
        hostname.endsWith(".vercel.app");

      if (
        (isLocal &&
          (parsed.protocol === "http:" || parsed.protocol === "https:")) ||
        (isProdApp && parsed.protocol === "https:")
      ) {
        return parsed.toString();
      }
      if (redirectTo.startsWith(siteUrl)) {
        return redirectTo;
      }
      throw new Error(
        `Invalid \`redirectTo\` ${redirectTo} for configured SITE_URL: ${siteUrl}`,
      );
    },
    async afterUserCreatedOrUpdated(ctx, { userId }) {
      await ensureUserUsername(ctx, userId);
    },
  },
});
