import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Makes the site installable as an app on Android and iPhone.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: "Startup Atlas",
    description: SITE.description,
    id: "/",
    start_url: "/?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbf3ea",
    theme_color: "#fbf3ea",
    categories: ["business", "productivity", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Match my resume", url: "/?view=match", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Bengaluru", url: "/#bengaluru" },
      { name: "Gurugram", url: "/#gurugram" },
    ],
  };
}
