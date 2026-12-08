import type { Metadata } from "next";
import { ExpertStudio } from "@/components/experts";

export const metadata: Metadata = {
  title: "Become an expert — earn by the minute",
  description: "Apply to give paid one-to-one video advice on Trust Meet. Set your own per-minute rate, go online when you are free, and get paid to your UPI ID.",
  alternates: { canonical: "/experts/studio" },
};

export default function StudioPage() {
  return <ExpertStudio />;
}
