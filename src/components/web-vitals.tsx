"use client";

import { useReportWebVitals } from "next/web-vitals";
import { vitalEvent } from "@/lib/web-vitals";

// Queue a Google tag command via the existing GTM data layer. This retains
// the site's consent settings and deferred loading, including early LCP events.
const enqueue: (action: "event", name: "web_vital", payload: NonNullable<ReturnType<typeof vitalEvent>>) => void = function () {
  const layer = (window as Window & { dataLayer?: unknown[] }).dataLayer;
  // Google tag commands use an Arguments object rather than an event object.
  // eslint-disable-next-line prefer-rest-params
  layer?.push(arguments);
};

const report: Parameters<typeof useReportWebVitals>[0] = (metric) => {
  if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
  const event = vitalEvent(metric, window.location.href);
  if (event) enqueue("event", "web_vital", event);
};

export function WebVitals() {
  useReportWebVitals(report);
  return null;
}
