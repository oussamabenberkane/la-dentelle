import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Aref_Ruqaa, Bagel_Fat_One, Cairo, IBM_Plex_Sans_Arabic, Montserrat, Pinyon_Script, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { LangLoader } from "@/components/layout/LangLoader";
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

// Hero + navbar typefaces (components/dentelle-hero). Arabic ones only download when Arabic text shows.
const ldSans = Montserrat({ variable: "--font-ld-sans", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], display: "swap" });
const ldScript = Pinyon_Script({ variable: "--font-ld-script", subsets: ["latin"], weight: "400", display: "swap" });
const ldDisplay = Bagel_Fat_One({ variable: "--font-ld-display", subsets: ["latin"], weight: "400", display: "swap" });
const ldCairo = Cairo({ variable: "--font-ld-cairo", subsets: ["arabic"], weight: ["400", "500", "600", "700"], display: "swap", preload: false });
const ldAref = Aref_Ruqaa({ variable: "--font-ld-aref", subsets: ["arabic"], weight: ["400", "700"], display: "swap", preload: false });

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

/**
 * Runs before first paint. After a language change it shows the lace loader (html.ld-lang-wait) until the
 * document is parsed (at least 420 ms, at most 4 s), then fades the loader out and the page in (see globals.css).
 * A bfcache restore clears leftover classes so the loader never sticks.
 */
const LANG_ENTER_SCRIPT = `try{var r=document.documentElement;addEventListener('pageshow',function(e){if(e.persisted)r.classList.remove('ld-lang-leave','ld-lang-wait')});if(sessionStorage.getItem('ld_lang_switched')){sessionStorage.removeItem('ld_lang_switched');r.classList.add('ld-lang-wait');var t0=Date.now(),d=0,end=function(){if(d)return;d=1;r.classList.remove('ld-lang-wait');r.classList.add('ld-lang-enter');setTimeout(function(){r.classList.remove('ld-lang-enter')},600)},ready=function(){setTimeout(end,Math.max(0,420-(Date.now()-t0)))};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();setTimeout(end,4000)}}catch(e){}`;

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getT();

  return (
    <html lang={lang} dir={dirOf(lang)} className={`${jakarta.variable} ${arabic.variable} ${ldSans.variable} ${ldScript.variable} ${ldDisplay.variable} ${ldCairo.variable} ${ldAref.variable} ${symbols.variable} scroll-smooth`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_ENTER_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <LangLoader />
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
