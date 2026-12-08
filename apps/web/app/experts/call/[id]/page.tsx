import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ExpertCallView } from "@/components/experts";

export const metadata: Metadata = { title: "Expert call", robots: { index: false } };

export default async function ExpertCallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <ExpertCallView id={id} />;
}
