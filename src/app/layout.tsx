import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { AmplitudeAnalytics } from "@/components/amplitude-analytics";
import { ArticleNavigationBridge } from "@/components/article-navigation-bridge";
import { DeferredGoogleTagManager } from "@/components/deferred-google-tag-manager";
import { WebVitals } from "@/components/web-vitals";
import { PageFooter } from "@/components/page-footer";
import { DEFAULT_OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "./seo";
import "@seed-design/css/base.css";
import "@seed-design/css/recipes/text.css";
import "@seed-design/css/recipes/badge.css";
import "@seed-design/css/recipes/aspect-ratio.css";
import "@seed-design/css/recipes/tabs.css";
import "@seed-design/css/recipes/action-button.css";
import "@seed-design/css/recipes/text-input.css";
import "@seed-design/css/recipes/field-label.css";
import "@seed-design/css/recipes/progress-circle.css";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const GTM_CONTAINER_ID = "GTM-P2HHB9CG";
const GOOGLE_SITE_VERIFICATION = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
const NAVER_SITE_VERIFICATION = "e9c96b3b65c94140f2c0ddeddf0d3ca3dee8a5b5";
const ANALYTICS_ENABLED = process.env.NEXT_PUBLIC_ANALYTICS_ENABLED === "true";
const GTM_ENABLED = ANALYTICS_ENABLED || process.env.NEXT_PUBLIC_GTM_ENABLED === "true";

const freesentation = localFont({
  variable: "--font-freesentation",
  display: "swap",
  src: [
    { path: "./fonts/freesentation/Freesentation-4Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/freesentation/Freesentation-5Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/freesentation/Freesentation-6SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/freesentation/Freesentation-7Bold.woff2", weight: "700", style: "normal" },
  ],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
    keywords: ["테크 블로그", "기술 블로그", "테크 글", "개발 글", "AI 기술 글"],
  alternates: {
    canonical: "/",
    types: { "application/rss+xml": `${SITE_URL}/feed.xml` },
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "ko_KR",
    type: "website",
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: SITE_NAME,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: DEFAULT_OG_IMAGE, alt: SITE_NAME }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  verification: {
    ...(GOOGLE_SITE_VERIFICATION ? { google: GOOGLE_SITE_VERIFICATION } : {}),
    other: { "naver-site-verification": NAVER_SITE_VERIFICATION },
  },
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      inLanguage: "ko-KR",
      publisher: { "@id": `${SITE_URL}/#organization` },
      mainEntity: { "@id": `${SITE_URL}/#webpage` },
    },
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: SITE_URL,
      name: SITE_TITLE,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      primaryImageOfPage: {
        "@type": "ImageObject",
        url: DEFAULT_OG_IMAGE,
        contentUrl: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        caption: "테크곳간 대표 이미지",
      },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/brand/techgotgan-icon.svg`,
      sameAs: [
        "https://github.com/jundolee/techgotgan",
        "https://disquiet.io/products/3a38bc03-d2f0-4250-a056-46f004e042e2",
      ],
    },
  ],
};

export default function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  return (
    <html lang="ko" data-seed-color-mode="light" className={freesentation.variable}>
      {GTM_ENABLED && (
        <Script id="gtm-init" strategy="beforeInteractive">
          {`(function(w,l){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});})(window,'dataLayer');`}
        </Script>
      )}
      {ANALYTICS_ENABLED && (
        <Script id="acquisition-context" strategy="beforeInteractive">
          {`(() => {
            const storageKey = "techgotgan-acquisition-context";
            const sessionWindowMs = 30 * 60 * 1000;
            const safeValue = (value) => {
              if (typeof value !== "string") return null;
              const normalized = value.trim().toLowerCase();
              return /^[a-z0-9][a-z0-9._-]{0,79}$/.test(normalized) ? normalized : null;
            };
            const campaignFields = ["utm_source", "utm_medium", "utm_campaign"];
            const params = new URLSearchParams(window.location.search);
            const hasCampaign = campaignFields.some((field) => params.has(field));
            const context = {};
            for (const field of campaignFields) {
              const value = safeValue(params.get(field));
              if (value) context[field] = value;
            }
            let referrerHost = null;
            try {
              if (document.referrer) {
                const hostname = new URL(document.referrer).hostname.toLowerCase().replace(/^www\\./, "");
                const ownHosts = new Set([
                  window.location.hostname.toLowerCase().replace(/^www\\./, ""),
                  "techgotgan.vercel.app",
                  "magisa.vercel.app",
                  "preview.techgotgan.co.kr",
                ]);
                if (!ownHosts.has(hostname) && hostname !== "accounts.google.com") referrerHost = safeValue(hostname);
              }
            } catch {}
            if (referrerHost) context.referrer_host = referrerHost;
            try {
              if (hasCampaign || referrerHost) {
                if (Object.keys(context).length > 0) {
                  sessionStorage.setItem(storageKey, JSON.stringify({ captured_at: Date.now(), ...context }));
                } else {
                  sessionStorage.removeItem(storageKey);
                }
              } else {
                const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
                if (!saved || typeof saved.captured_at !== "number" || Date.now() - saved.captured_at > sessionWindowMs) {
                  sessionStorage.removeItem(storageKey);
                }
              }
            } catch {}
          })();`}
        </Script>
      )}
      {ANALYTICS_ENABLED && <AmplitudeAnalytics />}
      <body>
        <Script id="article-view-preference" strategy="beforeInteractive">
          {`try {
            const key = "techgotgan-article-view";
            const match = document.cookie.match(new RegExp("(?:^|; )" + key + "=(list|card)(?:;|$)"));
            let storedView = null;
            try { storedView = localStorage.getItem(key); } catch {}
            const view = storedView === "list" || storedView === "card" ? storedView : match?.[1];
            if (view === "list" || view === "card") {
              document.documentElement.dataset.articleView = view;
              try { localStorage.setItem(key, view); } catch {}
              if (match?.[1] !== view) {
                document.cookie = key + "=" + view + "; max-age=31536000; path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
              }
            }
          } catch {}
          `}
        </Script>
        <Script id="article-navigation-bridge" strategy="beforeInteractive">
          {`(() => {
            document.addEventListener("click", (event) => {
              if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              const target = event.target;
              if (!(target instanceof Element)) return;
              const anchor = target.closest('a[data-article-link="true"]');
              if (!anchor || anchor.getAttribute("data-article-hydrated") === "true") return;
              const url = new URL(anchor.href, window.location.href);
              if (url.origin !== window.location.origin || !/^\\/articles\\/[0-9a-f-]+$/i.test(url.pathname)) return;
              event.preventDefault();
              window.__techgotganPendingArticlePath = url.pathname;
              const sourceUrl = anchor.getAttribute("data-article-source-url");
              window.__techgotganPendingArticleTitle = anchor.querySelector("h3")?.textContent?.trim() || anchor.textContent?.trim() || "기사";
              if (sourceUrl) {
                window.__techgotganPendingArticleSourceUrl = sourceUrl;
                try { sessionStorage.setItem("techgotgan-article-source:" + url.pathname.split("/").pop(), sourceUrl); } catch {}
              }
              window.dispatchEvent(new Event("techgotgan:article-navigation-pending"));
            }, true);
          })();`}
        </Script>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd).replace(/</g, "\\u003c") }}
        />
        {ANALYTICS_ENABLED && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${GTM_CONTAINER_ID}`}
              height={0}
              width={0}
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        )}
        {GTM_ENABLED && <DeferredGoogleTagManager gtmId={GTM_CONTAINER_ID} />}
        {GTM_ENABLED && <WebVitals />}
        <div className="app-shell">
          {children}
          <PageFooter />
        </div>
        <ArticleNavigationBridge />
        {modal}
      </body>
    </html>
  );
}
