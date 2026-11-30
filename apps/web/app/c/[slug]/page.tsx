import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommunityHub } from "@/components/community-hub";
import { slugPattern, type Community } from "@/lib/communities";
import { serverApi } from "@/lib/server-api";

type Params = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  return slugPattern.test(slug) ? serverApi<Community>(`/communities/${slug}`) : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const item = await load(slug);
  if (!item) return { title: "Community not found" };
  const description = item.member_count >= 25
    ? `${item.description} ${item.member_count.toLocaleString("en-IN")} members on Trust Meet.`
    : `${item.description} Join the conversation on Trust Meet.`;
  return {
    title: `${item.name} (c/${item.slug})`, description,
    alternates: { canonical: `/c/${item.slug}` },
    openGraph: { title: `${item.name} on Trust Meet`, description, type: "website" },
    twitter: { card: "summary_large_image", title: `${item.name} on Trust Meet`, description },
  };
}

export default async function CommunityPage({ params }: Params) {
  const { slug } = await params;
  const item = await load(slug);
  if (!item) notFound();
  return <CommunityHub slug={slug} initial={{ ...item, joined: false, role: null, banned: false }} />;
}
