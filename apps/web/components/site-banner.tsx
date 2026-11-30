"use client";

import { useQuery } from "@tanstack/react-query";
import { Info, TriangleAlert } from "lucide-react";
import { z } from "zod";
import { api } from "@/lib/client";

const site = z.object({ announcement: z.string(), announcement_tone: z.enum(["info", "warning"]) }).passthrough();

/** The admin-controlled announcement, shown above every page while it is set. */
export function SiteBanner() {
  const data = useQuery({
    queryKey: ["site"], refetchInterval: 60_000, staleTime: 30_000, retry: false,
    queryFn: ({ signal }) => api("/site", site, undefined, signal),
  });
  if (!data.data?.announcement) return null;
  const warning = data.data.announcement_tone === "warning";
  return <div className={"site-banner site-banner-" + data.data.announcement_tone} role={warning ? "alert" : "status"}>
    {warning ? <TriangleAlert size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}
    <span>{data.data.announcement}</span>
  </div>;
}
