import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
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
  };
}
