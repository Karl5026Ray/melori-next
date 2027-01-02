/** @type {import('next').NextConfig} */
//
// melori-next/next.config.js
//
// Every /api/* route is a Next.js route handler in src/app/api/. There are NO
// rewrites to the legacy VPS Express server: they used to catch any /api/members
// or /api/artist path without a local handler, so deleting a route silently
// handed its traffic to stale VPS code.
// A deleted route must 404, not fall through to another server.

// Enforcing Content-Security-Policy. This was shipped as *Report-Only* first and
// validated against ~2,700 production violation reports over several days: the
// only legitimate non-allowlisted resource was the Cloudflare Web Analytics
// beacon (static.cloudflareinsights.com), now added to script-src below. All
// other reports were browser-injected noise or preview-only widgets. The header
// key is now "Content-Security-Policy" (enforcing) so violations are blocked.
//
// Sources reflect Melori's real providers:
//   supabase.co (auth/db/storage/realtime),
//   *.livekit.cloud + wss (audio/video),
//   google/gstatic (OAuth + fonts),
//   static.cloudflareinsights.com (Cloudflare Web Analytics beacon).
const CSP_ENFORCED = [
  "default-src 'self'",
  // Next.js requires 'unsafe-inline'/'unsafe-eval' for its runtime; Google OAuth
  // and Cloudflare Web Analytics load from their own hosts.
  //
  // youtube.com + s.ytimg.com are the IFrame Player API. Cinema rooms load
  // https://www.youtube.com/iframe_api, which then pulls www-widgetapi.js from
  // one of those two hosts depending on the rollout. frame-src already allowed
  // the resulting iframe, so the first ship of YouTube Cinema playback failed
  // silently: the script was blocked, onYouTubeIframeAPIReady never fired, and
  // the room showed a black rectangle with no console error (CSP violations
  // report to /api/csp-report, not the console API).
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com https://apis.google.com https://static.cloudflareinsights.com https://www.youtube.com https://s.ytimg.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  // XHR/WebSocket egress: Supabase, LiveKit + generic wss.
  // blob: is required by the shared audio player: it fetches the unlock clip and
  // streamed track data as blob URLs, and XHR/fetch to a blob: URL is governed by
  // connect-src (not media-src). Without it the homepage radio fails to start.
  "connect-src 'self' blob: https: wss: https://*.supabase.co wss://*.supabase.co https://*.livekit.cloud wss://*.livekit.cloud",
  // data: covers the tiny inline silent clip the player uses to unlock autoplay
  // on iOS, which was being blocked on / and /music.
  "media-src 'self' data: blob: https:",
  // Google OAuth renders in an iframe, and both /video and the Melori Mirror
  // feed embed YouTube players (artist-submitted links; we never re-host the
  // media). open.spotify.com is the Spotify player on the /morocco support page
  // (Karl's single "Right Love, Right Life"). Nothing else may embed us.
  "frame-src 'self' https://accounts.google.com https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com",
  // Was 'none'. Loosened to 'self' so wrapper browsers on iOS (Comet, Chrome iOS,
  // Perplexity, in-app WebViews) that render the top-level page inside their own
  // frame chrome don't get a hard "This page couldn't load" bounce. Safari native
  // was unaffected; Comet + Chrome iOS on 5G reproduce the block. Still keeps
  // third-party framing blocked by X-Frame-Options: SAMEORIGIN below.
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  // Violation reporting. `report-uri` is the widely-supported legacy directive;
  // `report-to` is the modern Reporting API name (paired with the
  // Reporting-Endpoints header below). Both point at our collector route, which
  // stores reports in public.csp_reports for review before we enforce.
  "report-uri /api/csp-report",
  "report-to csp-endpoint",
].join("; ");

// Baseline security headers applied to every route. The CSP above is now
// enforced (blocking) after Report-Only validation in production traffic.
const SECURITY_HEADERS = [
  // Enforcing CSP: violations are now blocked. Validated in Report-Only mode
  // first; the reporting directives below stay so we keep visibility on any
  // future violations after enforcement.
  { key: "Content-Security-Policy", value: CSP_ENFORCED },
  // Names the modern Reporting API endpoint referenced by `report-to` above.
  // Browsers that support the Reporting API POST batched violation reports
  // (application/reports+json) to this URL; older browsers use `report-uri`.
  { key: "Reporting-Endpoints", value: 'csp-endpoint="/api/csp-report"' },
  // Force HTTPS for a year across the apex + subdomains once the browser has
  // seen this header. `preload` is intentionally omitted until we're sure we
  // want to submit to the HSTS preload list.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  // Don't let anyone else iframe the app — protects against clickjacking on the
  // sign-in / studio surfaces. Was DENY; relaxed to SAMEORIGIN so iOS
  // wrapper browsers (Comet, Chrome iOS) that render pages inside their own
  // frame context can display the site. Cross-origin framing is still blocked,
  // and frame-ancestors 'self' in the CSP above provides the modern equivalent.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Don't sniff response bodies to guess the MIME type. Belt-and-suspenders
  // against "user uploads a .jpg that's actually HTML with a script tag".
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Only send the origin (not the full path/query) on cross-origin nav — keeps
  // conversation IDs and space IDs out of Referer on outbound links.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Deny access to sensitive browser features we don't use. Camera + microphone
  // are needed for LiveKit voice/video rooms, so we allow same-origin for those.
  {
    key: "Permissions-Policy",
    value:
      "camera=(self), microphone=(self), geolocation=(), usb=(), interest-cohort=()",
  },
];

const SHARP_NATIVE_FILES = [
  './node_modules/@img/sharp-linux-x64/**/*',
  './node_modules/@img/sharp-libvips-linux-x64/**/*',
];

const nextConfig = {
  // Playwright starts local development coverage at 127.0.0.1. Allow that
  // same-origin dev client to reconnect to Turbopack without weakening any
  // production origin policy.
  allowedDevOrigins: ["127.0.0.1"],
  // Keeps the request-mocked Concert browser test independent from a stale
  // development bundle that may have been built without public Supabase vars.
  // Production keeps Next's normal `.next` output directory.
  distDir: process.env.NEXT_E2E_DIST_DIR || '.next',
  // The request-mocked Playwright server writes generated route types to its
  // own config, so running the focused browser suite never rewrites tsconfig.
  typescript: {
    tsconfigPath: process.env.NEXT_E2E_TSCONFIG || "tsconfig.json",
  },
  reactStrictMode: true,
  // Don't advertise the framework to scanners.
  poweredByHeader: false,
  // Studio photo galleries accept raw phone-camera JPEGs (iPhone/Canon
  // Camera Connect commonly produce 3-12 MB per shot). The App Router
  // default request body is 4.5 MB which returned 413 on any richly-
  // detailed photo — the client just showed "Upload Failed" with no
  // detail. Raising to 25 MB comfortably covers modern phone shots.
  // NOTE: per-route `maxDuration` and Vercel function memory are set in
  // vercel.json; this only widens the incoming request body ceiling.
  experimental: {
    serverActions: { bodySizeLimit: '25mb' },
  },
  // sharp's native image library (libvips) lives in the @img/* optional
  // packages, which the build's file tracer does not pick up. Without this,
  // every route that imports sharp crashed on load in production ("Could not
  // load the sharp module … libvips-cpp.so … No such file") — found 18 Oct
  // 2026: the gallery upload finalize step 500'd, so no photo uploaded from
  // the browser could ever finish. Scoped to the gallery routes so the ~18 MB
  // library isn't copied into every other function.
  outputFileTracingIncludes: {
    '/api/studio/gallery/**': SHARP_NATIVE_FILES,
    '/api/gallery/**': SHARP_NATIVE_FILES,
    '/api/studio/school/**': SHARP_NATIVE_FILES,
  },
  // Image optimizer allowlist. Narrow on purpose: only the Supabase public
  // storage host that actually serves Melori cover/artwork URLs. This unblocks
  // migrating components to next/image incrementally WITHOUT a broad wildcard
  // (a wildcard would let the optimizer be pointed at arbitrary hosts, which is
  // a cost/security footgun). Add more specific hosts here only as needed.
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'ouvovhwizsuhjxxmccex.supabase.co' },
      // Karl's own Higgsfield pictures only (the front-door cards), not the host.
      {
        protocol: 'https',
        hostname: 'd8j0ntlcm91z4.cloudfront.net',
        pathname: '/user_3C824MA2Eop0x7WxaEvQsGgjPws/**',
      },
    ],
    // Uploads get a new timestamped name each time, so a resized copy never goes
    // stale. Files that ARE swapped in place skip the resizer (src/lib/img.ts).
    minimumCacheTTL: 2678400,
  },
  async headers() {
    return [
      {
        // Logos, covers and icons in /public were re-checked on every page view.
        source: "/:dir(logo|images|icons|radio|audio|video)/:path+",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        // Apply to every route including API handlers.
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
      {
        // HTML-document cache override for iOS wrapper-browser compatibility.
        //
        // Root `/` (and other pages) use `dynamic = 'force-dynamic'`, which
        // causes Next.js to auto-emit
        //   Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate
        // on the HTML response. That combination reliably confuses iOS wrapper
        // browsers built on WKWebView (Comet, Chrome iOS, in-app WebViews on
        // 5G): the response arrives (HTTP 200, full HTML body) but the browser
        // discards it and shows "This page couldn't load". Safari native is
        // unaffected because it doesn't wrap WKWebView.
        //
        // Overriding to `no-cache, must-revalidate` keeps the important part
        // (the browser MUST revalidate every navigation — user always sees
        // fresh HTML) but drops `no-store`, which was the trigger. Auth state
        // still can't be cached because SSR pages re-read cookies on every
        // request; this header only controls whether the intermediate response
        // may sit briefly in the browser's memory pipeline.
        //
        // Scoped to top-level document navigations by excluding /_next/*,
        // /api/*, and anything with a file extension. Applies to preview and
        // production; adjust only if we start proxying private per-user HTML.
        source: "/((?!api/|_next/|.*\\.).*)",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, must-revalidate" },
        ],
      },
    ];
  },
  // Friendly-URL redirects for well-known aliases users type in the address bar.
  // Site-evaluation P1 fix (2026-07-04): these previously 404'd.
  // The Morocco trip support page (2026-11-17) is one self-contained HTML file
  // built outside this repo and supplied by Karl; it lives at
  // public/morocco.html and is served at /morocco. Local file only, never
  // another server (see the note at the top of this file).
  async rewrites() {
    return [
      { source: "/morocco", destination: "/morocco.html" },
      // Second Sense (2026-12-25): Karl's free song checker. One self-contained
      // page; the audio is measured on the visitor's device and never uploaded.
      { source: "/second-sense", destination: "/second-sense.html" },
      // Taste & Grace meal planner (2027-01-01): one self-contained page. The
      // visitor's plan is saved only on their own device.
      { source: "/grace/meal-planner", destination: "/grace-meal-planner.html" },
    ];
  },
  async redirects() {
    return [
      // The show's name is what people type; Grace's page is /grace.
      { source: "/taste-and-grace", destination: "/grace", permanent: false },
      // ── Canonical origin: force www.melorimusic.org → melorimusic.org (apex).
      //
      // WHY: Supabase auth (browser client, PKCE flow) stores the OAuth
      // `code_verifier` in localStorage, which is scoped per-origin. If a user
      // starts "Continue with Google" on www.melorimusic.org and Google
      // redirects them back to melorimusic.org (or vice versa), the callback
      // page can't find the verifier and Supabase throws:
      //   "PKCE code verifier not found in storage."
      // Pinning every request to the apex origin eliminates that class of
      // sign-in failure. Must be `permanent: true` so browsers cache the
      // redirect and Google etc. see a stable canonical origin.
      //
      // Follow-up (do these AFTER this ships):
      //   1. In Supabase → Authentication → URL Configuration, remove any
      //      www.melorimusic.org entries from the Redirect URL allowlist so
      //      only https://melorimusic.org/auth/callback remains.
      //   2. In Google Cloud Console → OAuth 2.0 Client → Authorized redirect
      //      URIs, keep only the Supabase callback URL (that never changes),
      //      but confirm Authorized JavaScript Origins lists only the apex.
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.melorimusic.org' }],
        destination: 'https://melorimusic.org/:path*',
        permanent: true,
      },
      // Same idea for the front door: www.melori.org served a second copy.
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.melori.org' }],
        destination: 'https://melori.org/:path*',
        permanent: true,
      },

      { source: '/login',     destination: '/social/auth',   permanent: false },
      // Short link for the welcome email, flyers and bios (Karl, 2026-12-29).
      { source: '/mirror',    destination: '/social/mirror', permanent: false },
      { source: '/clubhouse', destination: '/social/spaces', permanent: false },
      { source: '/about',     destination: '/mission',       permanent: true  },
      { source: '/artist',    destination: '/artists',       permanent: true  },
      // Kimi also flagged /portal — safest landing for that is auth.
      { source: '/portal',    destination: '/social/auth',   permanent: false },
      // Releases live under /albums/[slug]; /releases/* previously 404'd.
      { source: '/releases/:slug', destination: '/albums/:slug', permanent: true },
      { source: '/releases',       destination: '/music',       permanent: true },

      // Marketing aliases (2026-09-24). These words get typed into bios, flyers
      // and DMs, and none of them was a page: a signed-in member got a 404 and
      // a stranger got the generic door. Each now lands on the page that does
      // the job the word promises. Both targets are on the proxy's public
      // allowlist, and config redirects run before the proxy, so the signup
      // wall is untouched. Temporary (307) so any of these can later become a
      // real page without fighting a browser-cached 308.
      { source: '/signup',   destination: '/register', permanent: false },
      { source: '/sign-up',  destination: '/register', permanent: false },
      { source: '/join',     destination: '/register', permanent: false },
      { source: '/contact',  destination: '/support',  permanent: false },

      // Retired paid surfaces. Melori has no memberships, store or pricing;
      // old links land on the homepage instead of 404ing.
      { source: '/membership', destination: '/', permanent: true },
      { source: '/members',    destination: '/', permanent: true },
      { source: '/pricing',    destination: '/', permanent: true },
      { source: '/store',      destination: '/', permanent: true },

      // Without The Blacks is sold as the Complete Edition only (Karl, 27 Dec
      // 2026). The single volumes' pages, and its old short address, go there.
      {
        source: '/books/without-the-blacks/:old(the-beginning|the-builders|the-rise|the-complete-edition)',
        destination: '/books/without-the-blacks/without-the-blacks-the-complete-edition',
        permanent: true,
      },

      // Retired for lack of use (Karl, 26 Dec 2026): Melori Connect (dating)
      // and the Community comments page.
      { source: '/connect',               destination: '/',              permanent: false },
      { source: '/social/connect/:path*', destination: '/',              permanent: false },
      { source: '/social/community',      destination: '/social/mirror', permanent: false },
    ];
  },
};

module.exports = nextConfig;
