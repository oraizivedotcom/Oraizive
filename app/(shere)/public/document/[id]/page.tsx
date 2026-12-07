import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import {
  buildOrigin,
  getPublicDocumentUrl,
  isStrictProductionApexHost,
  parseHost,
} from "@/lib/domains";
import PublicDocumentView from "./PublicDocumentView";

type Props = {
  params: Promise<{ id: string }>;
};

async function resolveExpectedUsername(): Promise<{
  host: string | null;
  expectedUsername?: string;
}> {
  const headerStore = await headers();
  const host = headerStore.get("host");
  const headerUsername = headerStore.get("x-oraizive-subdomain-user");
  if (headerUsername) {
    return { host, expectedUsername: headerUsername };
  }
  const parsed = parseHost(host);
  return {
    host,
    expectedUsername: parsed.type === "user" ? parsed.username : undefined,
  };
}

async function fetchPublicNote(id: string, expectedUsername?: string) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl || !id) return undefined;

  const convex = new ConvexHttpClient(convexUrl);
  return await convex.query(api.documents.getNoteById, {
    _id: id as Id<"documents">,
    isPublish: true,
    ...(expectedUsername ? { expectedUsername } : {}),
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const resolvedParams = await params;
  const id = resolvedParams?.id;
  const { host, expectedUsername } = await resolveExpectedUsername();

  let siteUrl = expectedUsername
    ? buildOrigin(expectedUsername, host)
    : process.env.SITE_URL || "https://oraizive.com";
  let title = "Document - oraizive";
  let description = "View and read this shared document on oraizive.";

  try {
    if (id) {
      const note = await fetchPublicNote(id, expectedUsername);
      if (note) {
        if ((note as any).authorUsername) {
          siteUrl = buildOrigin((note as any).authorUsername, host);
        }
        if (note.title && note.title.trim()) {
          title = `${note.title.trim()} - oraizive`;
        }
        if (note.preview && note.preview.trim()) {
          description = note.preview.slice(0, 70).trim() + "...";
        }
      }
    }
  } catch (error) {
    console.error("Error generating metadata in page.tsx:", error);
  }

  const documentUrl = `/public/document/${id}`;
  const ogImageUrl = `/api/og?id=${id}`;

  return {
    title,
    description,
    metadataBase: new URL(siteUrl),
    alternates: {
      canonical: documentUrl,
    },
    openGraph: {
      title,
      description,
      url: documentUrl,
      siteName: "oraizive",
      type: "article",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function PublicNotePage({ params }: Props) {
  const resolvedParams = await params;
  const id = resolvedParams?.id;
  const { host, expectedUsername } = await resolveExpectedUsername();

  if (id && (expectedUsername || isStrictProductionApexHost(host))) {
    try {
      const note = await fetchPublicNote(id, expectedUsername);
      if (expectedUsername && !note) {
        notFound();
      }
      if (
        !expectedUsername &&
        isStrictProductionApexHost(host) &&
        (note as any)?.authorUsername
      ) {
        redirect(
          getPublicDocumentUrl((note as any).authorUsername, id, host),
        );
      }
    } catch (error: any) {
      if (error?.digest?.startsWith("NEXT_REDIRECT")) {
        throw error;
      }
      if (error?.digest === "NEXT_HTTP_ERROR_FALLBACK;404") {
        throw error;
      }
      if (expectedUsername) {
        notFound();
      }
    }
  }

  return <PublicDocumentView expectedUsername={expectedUsername} />;
}
