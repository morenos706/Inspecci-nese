import type { MetadataRoute } from "next";

// Web App Manifest: permite instalar la app en el celular (PWA).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sistema de Gestión de Amenazas - SST · Prebel",
    short_name: "Amenazas SST",
    description: "Gestión de amenazas SST: inspecciones de equipos, novedades, Plan Navidad y brigada de emergencias",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f4f1",
    theme_color: "#2f4a5e",
    categories: ["business", "productivity", "utilities"],
    lang: "es-CO",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Accesos directos al mantener presionado el ícono de la app.
    shortcuts: [
      { name: "Escanear QR", short_name: "Escanear", url: "/scan", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Mis inspecciones", short_name: "Inspecciones", url: "/inspections", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Novedades", url: "/incidents", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
