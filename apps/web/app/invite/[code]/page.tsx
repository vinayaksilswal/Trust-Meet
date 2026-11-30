import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InviteLanding } from "@/components/referrals";

export const metadata: Metadata = {
  title: "You're invited to Trust Meet",
  description: "Your friend invited you to Trust Meet. Join free, confirm you are 18+, and you both get a free day of premium matching.",
  robots: { index: false },
};

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[a-z0-9]{8}$/.test(code)) notFound();
  return <InviteLanding code={code} />;
}
