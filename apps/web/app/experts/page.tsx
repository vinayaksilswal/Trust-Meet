import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight, ArrowLeft, BadgeCheck, BriefcaseBusiness, HeartPulse, HeartHandshake, Activity, Sparkles,
  Scale, GraduationCap, Wallet, Clock, ShieldCheck, UserCheck, Video, Lock,
} from "lucide-react";
import { ExpertDirectory } from "@/components/experts";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Expert Sessions — Talk to a verified expert by the minute",
  description:
    "One-to-one video calls with verified experts in wellness, careers, fitness, learning and more. See the rate up front, pay by the minute from your wallet, end any time.",
  alternates: { canonical: "/experts" },
};

const categories = [
  { icon: HeartHandshake, label: "Mental Wellness" },
  { icon: HeartPulse, label: "Healthcare" },
  { icon: BriefcaseBusiness, label: "Business & Careers" },
  { icon: Activity, label: "Fitness & Nutrition" },
  { icon: Scale, label: "Legal & Finance" },
  { icon: GraduationCap, label: "Learning & Coaching" },
  { icon: Sparkles, label: "Astrology" },
];

const seekerSteps = [
  { icon: Wallet, title: "Top up your wallet", text: "Add money securely through Razorpay. Your balance stays in your wallet until you spend it." },
  { icon: UserCheck, title: "Choose an expert", text: "Browse verified experts by category, read their profile, and see their per-minute rate up front." },
  { icon: Clock, title: "Pay by the minute", text: "Connect over video and pay only for the minutes you talk — typically ₹10 to ₹20 per minute." },
];

const expertSteps = [
  { icon: BadgeCheck, title: "Create an expert account", text: "Sign up and tell us about your practice, qualifications and the category you want to advise in." },
  { icon: ShieldCheck, title: "Get approved by our team", text: "Every expert is reviewed and verified by Trust Meet before going live. No one is listed without approval." },
  { icon: Video, title: "Set your rate and go live", text: "Set your own per-minute rate, accept bookings, and get paid for your time from your Trust Meet earnings." },
];

const pillars = [
  { icon: UserCheck, title: "Verified experts only", text: "Experts are approved by our team before they ever appear on the platform." },
  { icon: Wallet, title: "Prepaid wallet", text: "Top up once and spend from your balance. You always see your remaining balance." },
  { icon: Clock, title: "Transparent per-minute rates", text: "Rates are shown before you connect. You are billed by the minute, nothing hidden." },
  { icon: Lock, title: "Private by design", text: "Sessions are one-to-one and never recorded, just like the rest of Trust Meet." },
];

export default function Experts() {
  return (
    <>
      <section className="experts-hero">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Home</Link>
        <span className="coming-badge"><Sparkles size={13} /> Now live</span>
        <h1>Expert Sessions</h1>
        <p className="experts-lead">
          One-to-one video calls with verified experts in wellness, careers, fitness, learning and more.
          See the rate before you call, pay by the minute from your wallet, and end whenever you like.
        </p>
        <div className="experts-cta-row">
          <a className="button button-primary" href="#experts-list-title">Find an expert <ArrowRight size={16} /></a>
          <Link className="button button-ghost" href="/experts/studio">Apply to become an expert</Link>
        </div>
      </section>

      <ExpertDirectory />

      <section className="band" aria-labelledby="cats-title">
        <div className="section-heading"><span className="eyebrow">Categories</span>
          <h2 id="cats-title">Talk to the right kind of expert</h2>
          <p>The areas people ask about most. More categories will follow.</p></div>
        <ul className="cat-grid">
          {categories.map(({ icon: Icon, label }) => <li key={label} className="cat-chip"><Icon size={18} /> {label}</li>)}
        </ul>
      </section>

      <section className="band" aria-labelledby="seeker-title">
        <div className="section-heading"><span className="eyebrow">For you</span>
          <h2 id="seeker-title">Get advice in three steps</h2></div>
        <ol className="step-grid">
          {seekerSteps.map(({ icon: Icon, title, text }, index) => <li key={title} className="step-card">
            <span className="step-number" aria-hidden="true">{index + 1}</span><Icon size={22} /><h3>{title}</h3><p>{text}</p>
          </li>)}
        </ol>
      </section>

      <section className="band" aria-labelledby="expert-title">
        <div className="section-heading"><span className="eyebrow">For experts</span>
          <h2 id="expert-title">Advise, on your terms — once you are approved</h2>
          <p>We review every expert before listing, so people always reach someone we have verified.</p></div>
        <ol className="step-grid">
          {expertSteps.map(({ icon: Icon, title, text }, index) => <li key={title} className="step-card">
            <span className="step-number" aria-hidden="true">{index + 1}</span><Icon size={22} /><h3>{title}</h3><p>{text}</p>
          </li>)}
        </ol>
      </section>

      <section className="band trust-band" aria-labelledby="exp-trust-title">
        <div className="section-heading"><span className="eyebrow">Built on trust</span>
          <h2 id="exp-trust-title">Safe to spend, safe to advise</h2></div>
        <div className="pillar-grid">
          {pillars.map(({ icon: Icon, title, text }) => <div key={title} className="pillar"><Icon size={20} /><div><h3>{title}</h3><p>{text}</p></div></div>)}
        </div>
      </section>

      <section className="cta-band">
        <Sparkles size={24} />
        <div><h2>Share what you know, and get paid for it</h2><p>Set your own per-minute rate, go online when you are free, and get paid to your UPI ID. {site.name} handles payments, video and support.</p></div>
        <Link className="button button-light" href="/experts/studio">Apply as an expert <ArrowRight size={16} /></Link>
      </section>
    </>
  );
}
