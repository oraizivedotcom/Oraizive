import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json(
    {
      name: "Oraizive",
      short_name: "Oraizive",
      description:
        "oraizive helps you capture your thoughts, organize them effortlessly and interact with your documents in one clean, modern interface.",
      start_url: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#000000",
      icons: [
        {
          src: "/oraizive-logo.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "/oraizive-logo.png",
          sizes: "512x512",
          type: "image/png",
        },
        {
          src: "/favicon.png",
          sizes: "any",
          type: "image/png",
        },
      ],
    },
    {
      headers: {
        "Content-Type": "application/manifest+json",
      },
    },
  );
}
