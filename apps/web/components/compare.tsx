import Link from "next/link";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { checkedOn, otherRivals, type Faq, type Rival } from "@/lib/compare";
import { site } from "@/lib/site";

/** Structured data that search engines and AI answer engines read: page, breadcrumbs and FAQs. */
export function JsonLd({ data }: { data: object }) {
  // Escape "<" so content can never close the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

const absolute = (path: string) => (site.url ?? "") + path;

export function faqData(faqs: Faq[]) {
  return { "@type": "FAQPage", mainEntity: faqs.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
}

function breadcrumbs(items: [string, string][]) {
  return { "@type": "BreadcrumbList", itemListElement: items.map(([name, path], index) =>
    ({ "@type": "ListItem", position: index + 1, name, item: absolute(path) })) };
}

export function FaqList({ faqs }: { faqs: Faq[] }) {
  return <div className="faq">{faqs.map(({ q, a }) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;
}

export function Comparison({ rival }: { rival: Rival }) {
  const path = `/vs/${rival.slug}`;
  return <article className="content-panel doc compare">
    <Link className="back-link" href="/alternatives"><ArrowLeft size={16} /> All comparisons</Link>
    <h1>{site.name} vs {rival.name}</h1>
    <p className="doc-summary compare-answer"><strong>Short answer:</strong> {rival.answer}</p>
    <p className="doc-meta">Facts about {rival.name} checked on {rival.checked ?? checkedOn}.</p>
    <div className="compare-cta"><Link className="button button-primary" href="/connect">Start a free chat <ArrowRight size={16} /></Link></div>

    <section><h2>About {rival.name}</h2>{rival.about.map(line => <p key={line}>{line}</p>)}</section>

    <section aria-labelledby="table-title"><h2 id="table-title">{site.name} and {rival.name} side by side</h2>
      <div className="table-scroll compare-table-wrap"><table className="compare-table">
        <thead><tr><th scope="col">Feature</th><th scope="col">{site.name}</th><th scope="col">{rival.name}</th></tr></thead>
        <tbody>{rival.rows.map(row => <tr key={row.feature}><th scope="row">{row.feature}</th><td data-label={site.name}>{row.us}</td><td data-label={rival.name}>{row.them}</td></tr>)}</tbody>
      </table></div>
    </section>

    <section><h2>Why people switch to {site.name}</h2>
      <ul className="compare-reasons">{rival.reasons.map(reason => <li key={reason}><Check size={16} aria-hidden="true" />{reason}</li>)}</ul></section>

    <section><h2>Questions about {rival.name} alternatives</h2><FaqList faqs={rival.faqs} /></section>

    <section><h2>Other comparisons</h2>
      <ul className="compare-links">{otherRivals(rival.slug).map(other =>
        <li key={other.slug}><Link href={`/vs/${other.slug}`}>{site.name} vs {other.name}</Link></li>)}
        <li><Link href="/alternatives">All Omegle alternatives in India</Link></li></ul></section>

    <p className="doc-meta compare-note">{rival.name} is a trademark of its owner. {site.name} is not affiliated with or endorsed by {rival.name}.
      We only describe what its own site or app listing says. Tell us at {site.operator.supportEmail} if something here is out of date.</p>
    <JsonLd data={{ "@context": "https://schema.org", "@graph": [
      { "@type": "WebPage", name: rival.title, description: rival.description, url: absolute(path), dateModified: rival.checkedIso ?? "2026-12-02",
        about: [{ "@type": "WebApplication", name: site.name }, { "@type": "Thing", name: rival.name }] },
      breadcrumbs([["Home", "/"], ["Alternatives", "/alternatives"], [`${site.name} vs ${rival.name}`, path]]),
      faqData(rival.faqs),
    ] }} />
  </article>;
}

export { breadcrumbs };
