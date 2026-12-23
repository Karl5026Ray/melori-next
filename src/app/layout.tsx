import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./native-app.css";
import RotateToFill from "@/components/RotateToFill";
import Header from "@/components/Header";
import ManagedAccountBar from "@/components/ManagedAccountBar";
import AndroidBetaBanner from "@/components/android/AndroidBetaBanner";
import Footer from "@/components/Footer";
import AudioPlayer from "@/components/AudioPlayer";
import MainContent from "@/components/MainContent";
import MobileTabBar from "@/components/MobileTabBar";
import GoLiveSetupHost from "@/components/goLive/GoLiveSetupHost";
import NativeAppProvider from "@/components/NativeAppProvider";
import NativeAuthListener from "@/components/NativeAuthListener";
import PlayerProvider from "@/components/player/PlayerProvider";
import { NATIVE_UA_TOKEN } from "@/lib/nativePlatform";
import { SITE_URL } from "@/lib/site";
import { APP_STORE_ID } from "@/lib/appLinks";
import { ANDROID_STRIP_BOOTSTRAP } from "@/lib/androidBeta";
import JsonLd from "@/components/JsonLd";
import { siteJsonLd } from "@/lib/siteJsonLd";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

// Runs before first paint and before hydration, so the App Store compliance
// CSS in native-app.css applies to the very first frame the reviewer can see.
const NATIVE_BOOTSTRAP = `try{var c=window.Capacitor;var n=(c&&typeof c.isNativePlatform==="function"&&c.isNativePlatform())||navigator.userAgent.indexOf("${NATIVE_UA_TOKEN}")>-1;if(n){document.documentElement.dataset.nativeApp="1"}}catch(e){}`;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Allow pinch-zoom (accessibility) but never auto-zoom on input focus — the
  // 16px min input font-size in globals.css handles the iOS auto-zoom case.
  maximumScale: 5,
  userScalable: true,
  // viewportFit:'cover' lets env(safe-area-inset-*) reach under the iPhone
  // notch/home-indicator so full-height auth screens aren't clipped on rotate.
  viewportFit: "cover",
  themeColor: "#ff8c00",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "MELORI MUSIC",
    template: "%s · MELORI MUSIC",
  },
  description:
    "Independent music from Karl Ray, KAIEL R, Gloria Joy Rivers, Gbenga Yakubu, and more. Stream, download and support independent artists on Melori Music.",
  // PWA manifest (served by src/app/manifest.ts at /manifest.webmanifest).
  manifest: "/manifest.webmanifest",
  // Standalone install experience on iOS: title, status-bar style, and
  // "web app capable" so the wrapped/home-screen app runs without Safari chrome.
  appleWebApp: {
    capable: true,
    title: "Melori",
    statusBarStyle: "black-translucent",
  },
  // Safari's Smart App Banner ("Open" / "Get" bar for Melori Music) on iPhone.
  // Safari only: WKWebView, so the native app itself, never shows it.
  itunes: { appId: APP_STORE_ID },
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    siteName: "MELORI MUSIC",
    title: "MELORI MUSIC",
    description: "Preview freely. Support directly. Create endlessly.",
    images: [
      {
        url: "/images/og-card.png",
        width: 1200,
        height: 630,
        alt: "MELORI MUSIC",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "MELORI MUSIC",
    description: "Preview freely. Support directly. Create endlessly.",
    images: ["/images/og-card.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        {/* impact.com site-ownership verification. Impact's snippet uses a
            `value` attribute (not `content`), so it's emitted verbatim here
            rather than via metadata.other. */}
        <meta
          name="impact-site-verification"
          {...({ value: "542b2cac-ff57-49fd-a8f9-daacddc8c54f" } as Record<string, string>)}
        />
        {/* Every photo and cover starts here: open the connection early. */}
        <link rel="preconnect" href="https://ouvovhwizsuhjxxmccex.supabase.co" />
        {/* Who Melori is, for search engines and voice assistants. */}
        <JsonLd data={siteJsonLd()} />
      </head>
      <body className="font-sans bg-brand-background text-text-primary min-h-screen flex flex-col overflow-x-hidden">
        <script dangerouslySetInnerHTML={{ __html: NATIVE_BOOTSTRAP + ANDROID_STRIP_BOOTSTRAP }} />
        <NativeAppProvider>
          <PlayerProvider>
            {/* Native-only: catches the OAuth deep link back from the system
                browser. Renders nothing and does nothing on the web. */}
            <NativeAuthListener />
            {/* Android web visitors only (never in the app, never iOS/desktop):
                a dismissible "add Melori to your home screen" strip. It sits above the
                sticky header so it scrolls away instead of eating screen. */}
            <AndroidBetaBanner />
            <Header />
            {/* Only while a manager is inside an artist account (/my-artists). */}
            <ManagedAccountBar />
            {/* Bottom clearance is route-aware: the main page clears the tab bar
               AND the transport, every other space only clears the tab bar. */}
            <MainContent>{children}</MainContent>
            <Footer />
            {/* The transport renders on the main page ONLY. It stays mounted here
               so it can read the route; it returns null everywhere else, while
               PlayerProvider keeps the audio itself playing platform-wide. */}
            <AudioPlayer />
            <MobileTabBar />
            {/* The one-time go-live step. Renders nothing until a go-live
                route asks for it (src/lib/goLiveGate.server.ts). */}
            <GoLiveSetupHost />
            <RotateToFill />
          </PlayerProvider>
        </NativeAppProvider>
      </body>
    </html>
  );
}
