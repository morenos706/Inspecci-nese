import type { MetadataRoute } from "next";

// Web App Manifest: permite instalar la app en el celular (PWA).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Brigada y Emergencias · Prebel",
    short_name: "Brigada",
    description: "Inspecciones, brigadistas y novedades de la Brigada de Emergencias",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f4f1",
    theme_color: "#40637d",
    lang: "es-CO",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
