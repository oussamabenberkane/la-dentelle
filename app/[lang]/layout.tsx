import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { IBM_Plex_Sans_Arabic, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { NavDirection } from "@/components/layout/NavDirection";
import { Toaster } from "@/components/ui/Toast";
import { I18nProvider } from "@/lib/i18n/client";
import { dirOf, isLocale, LOCALES } from "@/lib/i18n/config";
import { dictionaryOf } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import "../globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

// Plus Jakarta Sans has no Arabic glyphs: this one fills them in (and only downloads when Arabic text shows).
const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});

const symbols = localFont({
  src: "../fonts/material-symbols-outlined.woff2",
  variable: "--font-symbols",
  display: "block",
  weight: "300 700",
  preload: true,
});

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { default: t("La Dentelle, restaurant à Béjaïa"), template: "%s · La Dentelle" },
    description: t("Pizzas, tacos, burgers et poutines à Béjaïa, sur place, à emporter ou en livraison."),
  };
}

export const viewport: Viewport = {
  themeColor: "#fbfaf7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getT();

  return (
    <html lang={lang} dir={dirOf(lang)} className={`${jakarta.variable} ${arabic.variable} ${symbols.variable} scroll-smooth`} data-scroll-behavior="smooth">
      <body className="flex min-h-dvh flex-col">
        <I18nProvider locale={lang} dictionary={dictionaryOf(lang)}>
          <a
            href="#contenu"
            className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary"
          >
            {t("Aller au contenu")}
          </a>
          <MotionProvider>
            {children}
            <Toaster />
          </MotionProvider>
          <Suspense fallback={null}>
            <NavDirection />
          </Suspense>
        </I18nProvider>
      </body>
    </html>
  );
}
