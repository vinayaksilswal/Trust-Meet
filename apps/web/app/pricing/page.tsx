import type { Metadata } from "next";
import { Pricing } from "@/components/pricing";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Plans and Pricing",
  description: `Trust Meet is free to use. Day passes let you choose who you meet by gender or country, and Plus (₹${site.plusPrice} a month) removes ads.`,
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return <Pricing />;
}
