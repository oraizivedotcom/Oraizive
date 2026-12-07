import type { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { isAuthenticatedNextjs } from "@convex-dev/auth/nextjs/server";
import HomeClientLayout from "@/components/home-components/HomeClientLayout";
import { generateMetadata as generateSEOMetadata } from "@/lib/seo";
import { isAppHost } from "@/lib/domains";

export const metadata: Metadata = generateSEOMetadata({
  title: "Home",
  description: "Your Oraizive Home - manage your documents and folders",
  path: "/home",
  noindex: true, // Private pages should not be indexed
});

export default async function HomeLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!(await isAuthenticatedNextjs())) {
    redirect("/");
  }

  const isAppSubdomain = isAppHost((await headers()).get("host"));

  return (
    <HomeClientLayout isAppSubdomain={isAppSubdomain}>
      {children}
    </HomeClientLayout>
  );
}
