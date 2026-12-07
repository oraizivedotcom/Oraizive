"use client";

import { useEffect, useState } from "react";
import { getAppUrl } from "@/lib/domains";

const DEFAULT_APP_AUTH_URL = "https://app.oraizive.com/";

export function useAppAuthHref(): string {
  const [href, setHref] = useState(DEFAULT_APP_AUTH_URL);

  useEffect(() => {
    const host = window.location.host.toLowerCase();
    if (host.endsWith(".vercel.app")) {
      setHref("/signup");
      return;
    }
    setHref(getAppUrl("/", host));
  }, []);

  return href;
}
