import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PostThread } from "@/components/community-hub";
import { slugPattern, type Community } from "@/lib/communities";
import { serverApi } from "@/lib/server-api";

type Params = { params: Promise<{ slug: string; id: string }> };

// Post text is only shown to signed-in adults, so previews describe the community, not the post.
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const item = slugPattern.test(slug) ? await serverApi<Community>(`/communities/${slug}`) : null;
  return item ? { title: `A conversation in ${item.name}`, description: `Join ${item.name} on Trust Meet to read and reply.`, robots: { index: false } }
    : { title: "Community not found" };
}

export default async function PostPage({ params }: Params) {
  const { slug, id } = await params;
  if (!slugPattern.test(slug) || !z.uuid().safeParse(id).success) notFound();
  return <PostThread slug={slug} id={id} />;
}
