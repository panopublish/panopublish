import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { HelmetProvider } from "react-helmet-async";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error("Root ErrorComponent caught error:", error);

  // Auto-reload on deployment chunk load errors
  const errorMessage = error?.message || "";
  const isChunkError =
    errorMessage.includes("Failed to fetch dynamically imported module") ||
    errorMessage.includes("Importing a module script failed") ||
    errorMessage.includes("error loading dynamically imported module");

  useEffect(() => {
    if (typeof window !== "undefined" && isChunkError) {
      const reloadKey = "pp_chunk_reload_ts";
      const lastReload = sessionStorage.getItem(reloadKey);
      const now = Date.now();
      if (!lastReload || now - Number(lastReload) > 10000) {
        sessionStorage.setItem(reloadKey, String(now));
        window.location.reload();
      }
    }
  }, [isChunkError]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (typeof window !== "undefined") {
                window.location.reload();
              } else {
                reset();
              }
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "author", content: "PanoPublish" },
      { name: "application-name", content: "PanoPublish" },
      { name: "theme-color", content: "#0F172A" },
      { name: "apple-mobile-web-app-title", content: "PanoPublish" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "robots", content: "index, follow" },
      { name: "google-site-verification", content: "google8601514a32a20709" },
      { name: "p:domain_verify", content: "64fb6cfb0d9c84f5c2a5526eebfb0102" },
    ],
    links: [
      { rel: "icon", type: "image/x-icon", href: "/favicon.ico", sizes: "48x48 32x32 16x16" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "shortcut icon", href: "/favicon.ico" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "preload", as: "style", href: appCss },
      { rel: "stylesheet", href: appCss },
      // Performance hints — Google Maps preconnect
      { rel: "preconnect", href: "https://maps.googleapis.com" },
      { rel: "preconnect", href: "https://maps.gstatic.com", crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: "https://maps.googleapis.com" },
      { rel: "dns-prefetch", href: "https://maps.gstatic.com" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

import { getEnv } from "@/lib/env";

function RootShell({ children }: { children: React.ReactNode }) {
  const isServer = import.meta.env.SSR;
  const envScript = isServer
    ? `
    window.ENV = {
      VITE_SUPABASE_URL: ${JSON.stringify(getEnv("VITE_SUPABASE_URL") || getEnv("SUPABASE_URL"))},
      VITE_SUPABASE_PUBLISHABLE_KEY: ${JSON.stringify(getEnv("VITE_SUPABASE_PUBLISHABLE_KEY") || getEnv("SUPABASE_PUBLISHABLE_KEY"))},
      VITE_GOOGLE_MAPS_API_KEY: ${JSON.stringify(getEnv("VITE_GOOGLE_MAPS_API_KEY"))},
      VITE_GOOGLE_CLIENT_ID: ${JSON.stringify(getEnv("VITE_GOOGLE_CLIENT_ID"))},
      VITE_RAZORPAY_KEY_ID: ${JSON.stringify(getEnv("VITE_RAZORPAY_KEY_ID"))}
    };
    Object.defineProperty(window, 'PanoViewer', { get: function() { return window.Marzipano; }, configurable: true });
  `
    : "";

  return (
    <html lang="en">
      <head>
        <HeadContent />
        <style
          dangerouslySetInnerHTML={{
            __html: `body{margin:0;background:#ffffff;color:#111827;font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;}`,
          }}
        />
        {/* Microsoft Clarity is injected after hydration via RootComponent useEffect — see below */}
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: envScript }} />
      </head>
      <body>
        {children}
        <Scripts />
        {/* Google Analytics — loaded after body/scripts so it never competes with First Paint */}
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-LQ2MM2T7DK" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-LQ2MM2T7DK');
            `,
          }}
        />
      </body>
    </html>
  );
}

import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { useHeartbeat } from "@/hooks/useHeartbeat";

function RootContent() {
  useHeartbeat();
  return (
    <>
      <Outlet />
      <Toaster richColors position="top-right" />
    </>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Auto-reload on Vite chunk preload errors after production deployments
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePreloadError = (event: Event) => {
      console.warn("Vite chunk preload error detected, auto-reloading...", event);
      const reloadKey = "pp_chunk_preload_reload_ts";
      const lastReload = sessionStorage.getItem(reloadKey);
      const now = Date.now();
      if (!lastReload || now - Number(lastReload) > 10000) {
        sessionStorage.setItem(reloadKey, String(now));
        window.location.reload();
      }
    };

    window.addEventListener("vite:preloadError", handlePreloadError);
    return () => window.removeEventListener("vite:preloadError", handlePreloadError);
  }, []);

  // Inject Microsoft Clarity after hydration — non-blocking, does not affect LCP/FID
  useEffect(() => {
    if (typeof window === "undefined") return;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.clarity.ms/tag/xpxuhvf616";
    document.head.appendChild(s);
    (window as any).clarity =
      (window as any).clarity ||
      function (...args: unknown[]) {
        ((window as any).clarity.q = (window as any).clarity.q || []).push(args);
      };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <HelmetProvider>
        <AuthProvider>
          <RootContent />
        </AuthProvider>
      </HelmetProvider>
    </QueryClientProvider>
  );
}
