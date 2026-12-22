import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Cairo, Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import { pickMessages } from "@/i18n/client-messages";
import { dirOf } from "@/i18n/config";
import { Toaster } from "@/components/ui/sonner";
import { ErrorReporter } from "@/components/monitoring/error-reporter";
import { BRAND } from "@/lib/brand";
import { COLOR_SCHEME_SCRIPT } from "@/lib/color-scheme";
import "./globals.css";

/**
 * Browser page translation (e.g. Chrome's Google Translate) replaces text nodes
 * behind React's back, which makes React's next DOM update throw
 * ("insertBefore/removeChild: not a child of this node") and the whole page
 * fall into the error screen. Many of our users translate the FR/EN UI, so we
 * make those two DOM operations tolerant instead of disabling translation.
 * Ref: https://github.com/facebook/react/issues/11538
 */
const TRANSLATE_GUARD = `(function(){if(typeof Node!=="function"||!Node.prototype)return;var r=Node.prototype.removeChild;Node.prototype.removeChild=function(c){if(c.parentNode!==this){return c;}return r.apply(this,arguments);};var i=Node.prototype.insertBefore;Node.prototype.insertBefore=function(n,ref){if(ref&&ref.parentNode!==this){return n;}return i.apply(this,arguments);};})();`;

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
/** Only small codes and numbers use it: loaded when a page shows one. */
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });
/** Condensed athletic display face for headlines and big numbers (`subsets` = what is preloaded; the rest loads on demand). */
const display = Barlow_Condensed({ variable: "--font-display", subsets: ["latin"], weight: ["600", "700", "800"] });

/** Arabic: one family for text and headlines (declared twice because each instance sets one variable). */
const arabicSans = Cairo({ variable: "--font-sans", subsets: ["arabic", "latin"], preload: false });
const arabicDisplay = Cairo({ variable: "--font-display", subsets: ["arabic", "latin"], preload: false });

/** Texts every page may need in the browser; sections add theirs in their own layout. */
const CLIENT_NAMESPACES = ["common", "errorPage", "notFound"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {
    title: { default: `${BRAND.name} — ${t("brand.tagline")}`, template: `%s · ${BRAND.name}` },
    description: t("brand.description"),
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const dir = dirOf(locale);
  const fonts = dir === "rtl" ? `${arabicSans.variable} ${arabicDisplay.variable}` : `${geistSans.variable} ${display.variable}`;
  return (
    // `dark` is toggled by COLOR_SCHEME_SCRIPT before paint, hence suppressHydrationWarning.
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      className={`${fonts} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: TRANSLATE_GUARD }} />
      </head>
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider messages={await pickMessages(CLIENT_NAMESPACES)}>
          <DirectionProvider direction={dir}>
            {children}
            <Toaster richColors position="top-center" dir={dir} />
            <ErrorReporter />
          </DirectionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
