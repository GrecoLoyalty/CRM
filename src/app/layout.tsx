import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GUION_INSTALACION } from "@/lib/instalacion";
import "./globals.css";

const display = localFont({
  src: "./fonts/cormorant-garamond-latin.woff2",
  weight: "500 700",
  variable: "--font-display",
  display: "swap",
});

const body = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "400 700",
  variable: "--font-body",
  display: "swap",
});

const mono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "400 500",
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GRESANOVA OS",
  description: "Sistema de Gestión de Relaciones y Flujo Operativo",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icono-192.png", apple: "/icono-192.png" },
  appleWebApp: { capable: true, title: "GRESANOVA", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#161826",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: GUION_INSTALACION }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
