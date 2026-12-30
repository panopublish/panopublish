import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";

function track(event: string, params?: Record<string, string>) {
  try {
    if (
      (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl ||
      navigator.doNotTrack === "1"
    )
      return;
    (window as any).gtag?.("event", event, params ?? {});
  } catch {
    /* Analytics must never interrupt navigation or registration. */
  }
}

export function trackRegistration() {
  track("sign_up", { method: "email" });
}

export function GrowthEvents() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  useEffect(() => {
    if (/^\/(admin|dashboard|tours|settings|billing|auth|clients)(\/|$)/.test(path)) return;
    const click = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (link?.origin === location.origin && /^\/signup\/?$/.test(link.pathname)) {
        track("signup_click");
      }
    };
    document.addEventListener("click", click, true);
    const pricing = document.getElementById("pricing");
    let observer: IntersectionObserver | undefined;
    if (/^\/pricing\/?$/.test(path)) track("view_pricing");
    else if (pricing && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          track("view_pricing");
        }
      });
      observer.observe(pricing);
    }
    return () => {
      observer?.disconnect();
      document.removeEventListener("click", click, true);
    };
  }, [path]);
  return null;
}
