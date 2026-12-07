import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { breadcrumbs, FaqList, faqData, JsonLd } from "@/components/compare";
import { hubFaqs, rivals, updatedOn } from "@/lib/compare";
import { site } from "@/lib/site";

const title = "Omegle alternatives in India: random video chat sites compared";
const description = "Looking for sites like Omegle, OmeTV, Azar or Emerald Chat? Compare random video, voice and text chat options for adults in India, and try Trust Meet free in your browser.";

export const metadata: Metadata = {
  title, description, alternates: { canonical: "/alternatives" },
  keywords: ["Omegle alternative", "Omegle alternative India", "sites like Omegle", "OmeTV alternative", "OpenTalk alternative", "Azar alternative", "Emerald Chat alternative", "Monkey app alternative", "Chitchat alternative",
    "random video chat India", "talk to strangers online", "random chat app India"],
  openGraph: { title, description, url: "/alternatives", images: ["/opengraph-image"] },
};

export default function Alternatives() {
  const list = Object.values(rivals);
  return <article className="content-panel doc compare">
    <h1>Omegle alternatives in India</h1>
    <p className="doc-summary compare-answer"><strong>Short answer:</strong> Omegle closed in November 2023. If you want to meet new
      people over video, voice or text in India, {site.name} is a free browser-based option for adults with an 18+ check, camera
      consent, language and interest matching, and blocking and reporting in every call.</p>
    <p className="doc-meta">Updated {updatedOn}.</p>
    <div className="compare-cta"><Link className="button button-primary" href="/connect">Start a free chat <ArrowRight size={16} /></Link></div>

    <section><h2>Compare {site.name} with</h2>
      <ul className="compare-cards">{list.map(rival => <li key={rival.slug}>
        <Link href={`/vs/${rival.slug}`}><strong>{site.name} vs {rival.name}</strong><span>{rival.answer.split(". ")[0]}.</span>
          <span className="compare-more">Read the comparison <ArrowRight size={14} /></span></Link>
      </li>)}</ul>
    </section>

    <section><h2>What to look for in a random chat site</h2>
      <ul>
        <li><strong>An age check.</strong> Random chat should be for adults only.</li>
        <li><strong>Camera consent.</strong> Video should start only after both people accept.</li>
        <li><strong>Block and report in every call,</strong> reviewed by real moderators.</li>
        <li><strong>A way to choose,</strong> such as matching by language or interests, so conversations go somewhere.</li>
        <li><strong>No forced download.</strong> A browser-based site is quicker to try and easier to leave.</li>
      </ul>
    </section>

    <section><h2>Frequently asked questions</h2><FaqList faqs={hubFaqs} /></section>

    <JsonLd data={{ "@context": "https://schema.org", "@graph": [
      { "@type": "CollectionPage", name: title, description, url: (site.url ?? "") + "/alternatives",
        hasPart: list.map(rival => ({ "@type": "WebPage", name: rival.title, url: (site.url ?? "") + `/vs/${rival.slug}` })) },
      breadcrumbs([["Home", "/"], ["Alternatives", "/alternatives"]]),
      faqData(hubFaqs),
    ] }} />
  </article>;
}
