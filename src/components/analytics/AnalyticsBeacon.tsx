"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

async function send(type: "pageview" | "heartbeat", path: string) {
  if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") return;
  try {
    await fetch("/api/analytics/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify({
        type,
        path,
        title: typeof document !== "undefined" ? document.title : "",
        referrer: typeof document !== "undefined" ? document.referrer : "",
        language: typeof navigator !== "undefined" ? navigator.language : "",
        screen:
          typeof window !== "undefined"
            ? `${window.screen.width}x${window.screen.height}`
            : "",
      }),
    });
  } catch {
    // Reporting must never interrupt browsing.
  }
}

export default function AnalyticsBeacon() {
  const pathname = usePathname();
  const lastPath = useRef("");

  useEffect(() => {
    if (!pathname || pathname === lastPath.current) return;
    lastPath.current = pathname;
    void send("pageview", pathname);
  }, [pathname]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && pathname) {
        void send("heartbeat", pathname);
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [pathname]);

  return null;
}
