import type { Metadata, Viewport } from "next";
import { Archivo_Black, Bricolage_Grotesque, Caveat, Grenze_Gotisch, Newsreader, Permanent_Marker } from "next/font/google";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { ServiceWorker } from "@/components/pwa/service-worker";
import { SessionProvider } from "@/components/session/session-provider";
import "./globals.css";

// Type (docs/DESIGN.md): Bricolage Grotesque for the interface, Newsreader for long reading, Permanent Marker for hand-lettered titles,
// Caveat for margin notes, Archivo Black for heavy caps labels, Grenze Gotisch for one house cover style.
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], display: "swap" });
const marker = Permanent_Marker({ variable: "--font-marker", weight: "400", subsets: ["latin"], display: "swap" });
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], display: "swap" });
const archivoBlack = Archivo_Black({ variable: "--font-archivo-black", weight: "400", subsets: ["latin"], display: "swap" });
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});
const grenze = Grenze_Gotisch({ variable: "--font-grenze", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#141111",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${newsreader.variable} ${marker.variable} ${caveat.variable} ${archivoBlack.variable} ${grenze.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SessionProvider>{children}</SessionProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
