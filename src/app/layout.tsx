import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Michroma } from "next/font/google";
import { GlowBackground } from "@/components/glass";
import { PrefScript } from "@/components/layout/pref-script";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Typographie large et géométrique, proche du logo Ares Motors (nom de marque uniquement).
const brand = Michroma({ variable: "--font-michroma", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ares Motors — Trajets & carburant", template: "%s · Ares Motors" },
  description: "Ares Motors Vehicle Transport : trajets des conducteurs et tickets carburant.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#15171c" },
    { media: "(prefers-color-scheme: light)", color: "#f4f4f3" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      // Sombre par défaut ; PrefScript corrige selon la préférence enregistrée avant l'affichage.
      className={`dark ${geistSans.variable} ${geistMono.variable} ${brand.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <PrefScript />
      </head>
      <body className="min-h-full">
        <GlowBackground />
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
      </body>
    </html>
  );
}
