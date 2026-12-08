import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ExpertProfile } from "@/components/experts";

export const metadata: Metadata = { title: "Expert profile", robots: { index: false } };

export default async function ExpertPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <ExpertProfile id={id} />;
}
