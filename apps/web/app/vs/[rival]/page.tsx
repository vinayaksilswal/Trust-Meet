import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Comparison } from "@/components/compare";
import { rivals } from "@/lib/compare";

type Params = { params: Promise<{ rival: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(rivals).map(rival => ({ rival }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const rival = rivals[(await params).rival];
  if (!rival) return {};
  const keywords = [`${rival.name} alternative`, `${rival.name} alternative India`, `sites like ${rival.name}`, `apps like ${rival.name}`,
    `${rival.name} vs Trust Meet`, "random video chat India", "talk to strangers"];
  return {
    title: { absolute: rival.title }, description: rival.description, keywords, alternates: { canonical: `/vs/${rival.slug}` },
    openGraph: { title: rival.title, description: rival.description, url: `/vs/${rival.slug}`, type: "article", images: ["/opengraph-image"] },
  };
}

export default async function Page({ params }: Params) {
  const rival = rivals[(await params).rival];
  if (!rival) notFound();
  return <Comparison rival={rival} />;
}
