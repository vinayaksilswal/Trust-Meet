"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef } from "react";
import { site } from "@/lib/site";
import { useConsent } from "./ads";

/*
 * Ads measurement.
 * - The Meta pixel loads only when NEXT_PUBLIC_META_PIXEL_ID is set AND the visitor chose "Accept all".
 * - The first ad or link a visitor arrived by (its UTM tags) is kept in this browser for 30 days and
 *   sent with sign-up, so the console funnel can show which campaigns bring paying users. It holds
 *   only the campaign tags, nothing about the person.
 * Purchases carry the Razorpay payment ID as the event ID, the same one the server sends through the
 * Conversions API, so Meta counts each purchase once.
 */

type Fbq = ((...args: unknown[]) => void) & { callMethod?: unknown; queue?: unknown[] };
declare global {
  interface Window { fbq?: Fbq }
}

const SOURCE_KEY = "trust-meet-source";
const SOURCE_DAYS = 30;
const clean = (value: string | null) => (value ?? "").trim().replace(/[^A-Za-z0-9._+ -]/g, "").slice(0, 64);

export type SignupSource = { source: string; medium: string; campaign: string };

function captureSource() {
  try {
    const params = new URLSearchParams(window.location.search);
    // A Meta ad click without UTM tags still counts as Meta.
    const source = clean(params.get("utm_source")) || (params.get("fbclid") ? "facebook" : "");
    if (!source) return;
    const stored = JSON.parse(window.localStorage.getItem(SOURCE_KEY) ?? "null") as { at?: number } | null;
    if (stored?.at && Date.now() - stored.at < SOURCE_DAYS * 86_400_000) return;  // First touch wins.
    window.localStorage.setItem(SOURCE_KEY, JSON.stringify({
      source: source.toLowerCase(), medium: clean(params.get("utm_medium")).toLowerCase(),
      campaign: clean(params.get("utm_campaign")), at: Date.now(),
    }));
  } catch { /* Storage unavailable: the visit simply counts as direct. */ }
}

export function signupSource(): SignupSource | undefined {
  try {
    const stored = JSON.parse(window.localStorage.getItem(SOURCE_KEY) ?? "null") as (SignupSource & { at: number }) | null;
    if (!stored?.source || Date.now() - stored.at > SOURCE_DAYS * 86_400_000) return undefined;
    return { source: stored.source, medium: stored.medium ?? "", campaign: stored.campaign ?? "" };
  } catch {
    return undefined;
  }
}

/** Report a standard Meta event, if the pixel is loaded (configured and consented). */
export function track(name: string, data?: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined" || !window.fbq) return;
  window.fbq("track", name, data ?? {}, eventId ? { eventID: eventId } : undefined);
}

export function trackPurchase(paymentId: string, valueInr: number, content: string, name = "Purchase") {
  track(name, { value: valueInr, currency: "INR", content_name: content }, paymentId);
}

export function Tracking() {
  const consent = useConsent();
  const path = usePathname();
  const pixel = site.metaPixelId;
  const active = !!pixel && consent === "all";
  const first = useRef(true);
  useEffect(() => { captureSource(); }, [path]);
  useEffect(() => {
    // The pixel's own snippet counts the first page; later client-side navigations are counted here.
    if (first.current) { first.current = false; return; }
    if (active) track("PageView");
  }, [active, path]);
  if (!active) return null;
  return <Script id="meta-pixel" strategy="afterInteractive">{`
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${pixel}');fbq('track', 'PageView');`}</Script>;
}
