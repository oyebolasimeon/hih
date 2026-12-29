"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { mutationSilentHeaders } from "@/lib/mutation-fetch";

const COLLECT_URL = "/api/analytics/collect";

function collectBody(type: "pageview" | "presence", path: string) {
  return JSON.stringify({
    type,
    path,
    title: typeof document !== "undefined" ? document.title : "",
    referrer: typeof document !== "undefined" ? document.referrer : "",
    language: typeof navigator !== "undefined" ? navigator.language : "",
    screen:
      typeof window !== "undefined"
        ? `${window.screen.width}x${window.screen.height}`
        : "",
  });
}

function send(type: "pageview" | "presence", path: string) {
  if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") return;

  const body = collectBody(type, path);
  const blob = new Blob([body], { type: "application/json" });

  try {
    if (
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(COLLECT_URL, blob)
    ) {
      return;
    }
  } catch {
    // Fall through to a silent fetch when the beacon is unavailable.
  }

  void fetch(COLLECT_URL, {
    method: "POST",
    headers: mutationSilentHeaders({ "Content-Type": "application/json" }),
    credentials: "same-origin",
    keepalive: true,
    body,
  }).catch(() => {
    // Reporting must never interrupt browsing.
  });
}

export default function AnalyticsBeacon() {
  const pathname = usePathname();
  const lastPath = useRef("");

  useEffect(() => {
    if (!pathname || pathname === lastPath.current) return;
    lastPath.current = pathname;
    send("pageview", pathname);
  }, [pathname]);

  useEffect(() => {
    if (!pathname) return;

    const markPresent = () => {
      if (document.visibilityState === "visible") {
        send("presence", pathname);
      }
    };

    const onHide = () => send("presence", pathname);

    document.addEventListener("visibilitychange", markPresent);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", markPresent);
      window.removeEventListener("pagehide", onHide);
    };
  }, [pathname]);

  return null;
}
