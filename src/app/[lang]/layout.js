import React from "react";
import "@/app/globals.css";
import Navigation from "@/app/components/Navigation";
import "@fortawesome/fontawesome-svg-core/styles.css";
import { I18nProvider } from "@/app/i18n/client";
import { getCommonDictionary } from "@/app/i18n/scoped";
import { SUPPORTED_LANGUAGES, isSupportedLanguage } from "@/app/i18n/locales";
import { notFound } from "next/navigation";
import Script from 'next/script';
import MobileFooterAd from "@/app/components/MobileFooterAd";

export function generateStaticParams() {
  return SUPPORTED_LANGUAGES.map(lang => ({ lang }));
}

export default async function Layout(props) {
  const params = await props.params;

  const {
    lang
  } = params;

  const {
    children
  } = props;

  if (!isSupportedLanguage(lang)) {
    notFound();
  }

  const commonDict = await getCommonDictionary(lang);

  const rssFileName = lang === 'zh' ? 'rss.xml' : `rss-${lang}.xml`;

  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <link
          rel="alternate"
          type="application/rss+xml"
          title={`RSS Feed for AI Gallery`}
          href={`https://gallery.selfboot.cn/${rssFileName}`}
        />

        {/* Favicon links Start */}
        <link rel="icon" href="/favicon.ico" sizes="any" />
        {/* <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" /> */}
        {/* <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" /> */}
        <link rel="apple-touch-icon" sizes="192x192" href="/logo192.png" />
        <link rel="manifest" href="/manifest.json" />
        {/* Favicon links End */}

        <Script id="google-analytics-init" strategy="beforeInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
            window.gtag('js', new Date());
            window.gtag('config', 'G-Y4WD2DT404');
          `}
        </Script>
        {/* Visible slots can queue pushes while the SDK waits for window.load. */}
        <Script id="check-device-and-load-ads" strategy="lazyOnload">
          {`
            (function() {
              function loadDesktopAds() {
                if (window.innerWidth < 768) return;
                window.removeEventListener('resize', loadDesktopAds);
                // A mobile slot may already have started the same download.
                if (document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) return;
                const script = document.createElement('script');
                script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7746897490519544";
                script.async = true;
                script.crossOrigin = "anonymous";
                document.head.appendChild(script);
              }
              if (window.innerWidth < 768) window.addEventListener('resize', loadDesktopAds);
              else loadDesktopAds();
            })();
          `}
        </Script>
      </head>
      <body suppressHydrationWarning>
        <div className="flex flex-col min-h-screen">
          <Navigation lang={lang} />
          <I18nProvider initialDictionary={commonDict}>
            <main className="flex-grow container mx-auto mt-6 px-2 sm:px-4"> {children} </main>
            <MobileFooterAd />
          </I18nProvider>
        </div>
        <Script
          id="google-analytics"
          src="https://www.googletagmanager.com/gtag/js?id=G-Y4WD2DT404"
          strategy="lazyOnload"
        />
        <Script
          src="https://analytics.selfboot.cn/stats.js"
          data-website-id="d2f2cea9-fadb-4ec6-bcd3-2bd614f8fa71"
          data-performance="true"
          strategy="lazyOnload"
          data-domains="gallery.selfboot.cn"
        />
        {/* Keep the RUM observer early so deferring ads does not change its sampling window. */}
        <Script
          id="cloudflare-web-analytics"
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon='{"token": "29fc062c6fbd41318027e723a3589333"}'
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
