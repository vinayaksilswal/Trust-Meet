import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { Expert } from "@conviya/contracts";
import { ExpertProfile } from "@/components/experts";
import { serverApi } from "@/lib/server-api";
import { site } from "@/lib/site";

type Params = { params: Promise<{ id: string }> };
const valid = (id: string) => z.uuid().safeParse(id).success;
const rupees = (value: number) => "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const item = valid(id) ? await serverApi<Expert>(`/experts/${id}`, 300) : null;
  if (!item) return { title: "Expert not found", robots: { index: false } };
  const title = `${item.name}: ${item.headline}`;
  const description = `Talk to ${item.name} on a one-to-one video call for ${rupees(item.rate_inr)} a minute. ` +
    `${item.category_label}, ${item.experience_years} year${item.experience_years === 1 ? "" : "s"}' experience. Speaks ${item.languages.join(", ")}. Verified by ${site.name}.`;
  return {
    title, description, alternates: { canonical: `/experts/${id}` },
    openGraph: { title, description, type: "profile" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ExpertPage({ params }: Params) {
  const { id } = await params;
  if (!valid(id)) notFound();
  const item = await serverApi<Expert>(`/experts/${id}`, 300);
  // Structured data helps search engines show the expert, their field and price.
  const data = item && {
    "@context": "https://schema.org", "@type": "Service", name: `Video consultation with ${item.name}`,
    serviceType: item.category_label, description: item.headline,
    provider: { "@type": "Person", name: item.name, jobTitle: item.headline, knowsLanguage: item.languages },
    offers: { "@type": "Offer", price: item.rate_inr, priceCurrency: "INR", description: "Per minute, billed by the started minute" },
    ...(item.rating && item.ratings >= 3 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: item.rating, ratingCount: item.ratings, bestRating: 5 } } : {}),
  };
  return <>
    {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\u003c") }} />}
    <ExpertProfile id={id} />
  </>;
}
