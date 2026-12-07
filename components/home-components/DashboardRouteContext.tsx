"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { buildDashboardPath } from "@/lib/domains";

const DashboardRouteContext = createContext<{ isAppSubdomain: boolean }>({
  isAppSubdomain: false,
});

export function DashboardRouteProvider({
  isAppSubdomain,
  children,
}: {
  isAppSubdomain: boolean;
  children: ReactNode;
}) {
  return (
    <DashboardRouteContext.Provider value={{ isAppSubdomain }}>
      {children}
    </DashboardRouteContext.Provider>
  );
}

export function useIsAppSubdomain() {
  return useContext(DashboardRouteContext).isAppSubdomain;
}

export function useDashboardPath() {
  const isAppSubdomain = useIsAppSubdomain();
  return useCallback(
    (...segments: Array<string | undefined | null>) =>
      buildDashboardPath(isAppSubdomain, ...segments),
    [isAppSubdomain],
  );
}
