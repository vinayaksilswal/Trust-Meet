import type { Metadata } from "next";
import { CommunityDirectory } from "@/components/communities";

export const metadata: Metadata = {
  title: "Communities: find your people",
  description: "Join communities of like-minded people across India. Post, discuss, go live in voice and video lounges, and meet members one-to-one.",
  alternates: { canonical: "/communities" },
};

export default function CommunitiesPage() {
  return <CommunityDirectory />;
}
