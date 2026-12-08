import type { MetadataRoute } from "next";
import { rivals } from "@/lib/compare";
import { pages } from "@/lib/pages";
import { serverApi } from "@/lib/server-api";
import { site } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!site.indexable) return [];
  const entry = (path: string, priority: number): MetadataRoute.Sitemap[number] =>
    ({ url: site.url + path, changeFrequency: "weekly", priority });
  return [
    entry("/", 1), entry("/connect", 0.9), entry("/communities", 0.9), entry("/pricing", 0.8), entry("/private-rooms", 0.6), entry("/experts", 0.8), entry("/experts/studio", 0.6),
    entry("/alternatives", 0.8), ...Object.keys(rivals).map(slug => entry("/vs/" + slug, 0.8)),
    ...Object.keys(pages).map(slug => entry("/" + slug, pages[slug].legal ? 0.3 : 0.6)),
    // Every approved expert has a page that can rank for their name and field.
    ...((await serverApi<{ experts: { id: string }[] }>("/experts", 3600))?.experts ?? []).map(item => entry("/experts/" + item.id, 0.7)),
  ];
}
