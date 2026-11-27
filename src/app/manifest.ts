import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Business Radar",
    short_name: "Radar",
    description: "Descubre negocios con necesidades digitales y gestiona tus prospectos comerciales.",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#14121c",
    theme_color: "#14121c",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
