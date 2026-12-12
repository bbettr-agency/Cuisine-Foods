"use client";

import { useEffect } from "react";
import { trackEvent } from "@/components/shared/analytics";

/** One GA4 "funnel_start" when a funnel page is opened (inert unless analytics is on and allowed). */
export function FunnelStart({ service }: { service: string }) {
  useEffect(() => {
    trackEvent("funnel_start", { service });
  }, [service]);
  return null;
}
