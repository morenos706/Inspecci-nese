import type { Metadata, Viewport } from "next";
import { Roboto, Work_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["300", "500", "700"], variable: "--font-roboto", display: "swap" });
const workSans = Work_Sans({ subsets: ["latin"], variable: "--font-work-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Sistema de Gestión de Amenazas - SST · Prebel", template: "%s · Amenazas SST" },
  description: "Plataforma de la Brigada de Emergencias: inspecciones, brigadistas y novedades",
  applicationName: "Amenazas SST",
  // Barra de estado translúcida: el encabezado de marca llega hasta el borde (ver .pt-safe).
  appleWebApp: { capable: true, title: "Amenazas SST", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#2f4a5e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CO" className={`h-full antialiased ${roboto.variable} ${workSans.variable}`}>
      <body className="min-h-full">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
